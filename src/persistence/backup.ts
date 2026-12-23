// Cópia de segurança temporária no banco `rf-rotinafacil-backup` (T-053; ARCHITECTURE seção 8, DATA_MODEL "retenção", SEC-34).
// Um registro só, gravado numa transação (ou existe completo, ou não existe). Copia o conteúdo CRU dos stores, sem
// decodificar: serve à migração (esquema antigo) e à importação. É refeita a cada tentativa.
// `status: 'discard'` marca a cópia que já pode sair; se a remoção falhar, `retryPendingDiscard` tenta na abertura.
// Fazer uma cópia nova volta a `ready`, então uma pendência antiga nunca apaga a cópia nova.
// As operações deste módulo entram numa fila, para a remoção pendente não correr contra uma cópia nova.
import type { DataError } from '../domain/model/data-error';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { mapIdbError } from './db';
import type { DataDb } from './db';
import { BACKUP_DB_VERSION, BACKUP_KEY, BACKUP_STORE, STORAGE_KEYS } from './storage-keys';

export interface BackupEntry {
  readonly key: IDBValidKey;
  readonly value: unknown;
}

export interface BackupRecord {
  readonly fromVersion: number;
  readonly targetVersion: number;
  /** Segundos desde 1970 UTC, do relógio de quem chama. */
  readonly takenAt: number;
  readonly status: 'ready' | 'discard';
  /** Registros crus por store, com a chave. */
  readonly data: Readonly<Record<string, readonly BackupEntry[]>>;
}

export interface BackupOptions {
  readonly factory?: IDBFactory | undefined;
  /** `false` = aba somente leitura: nada é apagado (RN-75). */
  readonly canWrite?: (() => boolean) | undefined;
  /** Espera máxima quando a remoção dá `blocked`. */
  readonly blockedTimeoutMs?: number | undefined;
}

const BLOCKED_TIMEOUT_MS = 5000;

let queue: Promise<unknown> = Promise.resolve();

function serial<T>(run: () => Promise<Result<T, DataError>>): Promise<Result<T, DataError>> {
  const next = queue.then(async () => {
    try {
      return await run();
    } catch (e) {
      return err(mapIdbError(e));
    }
  });
  queue = next;
  return next;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

/** Abre o banco de cópia; com `create: false`, devolve `null` se ele não existe (e não o deixa criado). */
function openBackup(factory: IDBFactory, create: boolean): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    const request = create ? factory.open(STORAGE_KEYS.backupDbName, BACKUP_DB_VERSION) : factory.open(STORAGE_KEYS.backupDbName);
    let absent = false;
    request.onupgradeneeded = (event) => {
      if (!create && event.oldVersion === 0) {
        absent = true;
        request.transaction?.abort();
      } else if (!request.result.objectStoreNames.contains(BACKUP_STORE)) {
        request.result.createObjectStore(BACKUP_STORE);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = (event) => {
      event.preventDefault();
      if (absent) resolve(null);
      else reject(request.error);
    };
  });
}

function readRecord(db: IDBDatabase): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(BACKUP_STORE)) return resolve(undefined);
    const request = db.transaction(BACKUP_STORE, 'readonly').objectStore(BACKUP_STORE).get(BACKUP_KEY);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function writeRecord(db: IDBDatabase, record: BackupRecord): Promise<void> {
  const tx = db.transaction(BACKUP_STORE, 'readwrite');
  const finished = done(tx);
  tx.objectStore(BACKUP_STORE).put(record, BACKUP_KEY);
  await finished;
}

function isRecord(raw: unknown): raw is BackupRecord {
  if (typeof raw !== 'object' || raw === null) return false;
  const r = raw as Partial<Record<keyof BackupRecord, unknown>>;
  return (
    typeof r.fromVersion === 'number' &&
    typeof r.targetVersion === 'number' &&
    typeof r.takenAt === 'number' &&
    (r.status === 'ready' || r.status === 'discard') &&
    typeof r.data === 'object' &&
    r.data !== null &&
    Object.values(r.data).every(Array.isArray)
  );
}

/** Conteúdo cru de todos os stores numa única transação de leitura (a cópia é de um instante só). */
async function dump(db: IDBDatabase): Promise<Record<string, BackupEntry[]>> {
  const names = [...db.objectStoreNames];
  const tx = db.transaction(names, 'readonly');
  const finished = done(tx);
  const requests = names.map((name) => ({ name, keys: tx.objectStore(name).getAllKeys(), values: tx.objectStore(name).getAll() }));
  await finished;
  return Object.fromEntries(
    requests.map(({ name, keys, values }) => [name, keys.result.map((key, i) => ({ key, value: values.result[i] as unknown }))]),
  );
}

/**
 * Cria (ou refaz) a cópia do banco principal e a relê para conferir a contagem por store.
 * Só quando devolve `ok` é seguro substituir ou migrar. Falha não muda o banco principal.
 */
export function createBackup(
  source: Pick<DataDb, 'idb' | 'hooks'>,
  info: { readonly takenAt: number; readonly targetVersion: number },
  options: BackupOptions = {},
): Promise<Result<BackupRecord, DataError>> {
  return serial(async () => {
    if (source.hooks?.canWrite() === false) return err({ code: 'READ_ONLY' });
    const factory = options.factory ?? globalThis.indexedDB;
    if (factory === undefined) return err({ code: 'DB_UNAVAILABLE' });
    const record: BackupRecord = {
      fromVersion: source.idb.version,
      targetVersion: info.targetVersion,
      takenAt: info.takenAt,
      status: 'ready',
      data: await dump(source.idb),
    };
    const db = await openBackup(factory, true);
    if (db === null) return err({ code: 'DB_UNAVAILABLE' });
    try {
      await writeRecord(db, record);
      const saved = await readRecord(db);
      const complete =
        isRecord(saved) && Object.entries(record.data).every(([store, entries]) => saved.data[store]?.length === entries.length);
      return complete ? ok(saved) : err({ code: 'TRANSACTION_FAILED', details: { name: 'BackupMismatch' } });
    } finally {
      db.close();
    }
  });
}

async function load(factory: IDBFactory): Promise<Result<BackupRecord | null, DataError>> {
  const db = await openBackup(factory, false);
  if (db === null) return ok(null);
  try {
    const raw = await readRecord(db);
    if (raw === undefined) return ok(null);
    return isRecord(raw) ? ok(raw) : err({ code: 'INCONSISTENT_RECORD', store: BACKUP_STORE });
  } finally {
    db.close();
  }
}

/** A cópia guardada, ou `null`. Não cria o banco. */
export function readBackup(options: BackupOptions = {}): Promise<Result<BackupRecord | null, DataError>> {
  return serial(async () => {
    const factory = options.factory ?? globalThis.indexedDB;
    return factory === undefined ? err({ code: 'DB_UNAVAILABLE' }) : load(factory);
  });
}

const discardFailed = (reason: string): DataError => ({ code: 'BACKUP_DISCARD_FAILED', details: { reason } });

function remove(factory: IDBFactory, timeoutMs: number): Promise<Result<void, DataError>> {
  return new Promise((resolve) => {
    const request = factory.deleteDatabase(STORAGE_KEYS.backupDbName);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (result: Result<void, DataError>): void => {
      clearTimeout(timer);
      resolve(result);
    };
    // o pedido continua na fila do navegador; aqui só se para de esperar, sem afirmar que apagou
    request.onblocked = () => {
      timer = setTimeout(() => finish(err(discardFailed('blocked'))), timeoutMs);
    };
    request.onsuccess = () => finish(ok(undefined));
    request.onerror = () => finish(err(discardFailed('error')));
  });
}

async function discard(factory: IDBFactory, timeoutMs: number): Promise<Result<void, DataError>> {
  const db = await openBackup(factory, false);
  if (db === null) return ok(undefined);
  try {
    const raw = await readRecord(db);
    if (isRecord(raw)) await writeRecord(db, { ...raw, status: 'discard' });
  } catch {
    // sem a marca (ex.: sem espaço), a remoção é tentada assim mesmo
  } finally {
    db.close();
  }
  const removed = await remove(factory, timeoutMs);
  if (!removed.ok) return removed;
  // verificação: reabrir tem de partir do zero (`oldVersion === 0`)
  const left = await openBackup(factory, false);
  if (left === null) return ok(undefined);
  left.close();
  return err(discardFailed('not_verified'));
}

/**
 * Apaga a cópia (depois de migrar ou importar com sucesso e verificado, ou por "Descartar cópia").
 * `BACKUP_DISCARD_FAILED` não desfaz a operação: a cópia fica pendente de descarte. Sem cópia, devolve `ok`.
 */
export function discardBackup(options: BackupOptions = {}): Promise<Result<void, DataError>> {
  return serial(async () => {
    if (options.canWrite?.() === false) return err({ code: 'READ_ONLY' });
    const factory = options.factory ?? globalThis.indexedDB;
    if (factory === undefined) return err({ code: 'DB_UNAVAILABLE' });
    return discard(factory, options.blockedTimeoutMs ?? BLOCKED_TIMEOUT_MS);
  });
}

/** Na abertura: apaga só a cópia marcada para descarte. Cópia `ready` (operação que falhou) fica. */
export function retryPendingDiscard(options: BackupOptions = {}): Promise<Result<void, DataError>> {
  return serial(async () => {
    const factory = options.factory ?? globalThis.indexedDB;
    if (factory === undefined || options.canWrite?.() === false) return ok(undefined);
    const record = await load(factory);
    if (!record.ok) return record;
    return record.value?.status === 'discard' ? discard(factory, options.blockedTimeoutMs ?? BLOCKED_TIMEOUT_MS) : ok(undefined);
  });
}
