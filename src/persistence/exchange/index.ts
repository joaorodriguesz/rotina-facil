// Ler e substituir o estado completo (T-053; ARCHITECTURE seção 2 "persistence/exchange", D-68; SEC-34).
// Cada operação é UMA transação. A cópia de segurança não é feita aqui: quem importa chama `createBackup` antes.
// O formato canônico (T-054) é `canonical.ts`; a validação de arquivo (T-055) é `validate.ts`.
import type { DataError } from '../../domain/model/data-error';
import type { AppState, Timestamp } from '../../domain/model/types';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { runTransaction } from '../db';
import type { DataDb, StoreRecords, Tx } from '../db';
import { STORE } from '../storage-keys';
import type { EntityStoreName } from '../storage-keys';

export { canonicalize } from './canonical';
export { migrateBackup, parseEnvelope, validate, validateBackupText } from './validate';
export type { BackupV1, Validated } from './validate';

/** `types` primeiro: `settings.reminders` referencia tipos. */
const ENTITY_STORES: readonly EntityStoreName[] = [
  STORE.types, STORE.fixed, STORE.activities, STORE.weeks, STORE.tasks, STORE.subroutineItems,
];

async function readState(tx: Tx): Promise<Result<AppState, DataError>> {
  const types = await tx.getAll(STORE.types);
  if (!types.ok) return types;
  const fixed = await tx.getAll(STORE.fixed);
  if (!fixed.ok) return fixed;
  const activities = await tx.getAll(STORE.activities);
  if (!activities.ok) return activities;
  const weeks = await tx.getAll(STORE.weeks);
  if (!weeks.ok) return weeks;
  const tasks = await tx.getAll(STORE.tasks);
  if (!tasks.ok) return tasks;
  const subroutineItems = await tx.getAll(STORE.subroutineItems);
  if (!subroutineItems.ok) return subroutineItems;
  const settings = await tx.settings();
  if (!settings.ok) return settings;
  const usage = await tx.usage();
  if (!usage.ok) return usage;
  const counters = await tx.counters();
  if (!counters.ok) return counters;
  return ok({
    types: types.value,
    fixed: fixed.value,
    activities: activities.value,
    weeks: weeks.value,
    tasks: tasks.value,
    subroutineItems: subroutineItems.value,
    settings: settings.value,
    usage: usage.value,
    counters: counters.value,
  });
}

/** Estado inteiro numa transação de leitura. Listas na ordem da chave; um registro inconsistente falha a leitura toda. */
export function readAll(db: DataDb): Promise<Result<AppState, DataError>> {
  return runTransaction(db, ENTITY_STORES, 'readonly', readState);
}

async function putEach<S extends EntityStoreName>(tx: Tx, store: S, records: readonly StoreRecords[S][]): Promise<Result<void, DataError>> {
  for (const record of records) {
    const put = await tx.put(store, record);
    if (!put.ok) return put;
  }
  return ok(undefined);
}

async function writeState(tx: Tx, state: AppState, backupId: string | null, importedAt?: Timestamp): Promise<Result<void, DataError>> {
  for (const store of ENTITY_STORES) {
    const cleared = await tx.clear(store);
    if (!cleared.ok) return cleared;
  }
  const counters = await tx.putCounters(state.counters);
  if (!counters.ok) return counters;

  const lists = [
    [STORE.types, state.types],
    [STORE.fixed, state.fixed],
    [STORE.activities, state.activities],
    [STORE.weeks, state.weeks],
    [STORE.tasks, state.tasks],
    [STORE.subroutineItems, state.subroutineItems],
  ] as const;
  for (const [store, records] of lists) {
    const put = await putEach(tx, store, records);
    if (!put.ok) return put;
  }
  const settings = await tx.putSettings(state.settings);
  if (!settings.ok) return settings;
  const usage = await tx.putUsage(state.usage);
  if (!usage.ok) return usage;

  // as marcas de lembrete falam do conjunto antigo (T-078)
  const marks = await tx.deleteReminderMarks();
  if (!marks.ok) return marks;

  // RN-53: o aviso de limpeza fala das tarefas antigas; mantido, apagaria as importadas sem avisar.
  const device = await tx.device();
  // D-45: importar conta como exportação recente.
  // Registro do aparelho ilegível fica como está: não impede a importação.
  if (device.ok && (device.value.cleanup !== undefined || importedAt !== undefined)) {
    const { cleanup: _old, ...rest } = device.value;
    const kept = await tx.putDevice(importedAt === undefined ? rest : { ...rest, lastExportAt: importedAt });
    if (!kept.ok) return kept;
  }

  // SEC-34: a prova de "substituição confirmada" só existe se esta transação confirmar.
  if (backupId !== null) {
    const marked = await tx.putReplacedBackup(backupId);
    if (!marked.ok) return marked;
  }

  // Relê antes de confirmar: o que foi gravado tem de ser legível e nenhuma chave repetida pode ter sobrescrito outra.
  const written = await readState(tx);
  if (!written.ok) return err({ ...written.error, code: written.error.code === 'INCONSISTENT_RECORD' ? 'INVALID_RECORD' : written.error.code });
  for (const [store, records] of lists) {
    const count = await tx.count(store);
    if (!count.ok) return count;
    if (count.value !== records.length) return err({ code: 'INVALID_RECORD', store, issues: [{ code: 'DUPLICATE_ID', path: 'id' }] });
  }
  return ok(undefined);
}

/**
 * Substitui o estado inteiro, tudo ou nada: qualquer falha aborta a transação e o banco fica como estava.
 * `kv/device` é preservado (só sai o aviso de limpeza de concluídas; `importedAt` grava `lastExportAt` junto, D-45). Referências entre registros são do validador (T-055).
 * `kv/reminders` é apagado. `backupId` é o `id` de `createBackup`: se o app for encerrado antes de `discardBackup`, a abertura seguinte apaga
 * essa cópia. `null` = sem cópia a consumir.
 */
export function replaceAll(db: DataDb, state: AppState, backupId: string | null, importedAt?: Timestamp): Promise<Result<void, DataError>> {
  return runTransaction(db, ENTITY_STORES, 'readwrite', (tx) => writeState(tx, state, backupId, importedAt));
}
