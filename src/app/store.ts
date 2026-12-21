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
  /** Executa um caso de uso (um passo). Se `run` lançar, o estado não muda e nenhum ouvinte é avisado. */
  execute(useCase: UseCase<S>): Promise<Executed<S>>;
}

export function createStore<S>(initial: S): Store<S> {
  let state = initial;
  let editing = false;
  const listeners = new Set<Listener<S>>();

  const notify = (): void => {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) listener(state, editing);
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
    async execute(useCase) {
      const before = state;
      const inverse = useCase.inverse(before);
      const after = await useCase.run(before);
      state = after;
      notify();
      return { inverse, adjustDelta: useCase.adjustDelta };
    },
  };
}
