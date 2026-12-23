// Escritor único (T-044; RN-75, ARCHITECTURE seção 8, R12): só uma aba ou janela da origem grava.
// Web Locks: o lock fica preso enquanto a página existir; o navegador o solta sozinho quando ela fecha ou recarrega.
// Ninguém fica esperando: depois de `waitMs` a aba segue como somente leitura (a espera curta só cobre o recarregamento,
// em que a página anterior ainda está soltando o lock). Os nomes vêm de quem chama (fonte única: storage-keys.ts).

export interface WriterLocks {
  request(name: string, options: { signal: AbortSignal }, callback: () => Promise<unknown>): Promise<unknown>;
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

/** `true` = esta página é a escritora (até ser fechada). Chame uma vez por página. */
export function claimWriter({ lockName, locks, openChannel, waitMs = WAIT_MS }: WriterOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (locks !== undefined) {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), waitMs);
      locks
        .request(lockName, { signal: abort.signal }, () => {
          clearTimeout(timer);
          resolve(true);
          return new Promise(() => undefined); // nunca solta: só o fim da página
        })
        // recusa que não seja o fim da espera (API bloqueada): não há o que disputar, a aba grava
        .catch(() => {
          clearTimeout(timer);
          resolve(!abort.signal.aborted);
        });
      return;
    }
    if (openChannel === undefined) return resolve(true);
    // Melhor esforço: uma aba congelada pelo navegador pode não responder a tempo.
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
