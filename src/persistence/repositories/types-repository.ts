// Repositório dos tipos de rotina (T-019; DATA_MODEL `types`, I-02, I-06, I-12, "Remover tipo"; RN-40..42, D-49).
// Cada operação é UMA transação (I-01): lê o estado atual, aplica a regra pura de `domain/rules/routine-types.ts` e grava;
// qualquer erro faz `abort` e nada muda. O relógio não é lido aqui: o carimbo `now` vem do caso de uso.
// Pontos de extensão da remoção (README): cópias congeladas das semanas (T-029, D-49) e itens da subrotina com o limite de 30
// do destino (T-050). Até lá, referências nesses stores recusam a remoção (`TYPE_REFERENCED`), nunca deixam referência solta (I-02).
import { buildInitialTypes, checkTypeRemoval, createRoutineType, INITIAL_TYPE_COUNT, reassignType, updateRoutineType } from '../../domain/rules/routine-types';
import type { NewTypeInput, TypePatch } from '../../domain/rules/routine-types';
import type { DataError } from '../../domain/model/data-error';
import type { Activity, FixedItem, Id, ReminderSetting, RoutineType, Task, Timestamp } from '../../domain/model/types';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { runTransaction } from '../db';
import type { DataDb, Tx } from '../db';
import { STORE } from '../storage-keys';

/** Fatia dos dados que os casos de uso de tipos enxergam: tipos, fixos, atividades, tarefas e lembretes por tipo (`kv/settings`). */
export interface TypesState {
  readonly types: readonly RoutineType[];
  readonly fixed: readonly FixedItem[];
  readonly activities: readonly Activity[];
  readonly tasks: readonly Task[];
  readonly reminders: readonly ReminderSetting[];
}

const STORES = [STORE.types, STORE.fixed, STORE.activities, STORE.weeks, STORE.tasks, STORE.subroutineItems] as const;

const byId = <T extends { readonly id: Id }>(list: readonly T[]): readonly T[] => [...list].sort((a, b) => a.id - b.id);

/** I-12: vazio é válido (antes da primeira abertura); com tipos, exatamente um `isDefault`. */
function checkDefaultType(types: readonly RoutineType[]): Result<readonly RoutineType[], DataError> {
  if (types.length > 0 && types.filter((t) => t.isDefault).length !== 1) {
    return err({ code: 'INCONSISTENT_RECORD', store: STORE.types, issues: [{ code: 'INCONSISTENT_FIELDS', path: 'isDefault' }] });
  }
  return ok(types);
}

async function readTypes(tx: Tx): Promise<Result<readonly RoutineType[], DataError>> {
  const all = await tx.getAll(STORE.types);
  if (!all.ok) return all;
  return checkDefaultType(byId(all.value));
}

async function readState(tx: Tx): Promise<Result<TypesState, DataError>> {
  const types = await readTypes(tx);
  if (!types.ok) return types;
  const fixed = await tx.getAll(STORE.fixed);
  if (!fixed.ok) return fixed;
  const activities = await tx.getAll(STORE.activities);
  if (!activities.ok) return activities;
  const tasks = await tx.getAll(STORE.tasks);
  if (!tasks.ok) return tasks;
  const settings = await tx.settings();
  if (!settings.ok) return settings;
  return ok({
    types: types.value,
    fixed: byId(fixed.value),
    activities: byId(activities.value),
    tasks: byId(tasks.value),
    reminders: settings.value.reminders,
  });
}

/** Estado atual dos tipos e do que os usa (leitura). */
export function loadTypesState(db: DataDb): Promise<Result<TypesState, DataError>> {
  return runTransaction(db, STORES, 'readonly', readState);
}

/** Primeira abertura (I-12): sem tipos, cria os cinco iniciais numa transação; com tipos, não mexe em nada. */
export function seedInitialTypes(db: DataDb, now: Timestamp): Promise<Result<TypesState, DataError>> {
  return runTransaction(db, STORES, 'readwrite', async (tx) => {
    const count = await tx.count(STORE.types);
    if (!count.ok) return count;
    if (count.value === 0) {
      const ids: Id[] = [];
      for (let i = 0; i < INITIAL_TYPE_COUNT; i += 1) {
        const id = await tx.nextId('type');
        if (!id.ok) return id;
        ids.push(id.value);
      }
      for (const type of buildInitialTypes(ids, now)) {
        const saved = await tx.put(STORE.types, type);
        if (!saved.ok) return saved;
      }
    }
    return readState(tx);
  });
}

/** Cria um tipo da pessoa (RN-41): até 10, nome único sem diferenciar caixa, até 30 caracteres. */
export function createType(db: DataDb, input: NewTypeInput, now: Timestamp): Promise<Result<TypesState, DataError>> {
  return runTransaction(db, STORES, 'readwrite', async (tx) => {
    const types = await readTypes(tx);
    if (!types.ok) return types;
    // O ID reservado volta ao contador se a regra recusar: a transação inteira aborta (I-01).
    const id = await tx.nextId('type');
    if (!id.ok) return id;
    const created = createRoutineType(types.value, input, id.value, now);
    if (!created.ok) return created;
    const saved = await tx.put(STORE.types, created.value);
    if (!saved.ok) return saved;
    return readState(tx);
  });
}

/** Renomeia, recolore, troca o ícone e/ou edita as janelas de um tipo (RN-41, RN-12). */
export function updateType(db: DataDb, id: Id, patch: TypePatch, now: Timestamp): Promise<Result<TypesState, DataError>> {
  return runTransaction(db, STORES, 'readwrite', async (tx) => {
    const types = await readTypes(tx);
    if (!types.ok) return types;
    const updated = updateRoutineType(types.value, id, patch, now);
    if (!updated.ok) return updated;
    const saved = await tx.put(STORE.types, updated.value);
    if (!saved.ok) return saved;
    return readState(tx);
  });
}

/** Algum registro dos stores que a remoção ainda não sabe reatribuir aponta para o tipo? (extensão: T-029, T-050; tarefas já são reatribuídas). */
async function unhandledReference(tx: Tx, typeId: Id): Promise<Result<string | null, DataError>> {
  const items = await tx.getAll(STORE.subroutineItems);
  if (!items.ok) return items;
  if (items.value.some((i) => i.typeId === typeId)) return ok(STORE.subroutineItems);
  const weeks = await tx.getAll(STORE.weeks);
  if (!weeks.ok) return weeks;
  if (weeks.value.some((w) => w.fixedCopy.some((c) => c.typeId === typeId))) return ok(STORE.weeks);
  return ok(null);
}

/**
 * Remove um tipo (RN-42, DATA_MODEL "Remover tipo"), tudo numa transação: "Outros" é protegido; em uso exige destino;
 * reatribui fixos, atividades e tarefas; tira o lembrete do tipo removido (o do destino fica); apaga o tipo.
 */
export function removeType(db: DataDb, id: Id, destinationId: Id | undefined, now: Timestamp): Promise<Result<TypesState, DataError>> {
  return runTransaction(db, STORES, 'readwrite', async (tx) => {
    const state = await readState(tx);
    if (!state.ok) return state;
    const { types, fixed, activities, tasks } = state.value;
    const inUse = fixed.some((f) => f.typeId === id) || activities.some((a) => a.typeId === id) || tasks.some((t) => t.typeId === id);
    const plan = checkTypeRemoval(types, id, destinationId, inUse);
    if (!plan.ok) return plan;
    const other = await unhandledReference(tx, id);
    if (!other.ok) return other;
    if (other.value !== null) return err({ code: 'TYPE_REFERENCED', store: other.value, key: id });
    if (plan.value.destination !== null) {
      const to = plan.value.destination.id;
      for (const item of reassignType(fixed, id, to, now).filter((f, i) => f !== fixed[i])) {
        const saved = await tx.put(STORE.fixed, item);
        if (!saved.ok) return saved;
      }
      for (const item of reassignType(activities, id, to, now).filter((a, i) => a !== activities[i])) {
        const saved = await tx.put(STORE.activities, item);
        if (!saved.ok) return saved;
      }
      for (const item of reassignType(tasks, id, to, now).filter((t, i) => t !== tasks[i])) {
        const saved = await tx.put(STORE.tasks, item);
        if (!saved.ok) return saved;
      }
    }
    if (state.value.reminders.some((r) => r.typeId === id)) {
      const settings = await tx.settings();
      if (!settings.ok) return settings;
      const saved = await tx.putSettings({ ...settings.value, reminders: settings.value.reminders.filter((r) => r.typeId !== id) });
      if (!saved.ok) return saved;
    }
    const deleted = await tx.delete(STORE.types, id);
    if (!deleted.ok) return deleted;
    return readState(tx);
  });
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Desfazer: leva os tipos, o `typeId` de fixos e atividades e os lembretes de volta ao `snapshot` (estado anterior ao passo),
 * registro a registro, com os mesmos carimbos. Não apaga fixo nem atividade e não devolve ID (contador só cresce, I-09).
 * Ordem: tipos do snapshot, fixos, atividades e tarefas, lembretes e, por fim, os tipos que não existiam no snapshot.
 */
export function restoreTypesState(db: DataDb, snapshot: TypesState): Promise<Result<TypesState, DataError>> {
  return runTransaction(db, STORES, 'readwrite', async (tx) => {
    const current = await readState(tx);
    if (!current.ok) return current;
    const now = current.value;
    for (const type of snapshot.types) {
      if (same(type, now.types.find((t) => t.id === type.id))) continue;
      const saved = await tx.put(STORE.types, type);
      if (!saved.ok) return saved;
    }
    for (const item of snapshot.fixed) {
      const live = now.fixed.find((f) => f.id === item.id);
      if (live === undefined || same(item, live)) continue;
      const saved = await tx.put(STORE.fixed, item);
      if (!saved.ok) return saved;
    }
    for (const item of snapshot.activities) {
      const live = now.activities.find((a) => a.id === item.id);
      if (live === undefined || same(item, live)) continue;
      const saved = await tx.put(STORE.activities, item);
      if (!saved.ok) return saved;
    }
    for (const item of snapshot.tasks) {
      const live = now.tasks.find((t) => t.id === item.id);
      if (live === undefined || same(item, live)) continue;
      const saved = await tx.put(STORE.tasks, item);
      if (!saved.ok) return saved;
    }
    if (!same(snapshot.reminders, now.reminders)) {
      const settings = await tx.settings();
      if (!settings.ok) return settings;
      const saved = await tx.putSettings({ ...settings.value, reminders: snapshot.reminders });
      if (!saved.ok) return saved;
    }
    const keep = new Set(snapshot.types.map((t) => t.id));
    for (const type of now.types) {
      if (keep.has(type.id)) continue;
      const deleted = await tx.delete(STORE.types, type.id);
      if (!deleted.ok) return deleted;
    }
    return readState(tx);
  });
}
