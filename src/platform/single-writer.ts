// Escritor único (T-044; RN-75, ARCHITECTURE seção 8, R12): só uma aba ou janela da origem grava.
// Web Locks: o lock fica preso enquanto a página existir; o navegador o solta sozinho quando ela fecha ou recarrega.
// Quem decide é a resposta do próprio lock: lentidão nunca vira "outra aba". Só com o lock ocupado há uma espera curta,
// para o recarregamento (a página anterior ainda o está soltando); depois dela pergunta-se de novo ao lock e a aba abre
// como somente leitura, sem ficar na fila. Os nomes vêm de quem chama (fonte única: storage-keys.ts).

export interface WriterLocks {
  request(
    name: string,
    options: { signal?: AbortSignal; ifAvailable?: boolean },
    callback: (lock: unknown) => Promise<unknown>,
  ): Promise<unknown>;
}

export interface WriterChannel {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
}

export interface WriterOptions {
  readonly lockName: string;
  readonly locks: WriterLocks | undefined;
  /** Alternativa para navegador sem Web Locks: pergunta no canal se já há quem grave. */
  readonly openChannel: (() => WriterChannel) | undefined;
  readonly waitMs?: number;
}

const WAIT_MS = 500;
const QUERY = 'writer-query';
const PRESENT = 'writer-present';

const typeOf = (data: unknown): unknown => (typeof data === 'object' && data !== null ? (data as { type?: unknown }).type : undefined);

/** Nunca solta o lock: só o fim da página. */
const forever = (): Promise<never> => new Promise(() => undefined);

/** Sem fila e sem prazo: o lock responde se é nosso (`true`) ou se outra página o tem. */
function lockIfFree(locks: WriterLocks, name: string): Promise<boolean> {
  return new Promise((resolve) => {
    locks
      .request(name, { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        return lock === null ? Promise.resolve() : forever();
      })
      // API bloqueada: não há o que disputar, a aba grava
      .catch(() => resolve(true));
  });
}

/** Lock ocupado: entra na fila por `waitMs`. */
function lockWithin(locks: WriterLocks, name: string, waitMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), waitMs);
    locks
      .request(name, { signal: abort.signal }, () => {
        clearTimeout(timer);
        resolve(true);
        return forever();
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(false);
      });
  });
}

async function claimLock(locks: WriterLocks, name: string, waitMs: number): Promise<boolean> {
  // o fim da espera não decide nada: a última palavra é de uma nova resposta do lock
  return (await lockIfFree(locks, name)) || (await lockWithin(locks, name, waitMs)) || lockIfFree(locks, name);
}

/** `true` = esta página é a escritora (até ser fechada). Chame uma vez por página. */
export function claimWriter({ lockName, locks, openChannel, waitMs = WAIT_MS }: WriterOptions): Promise<boolean> {
  if (locks !== undefined) return claimLock(locks, lockName, waitMs);
  return new Promise((resolve) => {
    if (openChannel === undefined) return resolve(true);
    // Só a resposta positiva de outra aba tira a escrita. Melhor esforço: uma aba congelada pelo navegador pode não responder a tempo.
    const channel = openChannel();
    let writer = false;
    const timer = setTimeout(() => {
      writer = true;
      resolve(true);
    }, waitMs);
    channel.onmessage = ({ data }) => {
      if (writer && typeOf(data) === QUERY) channel.postMessage({ type: PRESENT });
      else if (!writer && typeOf(data) === PRESENT) {
        clearTimeout(timer);
        resolve(false);
      }
    };
    channel.postMessage({ type: QUERY });
  });
}
