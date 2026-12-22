// Lote da revisão (T-024; RN-75, RF-05, RF-17, I-01, I-02, I-07, I-09). Confirmar a revisão grava N fixos e atividades numa
// ÚNICA transação: tudo ou nada. Falha em qualquer item (limite, tipo inexistente, registro inválido, erro do banco) aborta e nada muda.
// O inverso (`restoreItemsState`) devolve fixos e atividades ao estado de antes, com os mesmos carimbos; o contador de IDs só cresce (I-09).
import type { DataError } from '../../domain/model/data-error';
import type { Activity, FixedItem, Timestamp } from '../../domain/model/types';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { runTransaction } from '../db';
import type { DataDb, Tx } from '../db';
import { STORE } from '../storage-keys';
import { addActivityIn } from './activities-repository';
import type { NewActivityInput } from './activities-repository';
import { addFixedIn } from './fixed-repository';
import type { NewFixedInput } from './fixed-repository';
import { byId, invalid, sameRecord } from './shared';

export type NewItem = ({ readonly kind: 'fixed' } & NewFixedInput) | ({ readonly kind: 'activity' } & NewActivityInput);

/** Fatia que a revisão enxerga: fixos e atividades. */
export interface ItemsState {
  readonly fixed: readonly FixedItem[];
  readonly activities: readonly Activity[];
}

const STORES = [STORE.types, STORE.fixed, STORE.activities] as const;

async function readItems(tx: Tx): Promise<Result<ItemsState, DataError>> {
  const fixed = await tx.getAll(STORE.fixed);
  if (!fixed.ok) return fixed;
  const activities = await tx.getAll(STORE.activities);
  if (!activities.ok) return activities;
  return ok({ fixed: byId(fixed.value), activities: byId(activities.value) });
}

export function loadItemsState(db: DataDb): Promise<Result<ItemsState, DataError>> {
  return runTransaction(db, STORES, 'readonly', readItems);
}

/** Grava os itens revisados, na ordem, numa transação. Lote vazio não muda nada. Devolve o estado lido na mesma transação. */
export function confirmItems(db: DataDb, items: readonly NewItem[], now: Timestamp): Promise<Result<ItemsState, DataError>> {
  return runTransaction(db, STORES, 'readwrite', async (tx) => {
    for (const item of items) {
      const { kind, ...input } = item; // a marca de tipo não é campo do registro
      const saved = kind === 'fixed' ? await addFixedIn(tx, input as NewFixedInput, now) : await addActivityIn(tx, input as NewActivityInput, now);
      if (!saved.ok) return saved;
    }
    return readItems(tx);
  });
}

/**
 * Desfazer: leva fixos e atividades ao `snapshot`, registro a registro, com os mesmos carimbos: apaga o que não existia nele e
 * regrava o que mudou ou sumiu. Não devolve ID ao contador. Recusa regravar item cujo tipo deixou de existir (I-02).
 */
export function restoreItemsState(db: DataDb, snapshot: ItemsState): Promise<Result<ItemsState, DataError>> {
  return runTransaction(db, STORES, 'readwrite', (tx) => restoreItemsIn(tx, snapshot));
}

/** `restoreItemsState` dentro da transação de quem chama (stores `types`, `fixed` e `activities`). */
export async function restoreItemsIn(tx: Tx, snapshot: ItemsState): Promise<Result<ItemsState, DataError>> {
  const current = await readItems(tx);
  if (!current.ok) return current;
  const types = await tx.getAll(STORE.types);
  if (!types.ok) return types;
  const typeIds = new Set(types.value.map((t) => t.id));
  const plans = [
    { store: STORE.fixed, snap: snapshot.fixed, live: current.value.fixed },
    { store: STORE.activities, snap: snapshot.activities, live: current.value.activities },
  ] as const;
  for (const { store, snap, live } of plans) {
    const keep = new Set(snap.map((r) => r.id));
    for (const record of live) {
      if (keep.has(record.id)) continue;
      const deleted = await tx.delete(store, record.id);
      if (!deleted.ok) return deleted;
    }
  }
  for (const record of snapshot.fixed) {
    if (sameRecord(record, current.value.fixed.find((f) => f.id === record.id))) continue;
    if (!typeIds.has(record.typeId)) return err(invalid(STORE.fixed, 'DANGLING_REF', 'typeId'));
    const saved = await tx.put(STORE.fixed, record);
    if (!saved.ok) return saved;
  }
  for (const record of snapshot.activities) {
    if (sameRecord(record, current.value.activities.find((a) => a.id === record.id))) continue;
    if (!typeIds.has(record.typeId)) return err(invalid(STORE.activities, 'DANGLING_REF', 'typeId'));
    const saved = await tx.put(STORE.activities, record);
    if (!saved.ok) return saved;
  }
  return readItems(tx);
}
