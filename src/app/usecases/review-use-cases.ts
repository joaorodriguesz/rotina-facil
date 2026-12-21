// Caso de uso "confirmar revisão" (T-024; RN-75, RF-05, RF-17, D-25). Sem tela.
// Recebe os itens JÁ revisados e confirmados pela pessoa (fixos e atividades) e grava TUDO OU NADA numa transação. Nada é
// gravado antes de "Confirmar": enquanto a pessoa revisa, os itens vivem só na tela. O formato de entrada `ReviewedItem` é
// próprio da app e não depende do interpretador (a tela converte a saída dele para este formato).
// Critério de T-016 (desfazer não é retrofit): `inverse` e `adjustDelta` presentes. Fixos e atividades criados pela revisão não
// contam como ajuste da proposta (D-25: ajuste só em semana já proposta; a revisão cadastra itens), logo `adjustDelta` 0 e o
// inverso devolve `0 - 0` (nunca `-0`). O lote inteiro é UM passo (RF-17): o inverso desfaz os N itens de uma vez.
// O `run` não chama `store.execute` da mesma store (o `execute` é serializado; aguardá-lo de dentro do `run` travaria a fila).
import type { UseCase } from '../use-case';
import type { DataError } from '../../domain/model/data-error';
import type { Id, Priority, TimeWindow } from '../../domain/model/types';
import type { Result } from '../../domain/result';
import { confirmItems, restoreItemsState } from '../../persistence/repositories/review-repository';
import type { ItemsState, NewItem } from '../../persistence/repositories/review-repository';
import type { DataDb } from '../../persistence/db';
import type { Clock } from '../../platform/clock';

export type { ItemsState } from '../../persistence/repositories/review-repository';

export interface ReviewDeps {
  readonly db: DataDb;
  readonly clock: Clock;
}

/** Item revisado e confirmado. `end` menor que `start` cruza a meia-noite e vira par (RN-66). */
export type ReviewedItem =
  | {
      readonly kind: 'fixed';
      readonly title: string;
      readonly typeId: Id;
      readonly days: readonly number[];
      readonly start: number;
      readonly end: number;
    }
  | {
      readonly kind: 'activity';
      readonly title: string;
      readonly typeId: Id;
      readonly sessions: number;
      readonly sessionMinutes: number;
      readonly priority: Priority;
      readonly window: TimeWindow | null;
      readonly windowStrict: boolean;
    };

/** Falha do caso de uso: carrega o `DataError` (só códigos, sem dado pessoal). */
export class ReviewUseCaseError extends Error {
  readonly error: DataError;
  constructor(error: DataError) {
    super(error.code);
    this.name = 'ReviewUseCaseError';
    this.error = error;
  }
}

const ADJUST_DELTA = 0;

async function settle(result: Promise<Result<ItemsState, DataError>>): Promise<ItemsState> {
  const r = await result;
  if (!r.ok) throw new ReviewUseCaseError(r.error);
  return r.value;
}

/** Inverso: volta fixos e atividades ao estado `before`. O inverso do inverso é refazer. */
export function restoreItems(deps: ReviewDeps, before: ItemsState): UseCase<ItemsState> {
  return {
    name: 'review.restore',
    adjustDelta: 0 - ADJUST_DELTA,
    run: () => settle(restoreItemsState(deps.db, before)),
    inverse: (current) => restoreItems(deps, current),
  };
}

/** Confirma a revisão: grava N itens numa só transação (RN-75). Qualquer falha não grava nada. */
export function confirmReview(deps: ReviewDeps, items: readonly ReviewedItem[]): UseCase<ItemsState> {
  const batch: readonly NewItem[] = items.map((item) => ({ ...item }));
  return {
    name: 'review.confirm',
    adjustDelta: ADJUST_DELTA,
    run: () => settle(confirmItems(deps.db, batch, deps.clock.nowSeconds())),
    inverse: (before) => restoreItems(deps, before),
  };
}
