// Store simples observável por assinatura (T-016; ARCHITECTURE seção 2, NFR-19). TypeScript puro, sem Preact.
// Guarda o estado, executa casos de uso e mantém a marca `editing` (formulário em edição: lembretes não interrompem).
import type { Executed, UseCase } from './use-case';

export type Listener<S> = (state: S, editing: boolean) => void;

export interface Store<S> {
  getState(): S;
  /** Marca `editing` (NFR-19): ligada enquanto há formulário em edição. */
  isEditing(): boolean;
  setEditing(editing: boolean): void;
  /** Assina mudanças de estado e da marca; devolve a função que cancela. Não chama o ouvinte na assinatura. */
  subscribe(listener: Listener<S>): () => void;
  /**
   * Executa um caso de uso (um passo). As execuções são serializadas: cada uma só começa quando a anterior termina,
   * e o `before` (e o `inverse`) é o estado no início da vez. Se `inverse` ou `run` lançarem (ou rejeitarem), o estado
   * não muda, nenhum ouvinte é avisado e a fila segue. Ouvinte que lança não faz `execute` rejeitar.
   */
  execute(useCase: UseCase<S>): Promise<Executed<S>>;
}

export interface StoreOptions {
  /** Chamado com o erro de um ouvinte que lançou. Receba só o erro; não registre estado (pode ter dado pessoal). */
  onListenerError?(error: unknown): void;
}

export function createStore<S>(initial: S, options: StoreOptions = {}): Store<S> {
  let state = initial;
  let editing = false;
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<Listener<S>>();

  // Cada ouvinte é isolado: um erro não impede os seguintes. Sempre entrega o estado mais recente (reentrância).
  const notify = (): void => {
    for (const listener of [...listeners]) {
      if (!listeners.has(listener)) continue;
      try {
        listener(state, editing);
      } catch (error) {
        try {
          options.onListenerError?.(error);
        } catch {
          // o gancho de diagnóstico também não pode quebrar a store
        }
      }
    }
  };

  return {
    getState: () => state,
    isEditing: () => editing,
    setEditing(next) {
      if (next === editing) return;
      editing = next;
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    execute(useCase) {
      const task = queue.then(async () => {
        const before = state; // lido só quando chega a vez
        const inverse = useCase.inverse(before);
        const after = await useCase.run(before);
        state = after;
        notify();
        return { inverse, adjustDelta: useCase.adjustDelta };
      });
      queue = task.catch(() => undefined); // falha não trava a fila
      return task;
    },
  };
}
