// Editar e remover fixos e atividades cadastrados (T-035; RF-06, RF-16 "todas", RN-60, RN-61, RN-63, RN-65, RN-66).
// Criar é o caso de uso `confirmReview` (mesma gravação atômica). Cada `run` é UMA transação.
// Editar ou remover um fixo age no item inteiro (o par noturno junto). Remover atividade tira, na MESMA transação, as
// sessões dela das semanas não passadas (RN-63), para a semana não ficar com referência solta (`DANGLING_REF`, I-03);
// se uma semana passada (congelada, RN-65) a usa, nada é removido (`REFERENCED_BY_PAST_WEEK`).
// NÃO feito aqui (T-047): "só esta ocorrência", renovar a cópia de fixos das semanas gravadas e marcar "precisa reajustar".
// Critério de T-016: inverso exato (itens e semanas) e `adjustDelta` 0 (editar a regra não é ajuste da proposta, D-25).
// O inverso vale em ordem de pilha, como os demais; semana que virou passada depois não é regravada.
import type { UseCase } from '../use-case';
import type { DataError } from '../../domain/model/data-error';
import type { Id, Week } from '../../domain/model/types';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { isPastWeek } from '../../domain';
import { runTransaction } from '../../persistence/db';
import type { DataDb, Tx } from '../../persistence/db';
import { updateActivity, type NewActivityInput } from '../../persistence/repositories/activities-repository';
import { removeFixedGroupIn, replaceFixedIn, type NewFixedInput } from '../../persistence/repositories/fixed-repository';
import { restoreItemsIn, type ItemsState } from '../../persistence/repositories/review-repository';
import { saveWeekIn, WEEK_STORES } from '../../persistence/repositories/weeks-repository';
import type { Clock } from '../../platform/clock';
import { ReviewUseCaseError } from './review-use-cases';

export interface ItemDeps {
  readonly db: DataDb;
  readonly clock: Clock;
}

/** Fixos, atividades e as semanas gravadas (a remoção de atividade mexe nelas). */
export interface ManageState extends ItemsState {
  readonly weeks: readonly Week[];
}

async function read(tx: Tx): Promise<Result<ManageState, DataError>> {
  const fixed = await tx.getAll('fixed');
  if (!fixed.ok) return fixed;
  const activities = await tx.getAll('activities');
  if (!activities.ok) return activities;
  const weeks = await tx.getAll('weeks');
  if (!weeks.ok) return weeks;
  return ok({ fixed: fixed.value, activities: activities.value, weeks: weeks.value });
}

async function unwrap<T>(result: Promise<Result<T, DataError>>): Promise<T> {
  const r = await result;
  if (!r.ok) throw new ReviewUseCaseError(r.error);
  return r.value;
}

export const loadManageState = (db: DataDb): Promise<Result<ManageState, DataError>> => runTransaction(db, WEEK_STORES, 'readonly', read);

/** Uma transação: aplica `change` e devolve o estado lido nela. */
const step = (deps: ItemDeps, change: (tx: Tx) => Promise<Result<unknown, DataError>>): Promise<ManageState> =>
  unwrap(
    runTransaction(deps.db, WEEK_STORES, 'readwrite', async (tx) => {
      const done = await change(tx);
      return done.ok ? read(tx) : done;
    }),
  );

export function restoreManaged(deps: ItemDeps, snapshot: ManageState): UseCase<ManageState> {
  return {
    name: 'items.restore',
    adjustDelta: 0,
    run: () =>
      step(deps, async (tx) => {
        const items = await restoreItemsIn(tx, snapshot);
        if (!items.ok) return items;
        const today = deps.clock.localNow().date;
        for (const week of snapshot.weeks) {
          if (isPastWeek(week.weekStart, today)) continue;
          const current = await tx.get('weeks', week.weekStart);
          if (!current.ok) return current;
          if (JSON.stringify(current.value) === JSON.stringify(week)) continue;
          const saved = await saveWeekIn(tx, week);
          if (!saved.ok) return saved;
        }
        return ok(undefined);
      }),
    inverse: (current) => restoreManaged(deps, current),
  };
}

const useCase = (deps: ItemDeps, name: string, run: () => Promise<ManageState>): UseCase<ManageState> => ({
  name,
  adjustDelta: 0,
  run,
  inverse: (before) => restoreManaged(deps, before),
});

export const updateFixedUseCase = (deps: ItemDeps, id: Id, input: NewFixedInput): UseCase<ManageState> =>
  useCase(deps, 'items.updateFixed', () => step(deps, (tx) => replaceFixedIn(tx, id, input, deps.clock.nowSeconds())));

export const removeFixedUseCase = (deps: ItemDeps, id: Id): UseCase<ManageState> =>
  useCase(deps, 'items.removeFixed', () => step(deps, (tx) => removeFixedGroupIn(tx, id)));

export const updateActivityUseCase = (deps: ItemDeps, id: Id, input: NewActivityInput): UseCase<ManageState> =>
  useCase(deps, 'items.updateActivity', async () => {
    await unwrap(updateActivity(deps.db, id, input, deps.clock.nowSeconds()));
    return unwrap(loadManageState(deps.db));
  });

async function removeActivityIn(tx: Tx, id: Id, deps: ItemDeps): Promise<Result<void, DataError>> {
  const current = await tx.get('activities', id);
  if (!current.ok) return current;
  if (current.value === null) return err({ code: 'NOT_FOUND', store: 'activities', key: id });
  const weeks = await tx.getAll('weeks');
  if (!weeks.ok) return weeks;
  const using = weeks.value.filter((w) => w.sessions.some((s) => s.activityId === id));
  const today = deps.clock.localNow().date;
  if (using.some((w) => isPastWeek(w.weekStart, today))) return err({ code: 'REFERENCED_BY_PAST_WEEK', store: 'activities', key: id });
  const deleted = await tx.delete('activities', id);
  if (!deleted.ok) return deleted;
  const now = deps.clock.nowSeconds();
  for (const week of using) {
    const sessions = week.sessions.filter((s) => s.activityId !== id);
    const saved = await saveWeekIn(tx, { ...week, sessions, updatedAt: Math.max(now, week.createdAt) });
    if (!saved.ok) return saved;
  }
  return ok(undefined);
}

export const removeActivityUseCase = (deps: ItemDeps, id: Id): UseCase<ManageState> =>
  useCase(deps, 'items.removeActivity', () => step(deps, (tx) => removeActivityIn(tx, id, deps)));
