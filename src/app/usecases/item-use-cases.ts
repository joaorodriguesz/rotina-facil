// Editar e remover fixos e atividades cadastrados (T-035, T-047; RF-06, RF-16, RN-60..63, RN-65, RN-66).
// Criar é o caso de uso `confirmReview` (mesma gravação atômica). Cada `run` é UMA transação.
// Editar ou remover um fixo age no item inteiro (o par noturno junto). Remover atividade tira, na MESMA transação, as
// sessões dela das semanas não passadas (RN-63), para a semana não ficar com referência solta (`DANGLING_REF`, I-03);
// se uma semana passada (congelada, RN-65) a usa, nada é removido (`REFERENCED_BY_PAST_WEEK`).
// Editar ou remover um fixo ("todas") regrava, na mesma transação, a semana atual e as futuras gravadas: cópia dos fixos,
// "precisa reajustar" e supressões (`refreshSavedWeeksIn`); as passadas não mudam.
// "Só esta ocorrência" de um fixo é uma supressão na semana da data (`removeFixedOccurrenceUseCase`); o par noturno perde as
// duas metades da mesma noite, mesmo em semanas diferentes. De uma atividade, é remover a sessão (`removeSavedSession`).
// Critério de T-016: inverso exato (itens e semanas) e `adjustDelta` 0 (editar a regra não é ajuste da proposta, D-25).
// O inverso vale em ordem de pilha, como os demais; semana que virou passada depois não é regravada.
import type { UseCase } from '../use-case';
import type { DataError } from '../../domain/model/data-error';
import type { Id, Suppression, Week } from '../../domain/model/types';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { addDays, dayOfWeek, firstDayOfWeek, isPastWeek, isValidDate, type DateStr, type DayOfWeek } from '../../domain';
import { runTransaction } from '../../persistence/db';
import type { DataDb, Tx } from '../../persistence/db';
import { updateActivity, type NewActivityInput } from '../../persistence/repositories/activities-repository';
import { fixedGroup, removeFixedGroupIn, replaceFixedIn, type NewFixedInput } from '../../persistence/repositories/fixed-repository';
import { restoreItemsIn, type ItemsState } from '../../persistence/repositories/review-repository';
import { findWeekIn, saveWeekIn, WEEK_STORES } from '../../persistence/repositories/weeks-repository';
import type { Clock } from '../../platform/clock';
import { ReviewUseCaseError } from './review-use-cases';
import { refreshSavedWeeksIn, refreshWeek, toCopy, transact } from './saved-week-use-cases';
import { WeekUseCaseError } from './week-use-cases';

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

/** `change` e, na mesma transação, as semanas gravadas não passadas em dia com os fixos. */
const thenRefresh = async (tx: Tx, deps: ItemDeps, change: Promise<Result<unknown, DataError>>): Promise<Result<unknown, DataError>> => {
  const done = await change;
  return done.ok ? refreshSavedWeeksIn(tx, deps.clock) : done;
};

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
  useCase(deps, 'items.updateFixed', () => step(deps, (tx) => thenRefresh(tx, deps, replaceFixedIn(tx, id, input, deps.clock.nowSeconds()))));

export const removeFixedUseCase = (deps: ItemDeps, id: Id): UseCase<ManageState> =>
  useCase(deps, 'items.removeFixed', () => step(deps, (tx) => thenRefresh(tx, deps, removeFixedGroupIn(tx, id))));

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

/** Uma semana que o passo tocou: como era (`null` = não existia) e como a gravação a devolveu (`null` = apagada). */
interface Touched {
  readonly weekStart: DateStr;
  readonly before: Week | null;
  readonly after: Week | null;
}

/** Preenchida pelo `run`, lida pelo inverso; uma por execução (a store chama `inverse` antes de `run`). */
interface Box {
  touched: readonly Touched[] | null;
}

function slot() {
  let pending: Box | null = null;
  return {
    forInverse: (): Box => (pending = { touched: null }),
    forRun: (): Box => {
      const box = pending ?? { touched: null };
      pending = null;
      return box;
    },
  };
}

/** Devolve as semanas tocadas ao que eram. Recusa, sem gravar, se alguma mudou depois (`UNDO_CONFLICT`) ou virou passada. */
function restoreWeeks(deps: ItemDeps, source: Box): UseCase<ManageState> {
  const boxes = slot();
  return {
    name: 'items.restoreWeeks',
    adjustDelta: 0,
    run: async () => {
      const box = boxes.forRun();
      const done = await transact(deps, 'readwrite', async (tx) => {
        if (source.touched === null) throw new WeekUseCaseError('INVALID_INPUT');
        const today = deps.clock.localNow().date;
        const touched: Touched[] = [];
        for (const { weekStart, before, after } of source.touched) {
          if (isPastWeek(weekStart, today)) throw new WeekUseCaseError('WEEK_FROZEN');
          const current = await tx.get('weeks', weekStart);
          if (!current.ok) return current;
          if (JSON.stringify(current.value) !== JSON.stringify(after)) throw new WeekUseCaseError('UNDO_CONFLICT');
          if (before === null) {
            const deleted = await tx.delete('weeks', weekStart);
            if (!deleted.ok) return deleted;
            touched.push({ weekStart, before: current.value, after: null });
          } else {
            const saved = await saveWeekIn(tx, before);
            if (!saved.ok) return saved;
            touched.push({ weekStart, before: current.value, after: saved.value });
          }
        }
        const state = await read(tx);
        return state.ok ? ok({ state: state.value, touched }) : state;
      });
      box.touched = done.touched;
      return done.state;
    },
    inverse: () => restoreWeeks(deps, boxes.forInverse()),
  };
}

interface Target {
  readonly record: Week | null;
  readonly weekStartDay: DayOfWeek;
  readonly suppress: Suppression[];
}

/**
 * Remover "só esta ocorrência" (RN-60, RN-65, RN-66): suprime o fixo `id` na data exibida `date`, gravando a semana dela se
 * preciso; as outras semanas continuam mostrando o item. No par noturno, `id` é a metade tocada e a outra metade da mesma
 * noite (véspera ou dia seguinte) sai junto; se ela cai numa semana passada, fica como está. `adjustDelta` 0 (D-25).
 */
export function removeFixedOccurrenceUseCase(deps: ItemDeps, id: Id, date: DateStr): UseCase<ManageState> {
  const boxes = slot();
  return {
    name: 'items.removeFixedOccurrence',
    adjustDelta: 0,
    run: async () => {
      const box = boxes.forRun();
      const done = await transact(deps, 'readwrite', async (tx) => {
        if (!isValidDate(date)) throw new WeekUseCaseError('INVALID_INPUT');
        const all = await tx.getAll('fixed');
        if (!all.ok) return all;
        const group = fixedGroup(all.value, id);
        const target = group.find((f) => f.id === id);
        if (target === undefined || !target.days.includes(dayOfWeek(date))) throw new WeekUseCaseError('INVALID_INPUT');
        const nights = [{ fixedId: id, date }];
        const other = group.find((f) => f.id !== id);
        const otherDate = other === undefined ? null : addDays(date, target.id === group[0]!.id ? 1 : -1);
        if (other !== undefined && otherDate !== null && other.days.includes(dayOfWeek(otherDate))) {
          nights.push({ fixedId: other.id, date: otherDate });
        }

        const settings = await tx.settings();
        if (!settings.ok) return settings;
        const today = deps.clock.localNow().date;
        const targets = new Map<DateStr, Target>();
        for (const night of nights) {
          const found = await findWeekIn(tx, night.date);
          if (!found.ok) return found;
          const weekStartDay = found.value?.weekStartDay ?? settings.value.weekStartDay;
          const weekStart = found.value?.weekStart ?? firstDayOfWeek(night.date, weekStartDay);
          if (weekStart === null) throw new WeekUseCaseError('INVALID_INPUT');
          if (isPastWeek(weekStart, today)) {
            if (night.date === date) throw new WeekUseCaseError('WEEK_FROZEN');
            continue;
          }
          const entry = targets.get(weekStart) ?? { record: found.value, weekStartDay, suppress: [] };
          const suppression = { fixedId: night.fixedId, day: dayOfWeek(night.date) };
          const already = entry.record?.suppressed.some((s) => s.fixedId === suppression.fixedId && s.day === suppression.day);
          if (already && night.date === date) throw new WeekUseCaseError('NO_CHANGE');
          if (!already) entry.suppress.push(suppression);
          targets.set(weekStart, entry);
        }

        const copy = [...all.value].sort((a, b) => a.id - b.id).map(toCopy);
        const now = deps.clock.nowSeconds();
        const touched: Touched[] = [];
        for (const [weekStart, { record, weekStartDay, suppress }] of targets) {
          if (suppress.length === 0) continue;
          const base: Week = record ?? {
            weekStart, weekStartDay, seed: 0, accepted: null, adjustments: 0, adjustmentsAtAcceptance: null,
            fixedCopy: [], suppressed: [], sessions: [], createdAt: now, updatedAt: now,
          };
          const saved = await saveWeekIn(tx, refreshWeek(base, copy, [...base.suppressed, ...suppress], now));
          if (!saved.ok) return saved;
          touched.push({ weekStart, before: record, after: saved.value });
        }
        const state = await read(tx);
        return state.ok ? ok({ state: state.value, touched }) : state;
      });
      box.touched = done.touched;
      return done.state;
    },
    inverse: () => restoreWeeks(deps, boxes.forInverse()),
  };
}
