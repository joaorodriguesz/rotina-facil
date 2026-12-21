// Repositório dos compromissos fixos (T-024; DATA_MODEL `fixed`, I-02, I-07, I-13, I-14; RN-01, RN-66, RN-73, RN-75).
// Cada operação pública é UMA transação (I-01). As versões `...In` rodam dentro da transação de quem chama (lote de revisão).
// Fixo que cruza a meia-noite vira DOIS registros (`splitOvernight`), cada metade com o `pairId` = menor `id` das duas (I-13).
// Editar uma metade não propaga à outra (aplicar ao par é de T-035/T-047); remover uma metade zera o `pairId` da outra (I-14).
import { LIMITS } from '../../domain/limits';
import type { DataError } from '../../domain/model/data-error';
import type { FixedItem, Id, Timestamp } from '../../domain/model/types';
import type { DayOfWeek } from '../../domain/time/calendar';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { pairIdOf, splitOvernight } from '../../domain/rules/overnight';
import type { OvernightError } from '../../domain/rules/overnight';
import { runTransaction } from '../db';
import type { DataDb, Tx } from '../db';
import { STORE } from '../storage-keys';
import { byId, invalid, requireRoom, requireType, stampAfter } from './shared';

export interface NewFixedInput {
  readonly title: string;
  readonly typeId: Id;
  readonly days: readonly number[];
  /** Minutos do dia na grade de 15. `end` menor que `start` cruza a meia-noite (par, RN-66); `end` 0 é 24:00. */
  readonly start: number;
  readonly end: number;
}

export interface FixedPatch {
  readonly title?: string;
  readonly typeId?: Id;
  readonly days?: readonly DayOfWeek[];
  readonly start?: number;
  readonly end?: number;
}

const STORES = [STORE.types, STORE.fixed] as const;

const SPLIT_ISSUE: Record<OvernightError, { code: 'OUT_OF_RANGE' | 'NOT_IN_GRID' | 'INCONSISTENT_FIELDS'; path: string }> = {
  NO_DAYS: { code: 'OUT_OF_RANGE', path: 'days' },
  INVALID_DAY: { code: 'OUT_OF_RANGE', path: 'days' },
  INVALID_TIME: { code: 'NOT_IN_GRID', path: 'start' },
  ZERO_LENGTH: { code: 'INCONSISTENT_FIELDS', path: 'end' },
};

/** Cria o fixo (1 registro) ou o par noturno (2 registros) dentro da transação. O limite de 60 conta registros. */
export async function addFixedIn(tx: Tx, input: NewFixedInput, now: Timestamp): Promise<Result<readonly FixedItem[], DataError>> {
  const split = splitOvernight(input.days, input.start, input.end);
  if (!split.ok) {
    const issue = SPLIT_ISSUE[split.error];
    return err(invalid(STORE.fixed, issue.code, issue.path));
  }
  const blocks = split.value.kind === 'single' ? [split.value.block] : [split.value.first, split.value.second];
  const room = await requireRoom(tx, STORE.fixed, blocks.length, LIMITS.fixedMax);
  if (!room.ok) return room;
  const type = await requireType(tx, input.typeId, STORE.fixed);
  if (!type.ok) return type;
  const ids: Id[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const id = await tx.nextId('fixed');
    if (!id.ok) return id;
    ids.push(id.value);
  }
  const pairId = blocks.length === 2 ? pairIdOf(ids[0]!, ids[1]!) : null;
  const saved: FixedItem[] = [];
  for (const [i, block] of blocks.entries()) {
    const put = await tx.put(STORE.fixed, {
      id: ids[i]!, title: input.title, typeId: input.typeId, days: block.days, start: block.start, end: block.end, pairId,
      createdAt: now, updatedAt: now,
    });
    if (!put.ok) return put;
    saved.push(put.value);
  }
  return ok(saved);
}

/** Cria um fixo (ou o par noturno) numa transação. Devolve os registros criados, na ordem das metades. */
export function createFixed(db: DataDb, input: NewFixedInput, now: Timestamp): Promise<Result<readonly FixedItem[], DataError>> {
  return runTransaction(db, STORES, 'readwrite', (tx) => addFixedIn(tx, input, now));
}

export function getFixed(db: DataDb, id: Id): Promise<Result<FixedItem | null, DataError>> {
  return runTransaction(db, STORES, 'readonly', (tx) => tx.get(STORE.fixed, id));
}

/** Todos os fixos, por `id`. Registro corrompido = `INCONSISTENT_RECORD` (nada é apagado). */
export function listFixed(db: DataDb): Promise<Result<readonly FixedItem[], DataError>> {
  return runTransaction(db, STORES, 'readonly', async (tx) => {
    const all = await tx.getAll(STORE.fixed);
    return all.ok ? ok(byId(all.value)) : all;
  });
}

/** Edita campos de UM registro (a outra metade de um par não muda). `id`, `pairId` e `createdAt` não mudam. */
export function updateFixed(db: DataDb, id: Id, patch: FixedPatch, now: Timestamp): Promise<Result<FixedItem, DataError>> {
  return runTransaction(db, STORES, 'readwrite', async (tx) => {
    const current = await tx.get(STORE.fixed, id);
    if (!current.ok) return current;
    if (current.value === null) return err({ code: 'NOT_FOUND', store: STORE.fixed, key: id });
    if (patch.typeId !== undefined && patch.typeId !== current.value.typeId) {
      const type = await requireType(tx, patch.typeId, STORE.fixed);
      if (!type.ok) return type;
    }
    return tx.put(STORE.fixed, { ...current.value, ...patch, id, pairId: current.value.pairId, updatedAt: stampAfter(now, current.value.createdAt) });
  });
}

/** Remove UM registro; se era metade de par, a outra metade fica avulsa (`pairId` nulo) na mesma transação (I-14). */
export function removeFixed(db: DataDb, id: Id, now: Timestamp): Promise<Result<void, DataError>> {
  return runTransaction(db, STORES, 'readwrite', async (tx) => {
    const current = await tx.get(STORE.fixed, id);
    if (!current.ok) return current;
    if (current.value === null) return err({ code: 'NOT_FOUND', store: STORE.fixed, key: id });
    const pairId = current.value.pairId;
    // a outra metade é lida antes de apagar: sem uma das metades, a leitura da lista acusaria `BAD_PAIR` (I-13)
    const all = await tx.getAll(STORE.fixed);
    if (!all.ok) return all;
    const deleted = await tx.delete(STORE.fixed, id);
    if (!deleted.ok) return deleted;
    if (pairId !== null) {
      for (const other of all.value.filter((f) => f.pairId === pairId && f.id !== id)) {
        const saved = await tx.put(STORE.fixed, { ...other, pairId: null, updatedAt: stampAfter(now, other.createdAt) });
        if (!saved.ok) return saved;
      }
    }
    return ok(undefined);
  });
}
