// Banco IndexedDB `rf-rotinafacil` (T-017; ARCHITECTURE seção 8, DATA_MODEL "Convenções" e I-01, I-09, I-11; SEC-07).
// - Stores do DATA_MODEL: 6 de objetos + `kv` (chaves `settings`, `usage`, `meta`, `device`; só `meta` é criado aqui; as outras (T-018, T-044) nascem ao gravar e, ausentes, valem os padrões).
// - Uma transação readwrite por caso de uso (`runTransaction`): erro, exceção ou `Result` de falha = `abort`, nada muda.
// - IDs inteiros crescentes: o contador de cada entidade vive em `kv/meta` e é gravado na MESMA transação da criação.
// - Toda leitura passa por decodificador; registro que não decodifica vira `INCONSISTENT_RECORD` e fica como está (nada
//   é apagado nem "consertado" em silêncio). Toda gravação passa pelo mesmo decodificador.
// - Relógio: a persistência não lê hora; o carimbo vem pronto do caso de uso (`platform/clock.ts`).
// Dentro de `runTransaction`, só aguarde métodos de `Tx`: aguardar outra coisa (timer, fetch) deixa a transação
// confirmar sozinha e quebra a atomicidade. A migração do esquema está em `migration.ts`; a cópia, em `backup.ts`.
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { isStoredDate, MAX_ID } from '../domain/model/stored-ranges';
import type { DataError, FieldIssue } from '../domain/model/data-error';
import type { Activity, ChecklistItem, Counters, FixedItem, Id, RoutineType, Task, Week } from '../domain/model/types';
import { DEFAULT_SETTINGS, DEFAULT_USAGE } from '../domain/model/settings';
import type { DeviceState, Settings, Usage } from '../domain/model/types';
import type { ReminderMark } from '../domain/reminders/due-reminders';
import {
  checkPairs,
  decodeActivity,
  decodeChecklistItem,
  decodeDevice,
  decodeFixedItem,
  decodeMeta,
  decodeReminderMarks,
  decodeRoutineType,
  decodeSettings,
  decodeTask,
  decodeUsage,
  decodeWeek,
} from './decoders';
import type { Decoded } from './decoders';
import { DB_VERSION, KV_KEY, STORAGE_KEYS, STORE } from './storage-keys';
import type { EntityStoreName } from './storage-keys';

export interface StoreRecords {
  types: RoutineType;
  fixed: FixedItem;
  activities: Activity;
  weeks: Week;
  tasks: Task;
  subroutine_items: ChecklistItem;
}

/** Stores cujo registro tem `id` do contador de `kv/meta`. */
const COUNTER_OF = {
  types: 'type',
  fixed: 'fixed',
  activities: 'activity',
  tasks: 'task',
  subroutine_items: 'subroutineItem',
} as const;
export type CountedStore = keyof typeof COUNTER_OF;

const DECODERS: { [S in EntityStoreName]: (raw: unknown) => Decoded<StoreRecords[S]> } = {
  types: decodeRoutineType,
  fixed: decodeFixedItem,
  activities: decodeActivity,
  weeks: decodeWeek,
  tasks: decodeTask,
  subroutine_items: decodeChecklistItem,
};

const MAX_ISSUES = 20;

export const EMPTY_COUNTERS: Counters = { type: 0, fixed: 0, activity: 0, session: 0, task: 0, subroutineItem: 0 };

/** Ganchos de quem abre a conexão (T-044). Sem eles, grava normalmente. */
export interface DbHooks {
  /** `false` = transação `readwrite` é recusada com `READ_ONLY` (RN-75). */
  canWrite(): boolean;
  /** Chamado ao fim de cada transação `readwrite` permitida; `null` = confirmada. */
  afterWrite(db: DataDb, error: DataError | null): void;
}

export interface DataDb {
  readonly idb: IDBDatabase;
  readonly hooks?: DbHooks | undefined;
  close(): void;
}

function errorName(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'name' in error) return String((error as { name: unknown }).name);
  return '';
}

/** Mapeia a falha do navegador para código tipado, sem a mensagem (pode ter dado). */
export function mapIdbError(error: unknown): DataError {
  const name = errorName(error);
  if (name === 'QuotaExceededError') return { code: 'STORAGE_FULL' };
  if (name === 'VersionError') return { code: 'NEWER_SCHEMA' };
  return { code: 'TRANSACTION_FAILED', details: { name: name === '' ? 'Error' : name } };
}

function createSchema(db: IDBDatabase, tx: IDBTransaction): void {
  db.createObjectStore(STORE.types, { keyPath: 'id' });
  const fixed = db.createObjectStore(STORE.fixed, { keyPath: 'id' });
  fixed.createIndex('typeId', 'typeId');
  const activities = db.createObjectStore(STORE.activities, { keyPath: 'id' });
  activities.createIndex('typeId', 'typeId');
  db.createObjectStore(STORE.weeks, { keyPath: 'weekStart' });
  const tasks = db.createObjectStore(STORE.tasks, { keyPath: 'id' });
  tasks.createIndex('date', 'date');
  const items = db.createObjectStore(STORE.subroutineItems, { keyPath: 'id' });
  items.createIndex('typeId', 'typeId');
  db.createObjectStore(STORE.kv);
  tx.objectStore(STORE.kv).put({ counters: { ...EMPTY_COUNTERS } }, KV_KEY.meta);
}

/** Só a migração (`migration.ts`) usa: outra versão e o que fazer dentro da transação de upgrade. */
export interface UpgradePlan {
  readonly version?: number | undefined;
  /** Síncrona (pode encadear pedidos IDB); roda depois de criar o esquema v1, se o banco for novo. Lançar = aborta. */
  readonly upgrade?: ((db: IDBDatabase, tx: IDBTransaction, oldVersion: number) => void) | undefined;
  /** Outra conexão segura o banco: não é falha, o pedido continua esperando. */
  readonly onBlocked?: (() => void) | undefined;
}

/**
 * Abre (e cria, se não existir) o banco principal na versão do esquema. Versão maior no disco = `NEWER_SCHEMA`.
 * Banco existente em versão menor sem `plan.upgrade` não é alterado (a versão nunca sobe sem etapa de migração).
 */
export function openDb(
  factory: IDBFactory | undefined = globalThis.indexedDB,
  hooks?: DbHooks,
  plan: UpgradePlan = {},
): Promise<Result<DataDb, DataError>> {
  return new Promise((resolve) => {
    if (factory === undefined) {
      resolve(err({ code: 'DB_UNAVAILABLE' }));
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(STORAGE_KEYS.dbName, plan.version ?? DB_VERSION);
    } catch (e) {
      resolve(err(errorName(e) === 'VersionError' ? { code: 'NEWER_SCHEMA' } : { code: 'DB_UNAVAILABLE' }));
      return;
    }
    request.onblocked = () => plan.onBlocked?.();
    request.onupgradeneeded = (event) => {
      const tx = request.transaction;
      if (tx === null) return;
      try {
        if (event.oldVersion === 0) createSchema(request.result, tx);
        else if (plan.upgrade === undefined) return tx.abort();
        plan.upgrade?.(request.result, tx, event.oldVersion);
      } catch {
        try {
          tx.abort(); // nada muda: o banco fica na versão anterior
        } catch {
          // a própria etapa já abortou
        }
      }
    };
    request.onsuccess = () => {
      const idb = request.result;
      idb.onversionchange = () => idb.close(); // outra aba atualizando ou apagando: fecha a conexão (ARCHITECTURE seção 8)
      resolve(ok({ idb, hooks, close: () => idb.close() }));
    };
    request.onerror = () => resolve(err(errorName(request.error) === 'VersionError' ? { code: 'NEWER_SCHEMA' } : mapIdbError(request.error)));
  });
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  const promise = new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  promise.catch(() => undefined); // evita rejeição não tratada quando a transação aborta; quem aguarda ainda recebe o erro
  return promise;
}

function keyOf(store: EntityStoreName, record: StoreRecords[EntityStoreName]): number | string {
  return store === STORE.weeks ? (record as Week).weekStart : (record as { id: number }).id;
}

/** G1 (T-017): só chave inteira segura ou data real `AAAA-MM-DD`; qualquer outra coisa é omitida, nunca o valor cru. */
function safeKey(key: unknown): number | string | undefined {
  if (typeof key === 'number') return Number.isSafeInteger(key) ? key : undefined;
  if (typeof key === 'string' && key.length === 10 && isStoredDate(key)) return key;
  return undefined;
}

function inconsistent(store: string, key: unknown, issues: readonly FieldIssue[], count = 1): DataError {
  const error: DataError = { code: 'INCONSISTENT_RECORD', store, issues: issues.slice(0, MAX_ISSUES), details: { count } };
  const safe = safeKey(key);
  return safe === undefined ? error : { ...error, key: safe };
}

/** I-09: todo ID gravado <= contador da sua entidade. */
function counterIssues(store: EntityStoreName, record: StoreRecords[EntityStoreName], counters: Counters): FieldIssue[] {
  const out: FieldIssue[] = [];
  if (store === STORE.weeks) {
    const week = record as Week;
    week.sessions.forEach((s, i) => {
      if (s.id > counters.session) out.push({ code: 'COUNTER_BEHIND', path: `sessions[${i}].id` });
    });
    week.fixedCopy.forEach((c, i) => {
      if (c.id > counters.fixed) out.push({ code: 'COUNTER_BEHIND', path: `fixedCopy[${i}].id` });
    });
  } else if (store in COUNTER_OF) {
    const id = (record as { id: number }).id;
    if (id > counters[COUNTER_OF[store as CountedStore]]) out.push({ code: 'COUNTER_BEHIND', path: 'id' });
  }
  return out;
}

export interface Tx {
  /** Registro decodificado ou `null` se não existir. Registro corrompido = `INCONSISTENT_RECORD` (nada é apagado). */
  get<S extends EntityStoreName>(store: S, key: number | string): Promise<Result<StoreRecords[S] | null, DataError>>;
  /** Todos os registros, decodificados. Se algum não decodifica, devolve `INCONSISTENT_RECORD` (o primeiro, com `details.count`). */
  getAll<S extends EntityStoreName>(store: S): Promise<Result<readonly StoreRecords[S][], DataError>>;
  count(store: EntityStoreName): Promise<Result<number, DataError>>;
  /** Grava (cria ou substitui) depois de decodificar o registro (mesmo código da leitura) e de checar I-09. */
  put<S extends EntityStoreName>(store: S, record: StoreRecords[S]): Promise<Result<StoreRecords[S], DataError>>;
  delete(store: EntityStoreName, key: number | string): Promise<Result<void, DataError>>;
  /** Esvazia o store (substituição do estado, T-053). */
  clear(store: EntityStoreName): Promise<Result<void, DataError>>;
  /** Grava `kv/meta` inteiro: só a substituição do estado usa (os contadores vêm do estado importado). */
  putCounters(counters: Counters): Promise<Result<Counters, DataError>>;
  /** Próximo ID da entidade; o contador é gravado nesta transação e nunca é reutilizado. */
  nextId(counter: keyof Counters): Promise<Result<Id, DataError>>;
  /** `nextId` + `build(id)` + `put`: cria um registro com ID novo. */
  create<S extends CountedStore>(store: S, build: (id: Id) => StoreRecords[S]): Promise<Result<StoreRecords[S], DataError>>;
  counters(): Promise<Result<Counters, DataError>>;
  /** Leva o contador a pelo menos `upTo` (IDs de sessão escolhidos pelo caso de uso antes de gravar a semana); nunca diminui. */
  advanceCounter(counter: keyof Counters, upTo: Id): Promise<Result<void, DataError>>;
  /** `kv/settings` decodificado (T-018). Ausente = padrões (DEFAULT_SETTINGS); presente e inválido = `INCONSISTENT_RECORD`. */
  settings(): Promise<Result<Settings, DataError>>;
  /** Grava `kv/settings` depois de decodificar; `reminders[].typeId` precisa existir em `types` (I-02; inclua `types` nos stores da transação). */
  putSettings(settings: Settings): Promise<Result<Settings, DataError>>;
  /** `kv/device` decodificado (T-044): estado deste aparelho. Ausente = vazio. */
  device(): Promise<Result<DeviceState, DataError>>;
  putDevice(device: DeviceState): Promise<Result<DeviceState, DataError>>;
  /** `kv/reminders` (T-078): marcas dos lembretes. Ausente = vazio. */
  reminderMarks(): Promise<Result<readonly ReminderMark[], DataError>>;
  putReminderMarks(marks: readonly ReminderMark[]): Promise<Result<readonly ReminderMark[], DataError>>;
  deleteReminderMarks(): Promise<Result<void, DataError>>;
  /** `kv/replaced`: ID da cópia consumida pela última substituição confirmada; ausente ou não texto = `null`. */
  replacedBackup(): Promise<Result<string | null, DataError>>;
  /** Só tem valor se gravado na MESMA transação que substitui o estado (ou migra o esquema, T-059). */
  putReplacedBackup(id: string): Promise<Result<void, DataError>>;
  /** `kv/usage` decodificado (T-018). Ausente = zeros; presente e inválido = `INCONSISTENT_RECORD`. */
  usage(): Promise<Result<Usage, DataError>>;
  /** Grava `kv/usage` depois de decodificar (I-13). */
  putUsage(usage: Usage): Promise<Result<Usage, DataError>>;
}

function makeTx(tx: IDBTransaction): Tx {
  const guard = async <T>(run: () => Promise<Result<T, DataError>>): Promise<Result<T, DataError>> => {
    try {
      return await run();
    } catch (e) {
      return err(mapIdbError(e));
    }
  };

  const readCounters = async (): Promise<Result<Counters, DataError>> => {
    const raw: unknown = await wrap(tx.objectStore(STORE.kv).get(KV_KEY.meta));
    const meta = decodeMeta(raw);
    return meta.ok ? ok(meta.value.counters) : err(inconsistent(STORE.kv, KV_KEY.meta, meta.error));
  };

  const readKv = async <T>(key: 'settings' | 'usage' | 'device' | 'reminders', decode: (raw: unknown) => Decoded<T>, fallback: T): Promise<Result<T, DataError>> => {
    const raw: unknown = await wrap(tx.objectStore(STORE.kv).get(KV_KEY[key]));
    if (raw === undefined) return ok(fallback);
    const decoded = decode(raw);
    return decoded.ok ? ok(decoded.value) : err(inconsistent(STORE.kv, KV_KEY[key], decoded.error));
  };

  const writeKv = async <T>(key: 'settings' | 'usage' | 'device' | 'reminders', decoded: Decoded<T>, extra: readonly FieldIssue[] = []): Promise<Result<T, DataError>> => {
    if (!decoded.ok) return err({ code: 'INVALID_RECORD', store: STORE.kv, key: KV_KEY[key], issues: decoded.error.slice(0, MAX_ISSUES) });
    if (extra.length > 0) return err({ code: 'INVALID_RECORD', store: STORE.kv, key: KV_KEY[key], issues: extra.slice(0, MAX_ISSUES) });
    await wrap(tx.objectStore(STORE.kv).put(decoded.value, KV_KEY[key]));
    return ok(decoded.value);
  };

  const api: Tx = {
    counters: () => guard(readCounters),

    settings: () => guard(() => readKv('settings', decodeSettings, DEFAULT_SETTINGS)),

    putSettings: (settings) =>
      guard(async () => {
        const decoded = decodeSettings(settings);
        const dangling: FieldIssue[] = [];
        if (decoded.ok) {
          for (const [i, r] of decoded.value.reminders.entries()) {
            const found: unknown = await wrap(tx.objectStore(STORE.types).getKey(r.typeId));
            if (found === undefined) dangling.push({ code: 'DANGLING_REF', path: `reminders[${i}].typeId` });
          }
        }
        return writeKv('settings', decoded, dangling);
      }),

    device: () => guard(() => readKv('device', decodeDevice, {})),

    putDevice: (device) => guard(() => writeKv('device', decodeDevice(device))),

    reminderMarks: () => guard(() => readKv('reminders', decodeReminderMarks, [])),

    putReminderMarks: (marks) => guard(() => writeKv('reminders', decodeReminderMarks(marks))),

    deleteReminderMarks: () =>
      guard(async () => {
        await wrap(tx.objectStore(STORE.kv).delete(KV_KEY.reminders));
        return ok(undefined);
      }),

    replacedBackup: () =>
      guard(async () => {
        const raw: unknown = await wrap(tx.objectStore(STORE.kv).get(KV_KEY.replaced));
        return ok(typeof raw === 'string' ? raw : null);
      }),

    putReplacedBackup: (id) =>
      guard(async () => {
        await wrap(tx.objectStore(STORE.kv).put(id, KV_KEY.replaced));
        return ok(undefined);
      }),

    usage: () => guard(() => readKv('usage', decodeUsage, DEFAULT_USAGE)),

    putUsage: (usage) => guard(() => writeKv('usage', decodeUsage(usage))),

    get: (store, key) =>
      guard(async () => {
        const raw: unknown = await wrap(tx.objectStore(store).get(key));
        if (raw === undefined) return ok(null);
        const decoded = DECODERS[store](raw);
        if (!decoded.ok) return err(inconsistent(store, key, decoded.error));
        const counters = await readCounters();
        if (!counters.ok) return counters;
        const issues = counterIssues(store, decoded.value, counters.value);
        return issues.length > 0 ? err(inconsistent(store, key, issues)) : ok(decoded.value);
      }),

    getAll: (store) =>
      guard(async () => {
        const raws = (await wrap(tx.objectStore(store).getAll())) as unknown[];
        const counters = await readCounters();
        if (!counters.ok) return counters;
        const records: StoreRecords[typeof store][] = [];
        let first: DataError | undefined;
        let broken = 0;
        const sessionIds = new Set<number>();
        for (const raw of raws) {
          const decoded = DECODERS[store](raw);
          const rawKey = (raw as { id?: number; weekStart?: string } | null)?.id ?? (raw as { weekStart?: string } | null)?.weekStart;
          const issues: FieldIssue[] = decoded.ok ? counterIssues(store, decoded.value, counters.value) : [...decoded.error];
          if (decoded.ok && store === STORE.weeks) {
            (decoded.value as Week).sessions.forEach((s, i) => {
              if (sessionIds.has(s.id)) issues.push({ code: 'DUPLICATE_ID', path: `sessions[${i}].id` }); // sessões: globais entre semanas
              sessionIds.add(s.id);
            });
          }
          if (issues.length > 0) {
            broken += 1;
            first ??= inconsistent(store, rawKey, issues);
          } else if (decoded.ok) {
            records.push(decoded.value);
          }
        }
        if (store === STORE.fixed) {
          const pairs = checkPairs(records as readonly FixedItem[], 'pairId');
          if (pairs.length > 0) {
            broken += pairs.length;
            first ??= inconsistent(store, undefined, pairs, broken);
          }
        }
        if (first !== undefined) return err({ ...first, details: { count: broken } });
        return ok(records);
      }),

    count: (store) => guard(async () => ok(await wrap(tx.objectStore(store).count()))),

    put: (store, record) =>
      guard(async () => {
        const decoded = DECODERS[store](record);
        const key = safeKey(keyOf(store, record));
        const keyPart = key === undefined ? {} : { key };
        if (!decoded.ok) return err({ code: 'INVALID_RECORD', store, ...keyPart, issues: decoded.error.slice(0, MAX_ISSUES) });
        const counters = await readCounters();
        if (!counters.ok) return counters;
        const issues = counterIssues(store, decoded.value, counters.value);
        if (issues.length > 0) return err({ code: 'INVALID_RECORD', store, ...keyPart, issues });
        await wrap(tx.objectStore(store).put(decoded.value));
        return ok(decoded.value);
      }),

    delete: (store, key) =>
      guard(async () => {
        await wrap(tx.objectStore(store).delete(key));
        return ok(undefined);
      }),

    clear: (store) =>
      guard(async () => {
        await wrap(tx.objectStore(store).clear());
        return ok(undefined);
      }),

    putCounters: (counters) =>
      guard(async () => {
        const decoded = decodeMeta({ counters });
        if (!decoded.ok) return err({ code: 'INVALID_RECORD', store: STORE.kv, key: KV_KEY.meta, issues: decoded.error.slice(0, MAX_ISSUES) });
        await wrap(tx.objectStore(STORE.kv).put(decoded.value, KV_KEY.meta));
        return ok(decoded.value.counters);
      }),

    advanceCounter: (counter, upTo) =>
      guard(async () => {
        const counters = await readCounters();
        if (!counters.ok) return counters;
        if (upTo <= counters.value[counter]) return ok(undefined);
        if (upTo > MAX_ID) return err({ code: 'LIMIT_REACHED', store: STORE.kv, details: { counter, max: MAX_ID } });
        await wrap(tx.objectStore(STORE.kv).put({ counters: { ...counters.value, [counter]: upTo } }, KV_KEY.meta));
        return ok(undefined);
      }),

    nextId: (counter) =>
      guard(async () => {
        const counters = await readCounters();
        if (!counters.ok) return counters;
        const next = counters.value[counter] + 1;
        if (next > MAX_ID) return err({ code: 'LIMIT_REACHED', store: STORE.kv, details: { counter, max: MAX_ID } });
        await wrap(tx.objectStore(STORE.kv).put({ counters: { ...counters.value, [counter]: next } }, KV_KEY.meta));
        return ok(next);
      }),

    create: (store, build) =>
      guard(async () => {
        const id = await api.nextId(COUNTER_OF[store]);
        if (!id.ok) return id;
        return api.put(store, build(id.value));
      }),
  };
  return api;
}

/**
 * Uma transação por caso de uso (I-01, RN-75). `fn` devolve `ok` = confirma; devolve `err` ou lança = `abort` e nada muda.
 * O store `kv` entra sempre (contadores). `mode` 'readonly' não grava.
 * `automatic` = gravação do próprio app, sem ação da pessoa: não chama `afterWrite` (logo, não pede `persist()`, SEC-32).
 */
export async function runTransaction<T>(
  db: DataDb,
  stores: readonly EntityStoreName[],
  mode: IDBTransactionMode,
  fn: (tx: Tx) => Promise<Result<T, DataError>>,
  { automatic = false }: { readonly automatic?: boolean } = {},
): Promise<Result<T, DataError>> {
  const { hooks } = db;
  if (mode !== 'readwrite' || hooks === undefined) return transact(db, stores, mode, fn);
  if (!hooks.canWrite()) return err({ code: 'READ_ONLY' });
  const outcome = await transact(db, stores, mode, fn);
  if (!automatic) hooks.afterWrite(db, outcome.ok ? null : outcome.error);
  return outcome;
}

async function transact<T>(
  db: DataDb,
  stores: readonly EntityStoreName[],
  mode: IDBTransactionMode,
  fn: (tx: Tx) => Promise<Result<T, DataError>>,
): Promise<Result<T, DataError>> {
  let tx: IDBTransaction;
  try {
    tx = db.idb.transaction([...new Set<string>([...stores, STORE.kv])], mode);
  } catch (e) {
    return err(errorName(e) === 'InvalidStateError' ? { code: 'DB_UNAVAILABLE' } : mapIdbError(e));
  }
  const finished = new Promise<'complete' | 'abort'>((resolve) => {
    tx.oncomplete = () => resolve('complete');
    tx.onabort = () => resolve('abort');
  });
  let outcome: Result<T, DataError>;
  try {
    outcome = await fn(makeTx(tx));
  } catch (e) {
    outcome = err(mapIdbError(e));
  }
  if (!outcome.ok) {
    try {
      tx.abort();
    } catch {
      // já encerrada
    }
    await finished;
    return outcome;
  }
  if ((await finished) === 'abort') return err(mapIdbError(tx.error));
  return outcome;
}

