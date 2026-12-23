// T-061: "apagar tudo" (D-32, SEC-28, SEC-34, RN-84). `fake-indexeddb`, dados fictícios.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eraseEverything, erasePending } from '../../src/app/erase';
import { appDb } from '../../src/app/review';
import { createBackup } from '../../src/persistence/backup';
import { openDb } from '../../src/persistence/db';
import { eraseDatabases } from '../../src/persistence/erase';
import { replaceAll, validateBackupText } from '../../src/persistence/exchange';
import { STORAGE_KEYS } from '../../src/persistence/storage-keys';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const MAIN = STORAGE_KEYS.dbName;
const COPY = STORAGE_KEYS.backupDbName;
let factory: IDBFactory;

function fakeStorage(entries: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

const names = async () => (await factory.databases()).map((d) => d.name).sort();

/** Banco com todos os stores preenchidos (inclusive subrotina, lembretes e `kv`) e uma cópia de segurança. */
async function seed(): Promise<void> {
  const file = validateBackupText(readFileSync(resolve(__dirname, '../fixtures/export-v1.json'), 'utf8'));
  const db = await openDb(factory);
  if (!file.ok || !db.ok) throw new Error('preparo');
  expect(file.value.backup.state.subroutineItems.length).toBeGreaterThan(0);
  expect((await replaceAll(db.value, file.value.backup.state, null)).ok).toBe(true);
  expect((await createBackup(db.value, { takenAt: 1_800_000_000, targetVersion: 1 }, { factory })).ok).toBe(true);
  db.value.close();
}

/** Outra janela que não solta o banco quando pedem. */
function hold(name: string): Promise<IDBDatabase> {
  return new Promise((done, fail) => {
    const request = factory.open(name);
    request.onsuccess = () => done(request.result);
    request.onerror = () => fail(request.error);
  });
}

const claim = async () => true;

beforeEach(async () => {
  factory = new IDBFactory();
  vi.stubGlobal('localStorage', fakeStorage({ 'rf-tutorial-seen': '1', 'outro-site': 'fica' }));
  vi.stubGlobal('sessionStorage', fakeStorage({ 'rf-x': '1' }));
  await seed();
});

afterEach(() => vi.unstubAllGlobals());

describe('apagar tudo (T-061, RN-84)', () => {
  it('RN-84: apaga a cópia e o banco (com subrotina e lembretes), limpa só chaves rf- e avisa as abas', async () => {
    const told: string[] = [];
    expect(await eraseEverything({ factory, claim, notify: (type) => told.push(type) })).toEqual({ kind: 'done' });
    expect(await names()).toEqual([]);
    expect(told).toEqual(['close-connection', 'data-erased']);
    expect(localStorage.getItem('rf-tutorial-seen')).toBeNull();
    expect(localStorage.getItem('outro-site')).toBe('fica');
    expect(sessionStorage.length).toBe(0);
    expect(erasePending()).toBe(false);
  });

  it('repetir é seguro, e sem nada no aparelho não cria banco', async () => {
    expect((await eraseDatabases({ factory })).ok).toBe(true);
    expect((await eraseDatabases({ factory })).ok).toBe(true);
    expect(await names()).toEqual([]);
  });

  it('falha parcial: a cópia sai primeiro, o principal travado fica pendente e a repetição conclui', async () => {
    const other = await hold(MAIN);
    const onBlocked = vi.fn();
    const told: string[] = [];
    const first = await eraseEverything({ factory, claim, timeoutMs: 30, onBlocked, notify: (type) => told.push(type) });
    expect(first).toEqual({ kind: 'failed', blocked: true, stage: 'data' });
    expect(onBlocked).toHaveBeenCalled();
    expect(told).toEqual(['close-connection']);
    expect(await names()).toEqual([MAIN]);
    expect(erasePending()).toBe(true);
    expect(localStorage.getItem('rf-tutorial-seen')).toBe('1');

    // ainda travado: o mesmo pedido é reaproveitado e o aviso se repete
    expect(await eraseEverything({ factory, claim, timeoutMs: 30, onBlocked })).toMatchObject({ kind: 'failed', stage: 'data' });
    other.close();
    expect(await eraseEverything({ factory, claim })).toEqual({ kind: 'done' });
    expect(await names()).toEqual([]);
    expect(erasePending()).toBe(false);
  });

  it('cópia travada: o banco principal não é tocado', async () => {
    const other = await hold(COPY);
    expect(await eraseEverything({ factory, claim, timeoutMs: 30 })).toEqual({ kind: 'failed', blocked: true, stage: 'copy' });
    expect(await names()).toEqual([MAIN, COPY]);
    other.close();
  });

  it('remoção que diz ter dado certo mas deixa o banco não vira sucesso', async () => {
    vi.spyOn(factory, 'deleteDatabase').mockImplementation(() => {
      const request = {} as IDBOpenDBRequest;
      queueMicrotask(() => request.onsuccess?.(new Event('success')));
      return request;
    });
    expect(await eraseEverything({ factory, claim })).toEqual({ kind: 'failed', blocked: false, stage: 'copy' });
    expect(erasePending()).toBe(true);
  });

  it('aba somente leitura não apaga nem marca (RN-75)', async () => {
    expect(await eraseEverything({ factory, claim: async () => false })).toEqual({ kind: 'read-only' });
    expect(await names()).toEqual([MAIN, COPY]);
    expect(erasePending()).toBe(false);
  });

  it('com a marca de pendência o app não abre nem recria o banco', async () => {
    localStorage.setItem(STORAGE_KEYS.erasePendingKey, '1');
    expect(await appDb()).toEqual({ ok: false, error: { code: 'DB_UNAVAILABLE' } });
  });
});
