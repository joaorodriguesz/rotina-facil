// Editar e remover fixos e atividades cadastrados (T-035, T-047; RF-06, RF-16, RN-60..63, RN-65, RN-66).
// Criar é o caso de uso `confirmReview` (mesma gravação atômica). Cada `run` é UMA transação.
// Editar ou remover um fixo age no item inteiro (o par noturno junto). Remover atividade tira, na MESMA transação, as
// sessões dela das semanas não passadas (RN-63). Se uma semana passada (congelada, RN-65) a usa, o registro não é apagado:
// fica arquivado (`archived`), só para dar nome ao histórico (I-03), fora das listas, da proposta e do limite de 40.
// Editar ou remover um fixo ("todas") regrava, na mesma transação, a semana atual e as futuras gravadas: cópia dos fixos,
// "precisa reajustar" e supressões (`refreshSavedWeeksIn`); as passadas não mudam.
// "Só esta ocorrência" de um fixo é uma supressão na semana da data (`removeFixedOccurrenceUseCase`); o par noturno perde as
// duas metades da mesma noite, mesmo em semanas diferentes. De uma atividade, é remover a sessão (`removeSavedSession`).
// Critério de T-016: inverso exato e `adjustDelta` 0 (editar a regra não é ajuste da proposta, D-25). O inverso devolve só o
// que o passo tocou e recusa se isso mudou depois (`UNDO_CONFLICT`); semana que virou passada depois não é regravada.
import type { UseCase } from '../use-case';
import type { DataError } from '../../domain/model/data-error';
import type { Activity, FixedItem, Id, Suppression, Week } from '../../domain/model/types';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { addDays, dayOfWeek, firstDayOfWeek, isPastWeek, isValidDate, type DateStr, type DayOfWeek } from '../../domain';
import { LIMITS } from '../../domain/limits';
import { runTransaction } from '../../persistence/db';
import type { DataDb, Tx } from '../../persistence/db';
import { requireActivityRoom, updateActivityIn, type NewActivityInput } from '../../persistence/repositories/activities-repository';
import { fixedGroup, removeFixedGroupIn, replaceFixedIn, type NewFixedInput } from '../../persistence/repositories/fixed-repository';
import type { ItemsState } from '../../persistence/repositories/review-repository';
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

/** Um registro que o passo mudou: como era e como ficou, lidos na transação dele (`null` = não existia). */
interface Delta<T> {
  readonly key: number | string;
  readonly before: T | null;
  readonly after: T | null;
}

/** Só o que o passo tocou: é o que o inverso confere e devolve. */
interface Touched {
  readonly fixed: readonly Delta<FixedItem>[];
  readonly activities: readonly Delta<Activity>[];
  readonly weeks: readonly Delta<Week>[];
  /** Todas as semanas como o passo as deixou (JSON): distingue as criadas ou mudadas depois dele. */
  readonly left: ReadonlySet<string>;
}

function delta<T>(before: readonly T[], after: readonly T[], keyOf: (record: T) => number | string): Delta<T>[] {
  const olds = new Map(before.map((r) => [keyOf(r), r]));
  const news = new Map(after.map((r) => [keyOf(r), r]));
  return [...new Set([...olds.keys(), ...news.keys()])]
    .map((key) => ({ key, before: olds.get(key) ?? null, after: news.get(key) ?? null }))
    .filter((d) => JSON.stringify(d.before) !== JSON.stringify(d.after));
}

const touchedBetween = (before: ManageState, after: ManageState): Touched => ({
  fixed: delta(before.fixed, after.fixed, (f) => f.id),
  activities: delta(before.activities, after.activities, (a) => a.id),
  weeks: delta(before.weeks, after.weeks, (w) => w.weekStart),
  left: new Set(after.weeks.map((w) => JSON.stringify(w))),
});

/** Preenchida pelo `run`, lida pelo inverso; uma por execução (a store chama `inverse` antes de `run`). */
interface Box {
  touched: Touched | null;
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

const changedSince = <T>(current: readonly T[], deltas: readonly Delta<T>[], keyOf: (record: T) => number | string): boolean =>
  deltas.some((d) => JSON.stringify(current.find((r) => keyOf(r) === d.key) ?? null) !== JSON.stringify(d.after));

/** Devolve fixos e atividades tocados ao que eram, conferindo tipo e limites (RN-73). */
async function restoreItems(tx: Tx, touched: Touched): Promise<Result<void, DataError>> {
  const types = await tx.getAll('types');
  if (!types.ok) return types;
  const typeIds = new Set(types.value.map((t) => t.id));
  for (const store of ['fixed', 'activities'] as const) {
    for (const { key, before } of touched[store]) {
      if (before === null) {
        const deleted = await tx.delete(store, key);
        if (!deleted.ok) return deleted;
        continue;
      }
      if (!typeIds.has(before.typeId)) return err({ code: 'INVALID_RECORD', store, issues: [{ code: 'DANGLING_REF', path: 'typeId' }] });
      const saved = await tx.put(store, before);
      if (!saved.ok) return saved;
    }
  }
  if (touched.fixed.some((d) => d.before !== null && d.after === null)) {
    const count = await tx.count('fixed');
    if (!count.ok) return count;
    if (count.value > LIMITS.fixedMax) return err({ code: 'LIMIT_REACHED', store: 'fixed' });
  }
  const revived = touched.activities.some((d) => d.before !== null && !d.before.archived && (d.after === null || d.after.archived));
  return revived ? requireActivityRoom(tx, 0).then((room) => (room.ok ? ok(undefined) : room)) : ok(undefined);
}

/**
 * Inverso de um passo (RF-17): devolve SÓ o que ele tocou. Recusa, sem gravar, se algum desses registros mudou depois
 * (`UNDO_CONFLICT`); o que não foi tocado, ou foi criado depois, fica como está. Semana que virou passada não se regrava:
 * `refuse` recusa o passo inteiro, `skip` devolve o resto.
 */
function restoreStep(deps: ItemDeps, source: Box, past: 'refuse' | 'skip'): UseCase<ManageState> {
  const boxes = slot();
  return {
    name: 'items.restore',
    adjustDelta: 0,
    run: async () => {
      const box = boxes.forRun();
      const done = await transact(deps, 'readwrite', async (tx) => {
        const step = source.touched;
        if (step === null) throw new WeekUseCaseError('INVALID_INPUT');
        const current = await read(tx);
        if (!current.ok) return current;
        const today = deps.clock.localNow().date;
        const weeks = step.weeks.filter((d) => !isPastWeek(String(d.key), today));
        if (past === 'refuse' && weeks.length < step.weeks.length) throw new WeekUseCaseError('WEEK_FROZEN');
        if (
          changedSince(current.value.fixed, step.fixed, (f) => f.id) ||
          changedSince(current.value.activities, step.activities, (a) => a.id) ||
          changedSince(current.value.weeks, weeks, (w) => w.weekStart)
        ) {
          throw new WeekUseCaseError('UNDO_CONFLICT');
        }
        const items = await restoreItems(tx, step);
        if (!items.ok) return items;
        for (const { key, before } of weeks) {
          const saved = before === null ? await tx.delete('weeks', key) : await saveWeekIn(tx, before);
          if (!saved.ok) return saved;
        }
        // semana criada ou mudada DEPOIS do passo tem a cópia dos fixos do passo: passa a acompanhar os devolvidos (RN-65)
        if (step.fixed.length > 0) {
          const untouched = current.value.weeks.filter((w) => step.left.has(JSON.stringify(w))).map((w) => w.weekStart);
          const restored = step.weeks.map((d) => String(d.key));
          const refreshed = await refreshSavedWeeksIn(tx, deps.clock, new Set([...untouched, ...restored]));
          if (!refreshed.ok) return refreshed;
        }
        const state = await read(tx);
        return state.ok ? ok({ state: state.value, touched: touchedBetween(current.value, state.value) }) : state;
      });
      box.touched = done.touched;
      return done.state;
    },
    inverse: () => restoreStep(deps, boxes.forInverse(), past),
  };
}

/** Passo sobre o cadastro: uma transação que lê, aplica `change`, lê de novo e guarda o que mudou. */
function itemStep(deps: ItemDeps, name: string, change: (tx: Tx) => Promise<Result<unknown, DataError>>): UseCase<ManageState> {
  const boxes = slot();
  return {
    name,
    adjustDelta: 0,
    run: async () => {
      const box = boxes.forRun();
      const done = await unwrap(
        runTransaction(deps.db, WEEK_STORES, 'readwrite', async (tx) => {
          const before = await read(tx);
          if (!before.ok) return before;
          const changed = await change(tx);
          if (!changed.ok) return changed;
          const after = await read(tx);
          return after.ok ? ok({ state: after.value, touched: touchedBetween(before.value, after.value) }) : after;
        }),
      );
      box.touched = done.touched;
      return done.state;
    },
    inverse: () => restoreStep(deps, boxes.forInverse(), 'skip'),
  };
}

export const updateFixedUseCase = (deps: ItemDeps, id: Id, input: NewFixedInput): UseCase<ManageState> =>
  itemStep(deps, 'items.updateFixed', (tx) => thenRefresh(tx, deps, replaceFixedIn(tx, id, input, deps.clock.nowSeconds())));

export const removeFixedUseCase = (deps: ItemDeps, id: Id): UseCase<ManageState> =>
  itemStep(deps, 'items.removeFixed', (tx) => thenRefresh(tx, deps, removeFixedGroupIn(tx, id)));

export const updateActivityUseCase = (deps: ItemDeps, id: Id, input: NewActivityInput): UseCase<ManageState> =>
  itemStep(deps, 'items.updateActivity', (tx) => updateActivityIn(tx, id, input, deps.clock.nowSeconds()));

async function removeActivityIn(tx: Tx, id: Id, deps: ItemDeps): Promise<Result<void, DataError>> {
  const current = await tx.get('activities', id);
  if (!current.ok) return current;
  const activity = current.value;
  if (activity === null || activity.archived) return err({ code: 'NOT_FOUND', store: 'activities', key: id });
  const weeks = await tx.getAll('weeks');
  if (!weeks.ok) return weeks;
  const using = weeks.value.filter((w) => w.sessions.some((s) => s.activityId === id));
  const today = deps.clock.localNow().date;
  const now = deps.clock.nowSeconds();
  // com sessão em semana passada (congelada), o registro fica arquivado para o histórico
  const gone = using.some((w) => isPastWeek(w.weekStart, today))
    ? await tx.put('activities', { ...activity, archived: true, updatedAt: Math.max(now, activity.createdAt) })
    : await tx.delete('activities', id);
  if (!gone.ok) return gone;
  for (const week of using) {
    if (isPastWeek(week.weekStart, today)) continue;
    const sessions = week.sessions.filter((s) => s.activityId !== id);
    const saved = await saveWeekIn(tx, { ...week, sessions, updatedAt: Math.max(now, week.createdAt) });
    if (!saved.ok) return saved;
  }
  return ok(undefined);
}

export const removeActivityUseCase = (deps: ItemDeps, id: Id): UseCase<ManageState> =>
  itemStep(deps, 'items.removeActivity', (tx) => removeActivityIn(tx, id, deps));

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
        const written: Delta<Week>[] = [];
        for (const [weekStart, { record, weekStartDay, suppress }] of targets) {
          if (suppress.length === 0) continue;
          const base: Week = record ?? {
            weekStart, weekStartDay, seed: 0, accepted: null, adjustments: 0, adjustmentsAtAcceptance: null,
            fixedCopy: [], suppressed: [], sessions: [], createdAt: now, updatedAt: now,
          };
          const saved = await saveWeekIn(tx, refreshWeek(base, copy, [...base.suppressed, ...suppress], now));
          if (!saved.ok) return saved;
          written.push({ key: weekStart, before: record, after: saved.value });
        }
        const state = await read(tx);
        return state.ok ? ok({ state: state.value, touched: { fixed: [], activities: [], weeks: written, left: new Set<string>() } }) : state;
      });
      box.touched = done.touched;
      return done.state;
    },
    inverse: () => restoreStep(deps, boxes.forInverse(), 'refuse'),
  };
}
