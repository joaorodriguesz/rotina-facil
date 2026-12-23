// Migração do esquema do banco (T-059; ARCHITECTURE seção 8 "Migração", ADR-0004, RN-74, D-50, SEC-34).
// Ordem: abrir SEM versão -> cópia de segurança -> fechar -> reabrir com a versão nova (etapas n->n+1 numa transação
// de upgrade, atômica) -> verificar -> apagar a cópia. Falha em qualquer ponto não apaga nada.
// A transação de upgrade grava o `id` da cópia em `kv/replaced`: se o app morrer depois de confirmar, a abertura
// seguinte verifica de novo e só então apaga a cópia.
// Produção: versão 1, sem etapas. Publicar uma etapa = subir `DB_VERSION` junto com a entrada em `MIGRATIONS`.
import type { DataError } from '../domain/model/data-error';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { createBackup, discardBackup, readBackup, retryPendingDiscard } from './backup';
import { mapIdbError, openDb, runTransaction } from './db';
import type { DataDb, DbHooks } from './db';
import { readAll } from './exchange';
import { DB_VERSION, KV_KEY, STORAGE_KEYS, STORE } from './storage-keys';

/** Etapa `n -> n+1`, dentro da transação de upgrade: só pedidos IDB (nada de `await` de outra coisa). Lançar = aborta. */
export type MigrationStep = (db: IDBDatabase, tx: IDBTransaction) => void;

/** Chave = versão de origem `n`. */
export const MIGRATIONS: ReadonlyMap<number, MigrationStep> = new Map();

export interface MigrationOptions {
  /** `false` = aba somente leitura: não migra nem apaga (RN-75). */
  readonly canWrite: () => boolean;
  /** Segundos desde 1970 UTC, para a cópia. */
  readonly takenAt: number;
  readonly factory?: IDBFactory | undefined;
  readonly hooks?: DbHooks | undefined;
  /** O banco existe em versão menor: daqui em diante uma falha é falha de migração. */
  readonly onMigrating?: (() => void) | undefined;
  /** Outra janela segura o banco: é espera, não falha. */
  readonly onBlocked?: (() => void) | undefined;
  readonly blockedTimeoutMs?: number | undefined;
  /** `target`, `migrations` e `verify` só são passados por testes (esquema fictício). */
  readonly target?: number | undefined;
  readonly migrations?: ReadonlyMap<number, MigrationStep> | undefined;
  readonly verify?: ((db: DataDb) => Promise<Result<unknown, DataError>>) | undefined;
}

export interface OpenedDb {
  readonly db: DataDb;
  /** Só quando esta abertura migrou. */
  readonly migratedFrom?: number;
  /** Só quando migrou: `false` = a cópia ficou pendente de descarte. */
  readonly backupDiscarded?: boolean;
}

const failed = (reason: string): DataError => ({ code: 'MIGRATION_FAILED', details: { reason } });

/** Abre sem número de versão. `null` = o banco não existe (e continua sem existir). */
export function openCurrent(factory: IDBFactory): Promise<Result<IDBDatabase | null, DataError>> {
  return new Promise((resolve) => {
    let absent = false;
    const unavailable = err<DataError>({ code: 'DB_UNAVAILABLE' });
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(STORAGE_KEYS.dbName);
    } catch {
      resolve(unavailable);
      return;
    }
    request.onupgradeneeded = () => {
      absent = true;
      request.transaction?.abort();
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(ok(db));
    };
    request.onerror = (event) => {
      event.preventDefault();
      resolve(absent ? ok(null) : err(mapIdbError(request.error)));
    };
  });
}

/**
 * Há cópia de uma migração confirmada e ainda não verificada (o app morreu, ou a verificação falhou)?
 * `unknown` = não deu para ler a cópia ou a marca: quem chama não pode apagar nem sobrescrever a cópia.
 */
async function copyState(db: DataDb, options: MigrationOptions): Promise<'unverified' | 'none' | 'unknown'> {
  const copy = await readBackup(options);
  if (!copy.ok) return 'unknown';
  if (copy.value === null) return 'none';
  const { id, status, fromVersion, targetVersion } = copy.value;
  if (status !== 'ready' || fromVersion >= targetVersion) return 'none';
  const replaced = await runTransaction(db, [], 'readonly', (tx) => tx.replacedBackup());
  if (!replaced.ok) return 'unknown';
  return replaced.value === id ? 'unverified' : 'none';
}

async function verified(db: DataDb, options: MigrationOptions): Promise<boolean> {
  try {
    return (await (options.verify ?? readAll)(db)).ok;
  } catch {
    return false;
  }
}

async function migrate(
  current: IDBDatabase,
  factory: IDBFactory,
  target: number,
  options: MigrationOptions,
): Promise<Result<OpenedDb, DataError>> {
  const from = current.version;
  const steps: MigrationStep[] = [];
  let copy: Awaited<ReturnType<typeof createBackup>>;
  try {
    options.onMigrating?.();
    if (!options.canWrite()) return err({ code: 'READ_ONLY' });
    for (let version = from; version < target; version += 1) {
      const step = (options.migrations ?? MIGRATIONS).get(version);
      if (step === undefined) return err(failed('missing_step'));
      steps.push(step);
    }
    // copiar por cima da cópia de uma migração não verificada apagaria o único original
    const previous = await copyState({ idb: current, close: () => current.close() }, options);
    if (previous !== 'none') return err(failed(previous === 'unverified' ? 'unverified_copy' : 'copy_unreadable'));
    copy = await createBackup({ idb: current }, { takenAt: options.takenAt, targetVersion: target }, options);
  } finally {
    current.close();
  }
  if (!copy.ok) return copy;
  const { id } = copy.value;

  const opened = await openDb(factory, options.hooks, {
    version: target,
    onBlocked: options.onBlocked,
    upgrade: (db, tx, oldVersion) => {
      // o banco mudou desde a cópia (inclusive sumiu): a cópia pode ser o único registro dos dados
      if (oldVersion !== from) return tx.abort();
      for (const step of steps) step(db, tx);
      tx.objectStore(STORE.kv).put(id, KV_KEY.replaced);
    },
  });
  if (!opened.ok) return opened.error.code === 'NEWER_SCHEMA' ? opened : err(failed('upgrade'));

  const db = opened.value;
  if (!(await verified(db, options))) {
    db.close();
    return err(failed('not_verified'));
  }
  const discarded = await discardBackup(options);
  return ok({ db, migratedFrom: from, backupDiscarded: discarded.ok });
}

/** Abre o banco principal na versão do código, migrando se preciso. Banco mais novo = `NEWER_SCHEMA` (D-63). */
export async function openMigrated(options: MigrationOptions): Promise<Result<OpenedDb, DataError>> {
  const factory = options.factory ?? globalThis.indexedDB;
  const target = options.target ?? DB_VERSION;
  if (factory === undefined) return err({ code: 'DB_UNAVAILABLE' });
  const current = await openCurrent(factory);
  if (!current.ok) return current;

  if (current.value !== null) {
    if (current.value.version < target) return migrate(current.value, factory, target, options);
    const newer = current.value.version > target;
    current.value.close();
    if (newer) return err({ code: 'NEWER_SCHEMA' });
  }

  const opened = await openDb(factory, options.hooks, {
    version: target,
    onBlocked: options.onBlocked,
    // banco novo: nasce na v1 e passa pelas mesmas etapas
    upgrade: (db, tx, oldVersion) => {
      if (oldVersion !== 0) return tx.abort(); // banco em versão antiga só sobe por `migrate`, com cópia
      for (let version = 1; version < target; version += 1) {
        const step = (options.migrations ?? MIGRATIONS).get(version);
        if (step === undefined) return tx.abort();
        step(db, tx);
      }
    },
  });
  if (!opened.ok) return opened;
  const db = opened.value;

  // Não existe migração que termine na v1: nela não há cópia de migração a verificar.
  const state = target > 1 && options.canWrite() ? await copyState(db, options) : 'none';
  if (state === 'unverified') {
    if (!(await verified(db, options))) {
      db.close();
      return err(failed('not_verified'));
    }
    await discardBackup(options); // falha deixa a cópia pendente de descarte
  } else if (state === 'none') {
    // `unknown`: nesta abertura a cópia não é tocada
    void retryPendingDiscard(db, options); // SEC-34: cópia que não saiu da outra vez
  }
  return ok({ db });
}
