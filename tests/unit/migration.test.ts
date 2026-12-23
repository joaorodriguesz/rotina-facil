// T-059: motor de migração com cópia temporária (RN-74, D-50, SEC-34, D-63). Migração v1 -> v2 sintética, em
// fake-indexeddb; `blocked` de verdade, morte no meio e várias abas são da T-060 (Chromium).
import { readFileSync } from 'node:fs';
import { IDBDatabase as FakeDatabase, IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startupFailure } from '../../src/app/startup';
import { err, ok } from '../../src/domain/result';
import { createBackup, readBackup } from '../../src/persistence/backup';
import { openDb } from '../../src/persistence/db';
import { replaceAll } from '../../src/persistence/exchange';
import { MIGRATIONS, openMigrated, type MigrationOptions, type MigrationStep } from '../../src/persistence/migration';
import { readRawData } from '../../src/persistence/raw-dump';
import { DB_VERSION, KV_KEY, STORAGE_KEYS, STORE } from '../../src/persistence/storage-keys';
import { SYNTHETIC_MIGRATIONS, SYNTHETIC_TARGET } from '../fixtures/synthetic-migration';
import { v1State } from './export-fixtures';

const fixture = JSON.parse(readFileSync('tests/fixtures/export-v2-synthetic.json', 'utf8')) as {
  schemaVersion: number;
  data: { tasks: Record<string, unknown>[] };
};

let factory: IDBFactory;

const names = async (): Promise<(string | undefined)[]> => (await factory.databases()).map((d) => d.name).sort();
const version = async (): Promise<number | undefined> =>
  (await factory.databases()).find((d) => d.name === STORAGE_KEYS.dbName)?.version;
const BOTH = [STORAGE_KEYS.dbName, STORAGE_KEYS.backupDbName];

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** Lê o banco cru, na versão em que estiver. */
async function raw(store: string, key?: IDBValidKey): Promise<unknown> {
  const db = await request(factory.open(STORAGE_KEYS.dbName));
  try {
    const target = db.transaction(store, 'readonly').objectStore(store);
    return await request(key === undefined ? target.getAll() : target.get(key));
  } finally {
    db.close();
  }
}

async function seedV1(): Promise<void> {
  const db = await openDb(factory);
  if (!db.ok) throw new Error(db.error.code);
  expect(await replaceAll(db.value, v1State(), null)).toEqual(ok(undefined));
  db.value.close();
}

/** Verificação do esquema fictício: toda tarefa tem `label`. */
const verifyV2: NonNullable<MigrationOptions['verify']> = async (db) => {
  const tasks = (await request(db.idb.transaction('tasks').objectStore('tasks').getAll())) as { label?: unknown }[];
  return tasks.every((t) => typeof t.label === 'string') ? ok(undefined) : err({ code: 'INCONSISTENT_RECORD' });
};

const v2 = (over: Partial<MigrationOptions> = {}): MigrationOptions => ({
  factory,
  canWrite: () => true,
  takenAt: 1_766_200_000,
  target: SYNTHETIC_TARGET,
  migrations: SYNTHETIC_MIGRATIONS,
  verify: verifyV2,
  ...over,
});

async function migrateOk(options = v2()): Promise<{ migratedFrom?: number; backupDiscarded?: boolean }> {
  const r = await openMigrated(options);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  const { db, ...rest } = r.value;
  db.close();
  return rest;
}

const failure = (reason: string) => err({ code: 'MIGRATION_FAILED', details: { reason } });

async function expectUntouched(): Promise<void> {
  expect(await version()).toBe(1);
  expect(await raw('tasks')).toEqual(v1State().tasks);
  expect(await raw(STORE.kv, KV_KEY.replaced)).toBeUndefined();
}

beforeEach(() => {
  factory = new IDBFactory();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('produção: nenhuma mudança de esquema', () => {
  it('a versão do banco publicada é 1, sem etapas', () => {
    expect(DB_VERSION).toBe(1);
    expect(MIGRATIONS.size).toBe(DB_VERSION - 1);
  });

  it('cria o banco novo e reabre o da versão 1 sem cópia e sem mudar nada', async () => {
    const options = { factory, canWrite: () => true, takenAt: 0 };
    expect(await migrateOk(options)).toEqual({});
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
    await seedV1();
    expect(await migrateOk(options)).toEqual({});
    await expectUntouched();
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('openDb não sobe a versão de um banco existente sem etapa de migração', async () => {
    await seedV1();
    const r = await openDb(factory, undefined, { version: 2 });
    expect(r.ok).toBe(false);
    await expectUntouched();
  });
});

describe('migração v1 -> v2 sintética', () => {
  beforeEach(seedV1);

  it('copia, migra como a fixture v2, verifica e só então apaga a cópia', async () => {
    const seen: unknown[] = [];
    const verify: MigrationOptions['verify'] = async (db) => {
      seen.push(await readBackup({ factory })); // no momento da verificação a cópia ainda existe
      return verifyV2(db);
    };
    expect(await migrateOk(v2({ verify }))).toEqual({ migratedFrom: 1, backupDiscarded: true });
    expect(seen).toMatchObject([{ ok: true, value: { fromVersion: 1, targetVersion: 2, status: 'ready' } }]);
    expect(await version()).toBe(2);
    expect(fixture.schemaVersion).toBe(SYNTHETIC_TARGET);
    expect(await raw('tasks')).toEqual(fixture.data.tasks);
    expect(typeof (await raw(STORE.kv, KV_KEY.replaced))).toBe('string');
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('abrir de novo depois de migrado não copia nem repete a etapa', async () => {
    await migrateOk();
    expect(await migrateOk()).toEqual({});
    expect(await raw('tasks')).toEqual(fixture.data.tasks);
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('banco novo já nasce na versão nova, sem cópia', async () => {
    factory = new IDBFactory();
    expect(await migrateOk()).toEqual({});
    expect(await version()).toBe(2);
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it.each<[string, MigrationStep]>([
    ['etapa que lança', () => { throw new Error('falha injetada'); }],
    [
      'etapa que lança depois de já ter gravado',
      (db, tx) => {
        SYNTHETIC_MIGRATIONS.get(1)!(db, tx);
        tx.objectStore('types').clear();
        throw new Error('falha injetada');
      },
    ],
    ['pedido que falha', (_db, tx) => void tx.objectStore('tasks').add(v1State().tasks[0])],
    ['aborto da transação', (_db, tx) => tx.abort()],
  ])('%s: banco fica na v1 intacto e a cópia fica; tentar de novo conclui', async (_name, step) => {
    expect(await openMigrated(v2({ migrations: new Map([[1, step]]) }))).toEqual(failure('upgrade'));
    await expectUntouched();
    expect(await raw('types')).toEqual(v1State().types);
    const copy = await readBackup({ factory });
    expect(copy.ok && copy.value?.data['tasks']?.map((e) => e.value)).toEqual(v1State().tasks);
    expect(await migrateOk()).toEqual({ migratedFrom: 1, backupDiscarded: true });
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('sem conseguir copiar, não migra', async () => {
    const original = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === 'backup') throw new DOMException('cheio', 'QuotaExceededError');
      return original.apply(this, args);
    });
    expect(await openMigrated(v2())).toEqual(err({ code: 'STORAGE_FULL' }));
    vi.restoreAllMocks();
    await expectUntouched();
  });

  it('verificação que falha mantém a cópia, também nas aberturas seguintes', async () => {
    const verify = () => Promise.resolve(err({ code: 'INCONSISTENT_RECORD' as const }));
    expect(await openMigrated(v2({ verify }))).toEqual(failure('not_verified'));
    expect(await version()).toBe(2);
    expect(await openMigrated(v2({ verify }))).toEqual(failure('not_verified'));
    expect(await names()).toEqual(BOTH);
  });

  it('app encerrado depois de confirmar: a abertura seguinte verifica e apaga a cópia', async () => {
    const died: MigrationOptions['verify'] = () => Promise.reject(new Error('morreu'));
    expect(await openMigrated(v2({ verify: died }))).toEqual(failure('not_verified'));
    expect(await names()).toEqual(BOTH);
    const verify = vi.fn(verifyV2);
    expect(await migrateOk(v2({ verify }))).toEqual({});
    expect(verify).toHaveBeenCalledOnce();
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('cópia de tentativa anterior é refeita com o estado de agora', async () => {
    const db = await openDb(factory);
    if (!db.ok) throw new Error(db.error.code);
    const old = await createBackup(db.value, { takenAt: 1, targetVersion: 2 }, { factory });
    db.value.close();
    await openMigrated(v2({ migrations: new Map([[1, () => { throw new Error('falha injetada'); }]]) }));
    const redone = await readBackup({ factory });
    expect(old.ok && redone.ok && redone.value?.id !== old.value.id).toBe(true);
  });

  it('D-63: banco mais novo que o código é recusado sem mudança', async () => {
    await migrateOk();
    expect(await openMigrated({ factory, canWrite: () => true, takenAt: 0 })).toEqual(err({ code: 'NEWER_SCHEMA' }));
    expect(await version()).toBe(2);
    expect(await raw('tasks')).toEqual(fixture.data.tasks);
  });

  it('etapa ausente: não copia nem muda o banco', async () => {
    expect(await openMigrated(v2({ migrations: new Map() }))).toEqual(failure('missing_step'));
    await expectUntouched();
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('RN-75: aba somente leitura não migra', async () => {
    expect(await openMigrated(v2({ canWrite: () => false }))).toEqual(err({ code: 'READ_ONLY' }));
    await expectUntouched();
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('outra conexão segurando o banco: avisa, espera e conclui quando ela fecha', async () => {
    const other = await request(factory.open(STORAGE_KEYS.dbName));
    expect(other).toBeInstanceOf(FakeDatabase);
    const onBlocked = vi.fn(() => setTimeout(() => other.close(), 0));
    expect(await migrateOk(v2({ onBlocked }))).toEqual({ migratedFrom: 1, backupDiscarded: true });
    expect(onBlocked).toHaveBeenCalledOnce();
  });
});

describe('achados da revisão da T-059', () => {
  beforeEach(seedV1);

  const unverified = () => Promise.resolve(err({ code: 'INCONSISTENT_RECORD' as const }));

  it('M1: uma versão nova não sobrescreve a cópia de uma migração não verificada', async () => {
    expect(await openMigrated(v2({ verify: unverified }))).toEqual(failure('not_verified'));
    const before = await readBackup({ factory });
    const v3 = v2({ target: 3, migrations: new Map([...SYNTHETIC_MIGRATIONS, [2, () => undefined]]) });
    expect(await openMigrated(v3)).toEqual(failure('unverified_copy'));
    expect(await version()).toBe(2);
    expect(await readBackup({ factory })).toEqual(before);
  });

  it('M2: se a cópia não pode ser lida, ela não é apagada sem verificação', async () => {
    expect(await openMigrated(v2({ verify: unverified }))).toEqual(failure('not_verified'));
    const original = IDBObjectStore.prototype.get;
    let failures = 1;
    vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === 'backup' && failures-- > 0) throw new DOMException('passageira', 'UnknownError');
      return original.apply(this, args);
    });
    const verify = vi.fn(verifyV2);
    expect(await migrateOk(v2({ verify }))).toEqual({});
    await readBackup({ factory }); // espera a fila do módulo
    expect(verify).not.toHaveBeenCalled();
    expect(await names()).toEqual(BOTH);
  });

  it('M3: erro ao abrir mantém o diagnóstico (falta de espaço)', async () => {
    vi.spyOn(factory, 'open').mockImplementationOnce(() => {
      const request = { error: new DOMException('cheio', 'QuotaExceededError') } as unknown as IDBOpenDBRequest;
      queueMicrotask(() => request.onerror?.({ preventDefault: () => undefined } as Event));
      return request;
    });
    expect(await openMigrated(v2())).toEqual(err({ code: 'STORAGE_FULL' }));
  });

  it('despejo bruto: dados como estão no disco e a cópia; não cria banco', async () => {
    await openMigrated(v2({ verify: unverified }));
    const raw = await readRawData({ factory });
    expect(raw.ok && raw.value.database?.version).toBe(2);
    expect(raw.ok && raw.value.database?.data['tasks']?.map((e) => e.value)).toEqual(fixture.data.tasks);
    expect(raw.ok && raw.value.backup).toMatchObject({ fromVersion: 1 });
    factory = new IDBFactory();
    expect(await readRawData({ factory })).toEqual(ok({ database: null, backup: null }));
    expect(await names()).toEqual([]);
  });

  it('o que impede o app de abrir vira uma causa; o resto fica com cada tela', () => {
    expect(startupFailure({ code: 'NEWER_SCHEMA' }, false)).toEqual({ kind: 'failed', cause: 'newer' });
    expect(startupFailure({ code: 'MIGRATION_FAILED', details: { reason: 'upgrade' } }, true)).toEqual({ kind: 'failed', cause: 'migration' });
    expect(startupFailure({ code: 'MIGRATION_FAILED', details: { reason: 'not_verified' } }, false)).toEqual({ kind: 'failed', cause: 'not-verified' });
    expect(startupFailure({ code: 'READ_ONLY' }, true)).toEqual({ kind: 'failed', cause: 'other-window' });
    expect(startupFailure({ code: 'STORAGE_FULL' }, true)).toEqual({ kind: 'failed', cause: 'migration' });
    expect(startupFailure({ code: 'DB_UNAVAILABLE' }, false)).toEqual({ kind: 'ok' });
  });
});
