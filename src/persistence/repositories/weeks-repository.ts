// Repositório das semanas materializadas (T-029; DATA_MODEL `weeks`, I-02, I-03, I-07, I-09; RN-65, RN-73, RN-75).
// Cada operação pública é UMA transação. As versões `...In` rodam dentro da transação de quem chama (casos de uso), que precisa
// incluir `WEEK_STORES`. A persistência não decide o que é "semana passada" nem lê relógio: o congelamento é do caso de uso.
import { LIMITS } from '../../domain/limits';
import type { DataError } from '../../domain/model/data-error';
import type { Week } from '../../domain/model/types';
import { addDays } from '../../domain/time/calendar';
import type { DateStr } from '../../domain/time/calendar';
import { ownerOf } from '../../domain/time/week';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { runTransaction } from '../db';
import type { DataDb, Tx } from '../db';
import { STORE } from '../storage-keys';
import { invalid } from './shared';

export const WEEK_STORES = [STORE.types, STORE.fixed, STORE.activities, STORE.weeks] as const;

/** Grava (cria ou substitui) a semana. A 157ª semana é `LIMIT_REACHED`; tipo ou atividade inexistente é `DANGLING_REF`. */
export async function saveWeekIn(tx: Tx, week: Week): Promise<Result<Week, DataError>> {
  const current = await tx.get(STORE.weeks, week.weekStart);
  if (!current.ok) return current;
  if (current.value === null) {
    const count = await tx.count(STORE.weeks);
    if (!count.ok) return count;
    if (count.value + 1 > LIMITS.weeksMax) {
      return err({ code: 'LIMIT_REACHED', store: STORE.weeks, details: { count: count.value, adding: 1, max: LIMITS.weeksMax } });
    }
  }
  const types = await tx.getAll(STORE.types);
  if (!types.ok) return types;
  const typeIds = new Set(types.value.map((t) => t.id));
  if (week.fixedCopy.some((c) => !typeIds.has(c.typeId))) return err(invalid(STORE.weeks, 'DANGLING_REF', 'fixedCopy'));
  const activities = await tx.getAll(STORE.activities);
  if (!activities.ok) return activities;
  const activityIds = new Set(activities.value.map((a) => a.id));
  if (week.sessions.some((s) => !activityIds.has(s.activityId))) return err(invalid(STORE.weeks, 'DANGLING_REF', 'sessions'));
  const highest = week.sessions.reduce((max, s) => (Number.isSafeInteger(s.id) ? Math.max(max, s.id) : max), 0);
  const advanced = await tx.advanceCounter('session', highest);
  if (!advanced.ok) return advanced;
  return tx.put(STORE.weeks, week);
}

/** Semanas gravadas com início entre `date - back` e `date + ahead`. */
export async function findWeeksIn(tx: Tx, date: DateStr, back: number, ahead = 0): Promise<Result<readonly Week[], DataError>> {
  const out: Week[] = [];
  for (let offset = -back; offset <= ahead; offset += 1) {
    const start = addDays(date, offset);
    if (start === null) continue;
    const found = await tx.get(STORE.weeks, start);
    if (!found.ok) return found;
    if (found.value !== null) out.push(found.value);
  }
  return ok(out);
}

/** Semana gravada a que `date` pertence, qualquer que seja o início com que foi gravada (RN-08, D-66, D-87). */
export async function findWeekIn(tx: Tx, date: DateStr): Promise<Result<Week | null, DataError>> {
  const found = await findWeeksIn(tx, date, 6);
  return found.ok ? ok(ownerOf(date, found.value)) : found;
}

export function saveWeek(db: DataDb, week: Week): Promise<Result<Week, DataError>> {
  return runTransaction(db, WEEK_STORES, 'readwrite', (tx) => saveWeekIn(tx, week));
}

export function getWeek(db: DataDb, weekStart: DateStr): Promise<Result<Week | null, DataError>> {
  return runTransaction(db, WEEK_STORES, 'readonly', (tx) => tx.get(STORE.weeks, weekStart));
}

/** Todas as semanas, por `weekStart`. */
export function listWeeks(db: DataDb): Promise<Result<readonly Week[], DataError>> {
  return runTransaction(db, WEEK_STORES, 'readonly', async (tx) => {
    const all = await tx.getAll(STORE.weeks);
    return all.ok ? ok([...all.value].sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1))) : all;
  });
}

/** Remove uma semana (inclusive passada, para liberar o limite de 156, DATA_MODEL M8). Os IDs de sessão não são reusados. */
export function removeWeek(db: DataDb, weekStart: DateStr): Promise<Result<void, DataError>> {
  return runTransaction(db, WEEK_STORES, 'readwrite', async (tx) => {
    const current = await tx.get(STORE.weeks, weekStart);
    if (!current.ok) return current;
    if (current.value === null) return err({ code: 'NOT_FOUND', store: STORE.weeks, key: weekStart });
    return tx.delete(STORE.weeks, weekStart);
  });
}
