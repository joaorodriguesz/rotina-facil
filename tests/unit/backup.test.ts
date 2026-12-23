// T-053: cópia temporária e substituição atômica do estado (SEC-34; RN-75).
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppState } from '../../src/domain/model/types';
import { DEFAULT_SETTINGS } from '../../src/domain/model/settings';
import { err, ok } from '../../src/domain/result';
import { createBackup, discardBackup, readBackup, retryPendingDiscard } from '../../src/persistence/backup';
import { openDb, runTransaction } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import { readAll, replaceAll } from '../../src/persistence/exchange';
import { STORAGE_KEYS } from '../../src/persistence/storage-keys';
import { T0, aFixed, aTask, aType, aWeek, anActivity, anItem } from './data-fixtures';

let factory: IDBFactory;
let db: DataDb;

const counters = { type: 9, fixed: 9, activity: 9, session: 9, task: 9, subroutineItem: 9 };

const oldState: AppState = {
  types: [aType({ isDefault: true })],
  fixed: [aFixed()],
  activities: [anActivity()],
  weeks: [aWeek()],
  tasks: [aTask()],
  subroutineItems: [anItem()],
  settings: { ...DEFAULT_SETTINGS, reminders: [{ typeId: 1, enabled: true, intervalMin: 30 }] },
  usage: { phrasesTotal: 3, phrasesUnderstood: 2 },
  counters,
};

const newState: AppState = {
  types: [aType({ id: 2, name: 'Estudo', isDefault: true })],
  fixed: [],
  activities: [anActivity({ id: 2, typeId: 2 })],
  weeks: [],
  tasks: [aTask({ id: 2, title: 'Nova' }), aTask({ id: 3, position: 2 })],
  subroutineItems: [],
  settings: { ...DEFAULT_SETTINGS, minGap: 30 },
  usage: { phrasesTotal: 0, phrasesUnderstood: 0 },
  counters: { ...counters, task: 3 },
};

async function open(): Promise<DataDb> {
  const r = await openDb(factory);
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
}

const names = async (): Promise<(string | undefined)[]> => (await factory.databases()).map((d) => d.name).sort();
const info = { takenAt: T0, targetVersion: 1 };
const canWrite = (): boolean => true;

beforeEach(async () => {
  factory = new IDBFactory();
  db = await open();
  expect(await replaceAll(db, oldState, null)).toEqual(ok(undefined));
});

afterEach(() => {
  vi.restoreAllMocks();
  db.close();
});

/** Faz a n-ésima gravação (`put`) do IndexedDB lançar. */
function failPut(nth: number, name = 'QuotaExceededError'): void {
  const original = IDBObjectStore.prototype.put;
  let calls = 0;
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
    calls += 1;
    if (calls === nth) throw new DOMException('falha injetada', name);
    return original.apply(this, args);
  });
}

describe('exchange: ler e substituir o estado', () => {
  it('grava e lê o estado inteiro, sem sobra do anterior, inclusive os contadores', async () => {
    expect(await readAll(db)).toEqual(ok(oldState));
    expect(await replaceAll(db, newState, null)).toEqual(ok(undefined));
    db.close();
    db = await open();
    expect(await readAll(db)).toEqual(ok(newState));
  });

  it('preserva kv/device, menos o aviso de limpeza de concluídas (RN-53)', async () => {
    await runTransaction(db, [], 'readwrite', (tx) => tx.putDevice({ persist: 'granted', cleanup: { at: T0, doneUpTo: T0 } }));
    await replaceAll(db, newState, null);
    expect(await runTransaction(db, [], 'readonly', (tx) => tx.device())).toEqual(ok({ persist: 'granted' }));
  });

  it.each([1, 2, 3, 4, 5, 6, 7])('falha na gravação %i: nada se perde', async (nth) => {
    failPut(nth);
    const r = await replaceAll(db, newState, null);
    expect(!r.ok && r.error.code).toBe('STORAGE_FULL');
    vi.restoreAllMocks();
    expect(await readAll(db)).toEqual(ok(oldState));
  });

  it.each<[string, Partial<AppState>]>([
    ['registro inválido no meio', { tasks: [aTask(), aTask({ id: 2, title: '' })] }],
    ['ID repetido (sobrescreveria)', { tasks: [aTask(), aTask({ title: 'Outra', position: 2 })] }],
    ['ID acima do contador', { tasks: [aTask({ id: 99 })] }],
    ['lembrete de tipo inexistente', { settings: oldState.settings }],
  ])('%s: aborta e o estado anterior fica', async (_name, over) => {
    const r = await replaceAll(db, { ...newState, ...over }, null);
    expect(!r.ok && r.error.code).toBe('INVALID_RECORD');
    expect(await readAll(db)).toEqual(ok(oldState));
  });

  it('aba somente leitura não substitui nem copia', async () => {
    const readonly: DataDb = { ...db, hooks: { canWrite: () => false, afterWrite: () => undefined } };
    expect(await replaceAll(readonly, newState, null)).toEqual(err({ code: 'READ_ONLY' }));
    expect(await createBackup(readonly, info, { factory })).toEqual(err({ code: 'READ_ONLY' }));
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });
});

describe('backup: cópia temporária', () => {
  it('ler sem cópia não cria o banco', async () => {
    expect(await readBackup({ factory })).toEqual(ok(null));
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('copia os stores crus, inclusive o kv e registro que não decodifica, e sobrevive à substituição', async () => {
    await new Promise<void>((resolve) => {
      const tx = db.idb.transaction('tasks', 'readwrite');
      tx.objectStore('tasks').put({ id: 7, lixo: true });
      tx.oncomplete = () => resolve();
    });
    const made = await createBackup(db, info, { factory });
    expect(made.ok).toBe(true);
    await replaceAll(db, newState, null);
    const copy = await readBackup({ factory });
    if (!copy.ok || copy.value === null) throw new Error('sem cópia');
    expect(copy.value).toMatchObject({ fromVersion: 1, targetVersion: 1, takenAt: T0, status: 'ready' });
    expect(copy.value.data.types).toEqual([{ key: 1, value: oldState.types[0] }]);
    expect(copy.value.data.tasks).toEqual([{ key: 1, value: oldState.tasks[0] }, { key: 7, value: { id: 7, lixo: true } }]);
    expect(copy.value.data.kv?.map((e) => e.key)).toEqual(['meta', 'settings', 'usage']);
  });

  it('é refeita a cada tentativa', async () => {
    await createBackup(db, info, { factory });
    await replaceAll(db, newState, null);
    await createBackup(db, { ...info, takenAt: T0 + 1 }, { factory });
    const copy = await readBackup({ factory });
    expect(copy.ok && copy.value?.takenAt).toBe(T0 + 1);
    expect(copy.ok && copy.value?.data.tasks).toHaveLength(2);
  });

  it('falha ao gravar a cópia: erro, cópia anterior e banco principal intactos', async () => {
    await createBackup(db, info, { factory });
    failPut(1);
    const r = await createBackup(db, { ...info, takenAt: T0 + 1 }, { factory });
    expect(!r.ok && r.error.code).toBe('STORAGE_FULL');
    vi.restoreAllMocks();
    const copy = await readBackup({ factory });
    expect(copy.ok && copy.value?.takenAt).toBe(T0);
    expect(await readAll(db)).toEqual(ok(oldState));
  });

  it('falha na importação depois da cópia: cópia e estado ficam, e a abertura não a apaga', async () => {
    await createBackup(db, info, { factory });
    failPut(3);
    expect((await replaceAll(db, newState, null)).ok).toBe(false);
    vi.restoreAllMocks();
    await retryPendingDiscard(db, { factory, canWrite });
    expect(await names()).toContain(STORAGE_KEYS.backupDbName);
    expect(await readAll(db)).toEqual(ok(oldState));
  });

  it('descartar apaga o banco de verdade; sem cópia também é ok', async () => {
    await createBackup(db, info, { factory });
    expect(await discardBackup({ factory, canWrite })).toEqual(ok(undefined));
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
    expect(await discardBackup({ factory, canWrite })).toEqual(ok(undefined));
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('aba somente leitura não descarta', async () => {
    await createBackup(db, info, { factory });
    expect(await discardBackup({ factory, canWrite: () => false })).toEqual(err({ code: 'READ_ONLY' }));
    expect(await names()).toContain(STORAGE_KEYS.backupDbName);
  });

  /** Conexão que ignora `versionchange`, como outra janela travada. */
  function holdBackup(): Promise<IDBDatabase> {
    return new Promise((resolve) => {
      const request = factory.open(STORAGE_KEYS.backupDbName);
      request.onsuccess = () => resolve(request.result);
    });
  }

  it('blocked: não afirma que apagou; a remoção fica na fila e a cópia marcada', async () => {
    await createBackup(db, info, { factory });
    const held = await holdBackup();
    expect(await discardBackup({ factory, canWrite, blockedTimeoutMs: 10 })).toEqual(
      err({ code: 'BACKUP_DISCARD_FAILED', details: { reason: 'blocked' } }),
    );
    held.close();
    expect(await readBackup({ factory })).toEqual(ok(null));
  });

  it('pendência de descarte é repetida na abertura', async () => {
    await createBackup(db, info, { factory });
    vi.spyOn(factory, 'deleteDatabase').mockImplementationOnce(() => {
      throw new DOMException('falha injetada', 'UnknownError');
    });
    expect((await discardBackup({ factory, canWrite })).ok).toBe(false);
    const pending = await readBackup({ factory });
    expect(pending.ok && pending.value?.status).toBe('discard');
    expect(await retryPendingDiscard(db, { factory, canWrite })).toEqual(ok(undefined));
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('cópia nova cancela a pendência antiga', async () => {
    await createBackup(db, info, { factory });
    vi.spyOn(factory, 'deleteDatabase').mockImplementationOnce(() => {
      throw new DOMException('falha injetada', 'UnknownError');
    });
    await discardBackup({ factory, canWrite });
    await createBackup(db, info, { factory });
    await retryPendingDiscard(db, { factory, canWrite });
    const copy = await readBackup({ factory });
    expect(copy.ok && copy.value?.status).toBe('ready');
  });

  async function copyId(): Promise<string> {
    const made = await createBackup(db, info, { factory });
    if (!made.ok) throw new Error(made.error.code);
    return made.value.id;
  }

  it('G1: encerrado depois da substituição e antes do descarte, a abertura apaga a cópia', async () => {
    expect(await replaceAll(db, newState, await copyId())).toEqual(ok(undefined));
    db.close();
    db = await open();
    expect(await retryPendingDiscard(db, { factory, canWrite })).toEqual(ok(undefined));
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('G1: falha na gravação %i não confirma: a cópia fica', async (nth) => {
    const id = await copyId();
    failPut(nth);
    expect((await replaceAll(db, newState, id)).ok).toBe(false);
    vi.restoreAllMocks();
    await retryPendingDiscard(db, { factory, canWrite });
    const copy = await readBackup({ factory });
    expect(copy.ok && copy.value?.id).toBe(id);
  });

  it('G1: prova de uma substituição anterior não apaga a cópia nova', async () => {
    await replaceAll(db, newState, await copyId());
    const next = await copyId();
    await retryPendingDiscard(db, { factory, canWrite });
    const copy = await readBackup({ factory });
    expect(copy.ok && copy.value?.id).toBe(next);
  });

  it('G1: aba somente leitura não apaga a cópia consumida', async () => {
    await replaceAll(db, newState, await copyId());
    await retryPendingDiscard(db, { factory, canWrite: () => false });
    expect(await names()).toContain(STORAGE_KEYS.backupDbName);
  });

  it('M2: com a remoção travada, as operações seguintes respondem em vez de esperar para sempre', async () => {
    await createBackup(db, info, { factory });
    const held = await holdBackup();
    const options = { factory, canWrite, blockedTimeoutMs: 10 };
    await discardBackup(options);
    const timeout = err({ code: 'TRANSACTION_FAILED', details: { name: 'TimeoutError' } });
    expect(await readBackup(options)).toEqual(timeout);
    expect(await createBackup(db, info, options)).toEqual(timeout);
    expect(await discardBackup(options)).toEqual(err({ code: 'BACKUP_DISCARD_FAILED', details: { reason: 'blocked' } }));
    held.close();
    expect(await readBackup({ factory })).toEqual(ok(null));
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('M3: sem conseguir marcar nem remover o banco, o conteúdo da cópia é apagado mesmo assim', async () => {
    await createBackup(db, info, { factory });
    failPut(1);
    vi.spyOn(factory, 'deleteDatabase').mockImplementationOnce(() => {
      throw new DOMException('falha injetada', 'UnknownError');
    });
    expect((await discardBackup({ factory, canWrite })).ok).toBe(false);
    vi.restoreAllMocks();
    expect(await readBackup({ factory })).toEqual(ok(null));
  });
});
