// Repositório dos tipos de rotina (T-019; DATA_MODEL `types`, I-02, I-06, I-12, "Remover tipo"; RN-40..42, D-49).
// Cada operação é UMA transação (I-01): lê o estado atual, aplica a regra pura de `domain/rules/routine-types.ts` e grava;
// qualquer erro faz `abort` e nada muda. O relógio não é lido aqui: o carimbo `now` vem do caso de uso.
// A remoção reatribui também o `typeId` das cópias de fixo das semanas, inclusive passadas (T-029, D-49), sem mudar dias,
// horários, sessões, contagens nem carimbos da semana. Os itens da subrotina vão para o fim da lista do destino; se ele
// passaria de 30, a remoção é recusada (`LIMIT_REACHED`) e nada é descartado (T-050, RN-77, D-49).
import { buildInitialTypes, checkTypeRemoval, createRoutineType, INITIAL_TYPE_COUNT, reassignType, updateRoutineType } from '../../domain/rules/routine-types';
import type { NewTypeInput, TypePatch } from '../../domain/rules/routine-types';
import type { DataError } from '../../domain/model/data-error';
import type { Activity, ChecklistItem, FixedItem, Id, ReminderSetting, RoutineType, Task, Timestamp, Week } from '../../domain/model/types';
import { checkItemRoom, moveItemsToType, placeItems } from '../../domain/rules/subroutine';
import { LIMITS } from '../../domain/limits';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { runTransaction } from '../db';
import type { DataDb, Tx } from '../db';
import { STORE } from '../storage-keys';

/** Fatia dos dados que os casos de uso de tipos enxergam: tipos, fixos, atividades, tarefas, itens da subrotina e lembretes por tipo (`kv/settings`). */
export interface TypesState {
  readonly types: readonly RoutineType[];
  readonly fixed: readonly FixedItem[];
  readonly activities: readonly Activity[];
  readonly tasks: readonly Task[];
  readonly subroutine: readonly ChecklistItem[];
  readonly reminders: readonly ReminderSetting[];
}

/** Cópia de fixo de uma semana que mudou de tipo, com o `typeId` que ela tinha (para o inverso, RF-17). */
export interface WeekTypeRef {
  readonly weekStart: string;
  readonly fixedId: Id;
  readonly typeId: Id;
}

/** Item de subrotina que um passo mudou de tipo, lido dentro da própria transação (antes e depois). */
export interface ItemMove {
  readonly before: ChecklistItem;
  readonly after: ChecklistItem;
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
  const subroutine = await tx.getAll(STORE.subroutineItems);
  if (!subroutine.ok) return subroutine;
  const settings = await tx.settings();
  if (!settings.ok) return settings;
  return ok({
    types: types.value,
    fixed: byId(fixed.value),
    activities: byId(activities.value),
    tasks: byId(tasks.value),
    subroutine: byId(subroutine.value),
    reminders: settings.value.reminders,
  });
}

/** RN-42 e D-49: algum fixo, atividade, tarefa, item de subrotina ou cópia de fixo de semana aponta para o tipo? (regra única de "em uso") */
function isTypeInUse(state: TypesState, weeks: readonly Week[], id: Id): boolean {
  return (
    state.fixed.some((f) => f.typeId === id) ||
    state.activities.some((a) => a.typeId === id) ||
    state.tasks.some((t) => t.typeId === id) ||
    state.subroutine.some((i) => i.typeId === id) ||
    weeks.some((w) => w.fixedCopy.some((c) => c.typeId === id))
  );
}

/** Estado dos tipos e quais deles estão em uso, ou seja, só podem ser removidos com destino (leitura). */
export function loadTypesUsage(db: DataDb): Promise<Result<{ readonly state: TypesState; readonly used: ReadonlySet<Id> }, DataError>> {
  return runTransaction(db, STORES, 'readonly', async (tx) => {
    const state = await readState(tx);
    if (!state.ok) return state;
    const weeks = await tx.getAll(STORE.weeks);
    if (!weeks.ok) return weeks;
    const used = new Set(state.value.types.map((t) => t.id).filter((id) => isTypeInUse(state.value, weeks.value, id)));
    return ok({ state: state.value, used });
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

/**
 * Remove um tipo (RN-42, DATA_MODEL "Remover tipo"), tudo numa transação: "Outros" é protegido; em uso exige destino;
 * reatribui fixos, atividades, tarefas, itens da subrotina (limite de 30 no destino) e cópias das semanas; tira o lembrete do tipo removido (o do destino fica); apaga o tipo.
 * `replaced`, se informado, recebe as cópias alteradas com o `typeId` anterior; `moved`, os itens de subrotina movidos
 * (os dois só valem se o resultado for `ok`).
 */
export function removeType(
  db: DataDb,
  id: Id,
  destinationId: Id | undefined,
  now: Timestamp,
  replaced?: WeekTypeRef[],
  moved?: ItemMove[],
): Promise<Result<TypesState, DataError>> {
  return runTransaction(db, STORES, 'readwrite', async (tx) => {
    const state = await readState(tx);
    if (!state.ok) return state;
    const { types, fixed, activities, tasks, subroutine } = state.value;
    const weeks = await tx.getAll(STORE.weeks);
    if (!weeks.ok) return weeks;
    const inUse = isTypeInUse(state.value, weeks.value, id);
    const plan = checkTypeRemoval(types, id, destinationId, inUse);
    if (!plan.ok) return plan;
    if (plan.value.destination !== null) {
      const to = plan.value.destination.id;
      // RN-77: confere antes de qualquer gravação.
      const room = checkItemRoom(subroutine, to, subroutine.filter((i) => i.typeId === id).length);
      if (!room.ok) return err({ ...room.error, store: STORE.subroutineItems });
      for (const item of moveItemsToType(subroutine, id, to, now)) {
        const saved = await tx.put(STORE.subroutineItems, item);
        if (!saved.ok) return saved;
        const before = subroutine.find((i) => i.id === item.id)!;
        if (before.typeId === id) moved?.push({ before, after: saved.value });
      }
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
      // D-49: só o rótulo de tipo da cópia muda; `updatedAt` e o resto da semana ficam como estão.
      for (const week of weeks.value) {
        const hits = week.fixedCopy.filter((c) => c.typeId === id);
        if (hits.length === 0) continue;
        replaced?.push(...hits.map((c) => ({ weekStart: week.weekStart, fixedId: c.id, typeId: id })));
        const saved = await tx.put(STORE.weeks, { ...week, fixedCopy: week.fixedCopy.map((c) => (c.typeId === id ? { ...c, typeId: to } : c)) });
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
 * Desfazer: leva os tipos, o `typeId` de fixos e atividades e os lembretes dos tipos removidos de volta ao `snapshot` (estado anterior ao passo),
 * registro a registro, com os mesmos carimbos. Os itens de subrotina NÃO saem do `snapshot` (a store deles é outra e ele pode
 * estar velho): só os de `itemMoves` voltam ao tipo anterior, com as listas em 1..n. Recusa se passaria de 30
 * (`LIMIT_REACHED`) ou se apagaria um tipo que ainda tem item (`TYPE_REFERENCED`, I-02). Não apaga fixo nem atividade e não devolve ID (contador só cresce, I-09).
 * Ordem: tipos do snapshot, fixos, atividades, tarefas, subrotina, cópias das semanas (`weekRefs`), lembretes e, por fim, os tipos que não
 * existiam no snapshot. `replaced` e `moved`, se informados, recebem o que as cópias e os itens tinham antes (inverso do inverso).
 */
export function restoreTypesState(
  db: DataDb,
  snapshot: TypesState,
  weekRefs: readonly WeekTypeRef[] = [],
  replaced?: WeekTypeRef[],
  itemMoves: readonly ItemMove[] = [],
  moved?: ItemMove[],
): Promise<Result<TypesState, DataError>> {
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
    // Subrotina: só tipo, posição e carimbo mudam; texto e "feito" ficam como estão.
    const arrivals = itemMoves.flatMap(({ before, after }) => {
      const live = now.subroutine.find((i) => i.id === before.id);
      if (live === undefined) return [];
      // Carimbo anterior só se o item não mudou depois do passo.
      const updatedAt = live.updatedAt === after.updatedAt ? before.updatedAt : live.updatedAt;
      return [{ id: before.id, typeId: before.typeId, position: before.position, updatedAt }];
    });
    const items = placeItems(now.subroutine, arrivals);
    const keep = new Set(snapshot.types.map((t) => t.id));
    const orphaned = now.types.find((t) => !keep.has(t.id) && items.some((i) => i.typeId === t.id));
    if (orphaned !== undefined) return err({ code: 'TYPE_REFERENCED', store: STORE.types, key: orphaned.id });
    for (const arrival of arrivals) {
      const count = items.filter((i) => i.typeId === arrival.typeId).length;
      const max = LIMITS.checklistItemsPerTypeMax;
      if (count > max) return err({ code: 'LIMIT_REACHED', store: STORE.subroutineItems, key: arrival.typeId, details: { count, max } });
    }
    for (const item of items) {
      const live = now.subroutine.find((i) => i.id === item.id)!;
      if (same(item, live)) continue;
      const saved = await tx.put(STORE.subroutineItems, item);
      if (!saved.ok) return saved;
      if (arrivals.some((x) => x.id === item.id)) moved?.push({ before: live, after: saved.value });
    }
    for (const weekStart of new Set(weekRefs.map((r) => r.weekStart))) {
      const week = await tx.get(STORE.weeks, weekStart);
      if (!week.ok) return week;
      if (week.value === null) continue; // semana removida depois do passo: nada a restaurar
      const wanted = new Map(weekRefs.filter((r) => r.weekStart === weekStart).map((r) => [r.fixedId, r.typeId]));
      const fixedCopy = week.value.fixedCopy.map((c) => {
        const typeId = wanted.get(c.id);
        if (typeId === undefined || typeId === c.typeId) return c;
        replaced?.push({ weekStart, fixedId: c.id, typeId: c.typeId });
        return { ...c, typeId };
      });
      const saved = await tx.put(STORE.weeks, { ...week.value, fixedCopy });
      if (!saved.ok) return saved;
    }
    // Lembretes: os dos tipos que voltam são recuperados e os dos que saem, apagados; o resto fica como a pessoa deixou.
    const existing = new Set(now.types.map((t) => t.id));
    const reminders = [...now.reminders.filter((r) => keep.has(r.typeId)), ...snapshot.reminders.filter((r) => !existing.has(r.typeId))];
    if (!same(reminders, now.reminders)) {
      const settings = await tx.settings();
      if (!settings.ok) return settings;
      const saved = await tx.putSettings({ ...settings.value, reminders });
      if (!saved.ok) return saved;
    }
    for (const type of now.types) {
      if (keep.has(type.id)) continue;
      const deleted = await tx.delete(STORE.types, type.id);
      if (!deleted.ok) return deleted;
    }
    return readState(tx);
  });
}
