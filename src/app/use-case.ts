// Forma do caso de uso (T-016; D-25, RF-17, RN-64): uma ação da pessoa = um passo.
// Todo caso de uso posterior DEVE implementar `inverse` (desfazer não é retrofit) e declarar `adjustDelta`.
// Sem pilha de desfazer nem interface: isso vem em T-082.

/** Uma ação da pessoa sobre o estado `S`. `run` pode gravar (assíncrono); se lançar, nada muda. */
export interface UseCase<S> {
  /** Nome estável, só para diagnóstico (sem dado pessoal). */
  readonly name: string;
  /**
   * Contagem de ajuste desta ação (D-25, RN-28): mover, duração, remover e adicionar = 1;
   * travar, montar, propor, editar fixo/tipo = 0. O inverso devolve o oposto, escrito `0 - adjustDelta` para não produzir `-0` (desfazer desconta).
   */
  readonly adjustDelta: number;
  /** Aplica a ação ao estado atual e devolve o novo estado. Um passo, atômico para quem chama. */
  run(state: S): S | Promise<S>;
  /**
   * Caso de uso que restaura o estado `before` (o de antes de `run`), com `adjustDelta` oposto.
   * É chamado pela store antes de `run`, com o estado anterior; se lançar, `execute` rejeita sem mudar nada.
   */
  inverse(before: S): UseCase<S>;
}

/** Resultado de executar um caso de uso: o novo estado já está na store; o inverso desfaz o passo. */
export interface Executed<S> {
  readonly inverse: UseCase<S>;
  readonly adjustDelta: number;
}
