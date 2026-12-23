// Repositório das atividades (T-024; DATA_MODEL `activities`, I-02, I-07, I-13; RN-73, RN-75). Uma transação por operação (I-01).
// As versões `...In` rodam dentro da transação de quem chama (lote de revisão).
import { LIMITS } from '../../domain/limits';
import type { DataError } from '../../domain/model/data-error';
import type { Activity, Id, Priority, TimeWindow, Timestamp } from '../../domain/model/types';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { runTransaction } from '../db';
import type { DataDb, Tx } from '../db';
import { STORE } from '../storage-keys';
import { byId, requireType, stampAfter } from './shared';

export interface NewActivityInput {
  readonly title: string;
  readonly typeId: Id;
  readonly sessions: number;
  readonly sessionMinutes: number;
  readonly priority: Priority;
  readonly window: TimeWindow | null;
  readonly windowStrict: boolean;
}

export type ActivityPatch = Partial<NewActivityInput>;

const STORES = [STORE.types, STORE.activities] as const;

/** RN-73: o limite conta só as ativas; as arquivadas não ocupam vaga. */
export async function requireActivityRoom(tx: Tx, adding: number): Promise<Result<true, DataError>> {
  const all = await tx.getAll(STORE.activities);
  if (!all.ok) return all;
  const count = all.value.filter((a) => !a.archived).length;
  const max = LIMITS.activitiesMax;
  if (count + adding > max) return err({ code: 'LIMIT_REACHED', store: STORE.activities, details: { count, adding, max } });
  return ok(true);
}

/** Cria a atividade dentro da transação: limite de 40 (RN-73), tipo existente (I-02), ID novo, decodificador na gravação. */
export async function addActivityIn(tx: Tx, input: NewActivityInput, now: Timestamp): Promise<Result<Activity, DataError>> {
  const room = await requireActivityRoom(tx, 1);
  if (!room.ok) return room;
  const type = await requireType(tx, input.typeId, STORE.activities);
  if (!type.ok) return type;
  return tx.create(STORE.activities, (id) => ({ ...input, id, createdAt: now, updatedAt: now }));
}

export function createActivity(db: DataDb, input: NewActivityInput, now: Timestamp): Promise<Result<Activity, DataError>> {
  return runTransaction(db, STORES, 'readwrite', (tx) => addActivityIn(tx, input, now));
}

export function getActivity(db: DataDb, id: Id): Promise<Result<Activity | null, DataError>> {
  return runTransaction(db, STORES, 'readonly', (tx) => tx.get(STORE.activities, id));
}

/** As atividades ativas, por `id`. Registro corrompido = `INCONSISTENT_RECORD` (nada é apagado). */
export async function listActivities(db: DataDb): Promise<Result<readonly Activity[], DataError>> {
  const all = await listAllActivities(db);
  return all.ok ? ok(all.value.filter((a) => !a.archived)) : all;
}

/** Com as arquivadas: só para dar nome às sessões de semanas passadas. */
export function listAllActivities(db: DataDb): Promise<Result<readonly Activity[], DataError>> {
  return runTransaction(db, STORES, 'readonly', async (tx) => {
    const all = await tx.getAll(STORE.activities);
    return all.ok ? ok(byId(all.value)) : all;
  });
}

export function updateActivity(db: DataDb, id: Id, patch: ActivityPatch, now: Timestamp): Promise<Result<Activity, DataError>> {
  return runTransaction(db, STORES, 'readwrite', (tx) => updateActivityIn(tx, id, patch, now));
}

/** `updateActivity` dentro da transação de quem chama. Arquivada não se edita (`NOT_FOUND`). */
export async function updateActivityIn(tx: Tx, id: Id, patch: ActivityPatch, now: Timestamp): Promise<Result<Activity, DataError>> {
  const current = await tx.get(STORE.activities, id);
  if (!current.ok) return current;
  if (current.value === null || current.value.archived) return err({ code: 'NOT_FOUND', store: STORE.activities, key: id });
  if (patch.typeId !== undefined && patch.typeId !== current.value.typeId) {
    const type = await requireType(tx, patch.typeId, STORE.activities);
    if (!type.ok) return type;
  }
  return tx.put(STORE.activities, { ...current.value, ...patch, id, updatedAt: stampAfter(now, current.value.createdAt) });
}

export function removeActivity(db: DataDb, id: Id): Promise<Result<void, DataError>> {
  return runTransaction(db, STORES, 'readwrite', async (tx) => {
    const current = await tx.get(STORE.activities, id);
    if (!current.ok) return current;
    if (current.value === null) return err({ code: 'NOT_FOUND', store: STORE.activities, key: id });
    return tx.delete(STORE.activities, id);
  });
}
