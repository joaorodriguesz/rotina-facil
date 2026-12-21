import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { err, ok } from '../../src/domain/result';
import { mapIdbError, openDb, runTransaction } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import { DB_VERSION, STORAGE_KEYS } from '../../src/persistence/storage-keys';
import { aFixed, aTask, aType, aWeek, anActivity, anItem } from './data-fixtures';

let factory: IDBFactory;

async function open(): Promise<DataDb> {
  const r = await openDb(factory);
  if (!r.ok) throw new Error(`abrir falhou: ${r.error.code}`);
  return r.value;
}

/** Grava direto no IndexedDB, sem decodificador: simula dado corrompido ou escrito por outra página da origem. */
function rawPut(db: DataDb, store: string, value: unknown, key?: IDBValidKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.idb.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function rawGet(db: DataDb, store: string, key: IDBValidKey): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = db.idb.transaction(store, 'readonly').objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function rawCount(db: DataDb, store: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = db.idb.transaction(store, 'readonly').objectStore(store).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

beforeEach(() => {
  factory = new IDBFactory();
});

describe('db.ts: esquema (DATA_MODEL)', () => {
  it('abre rf-rotinafacil na versão do esquema com os 6 stores, o kv e os índices', async () => {
    const db = await open();
    expect(db.idb.name).toBe(STORAGE_KEYS.dbName);
    expect(db.idb.version).toBe(DB_VERSION);
    expect([...db.idb.objectStoreNames].sort()).toEqual(['activities', 'fixed', 'kv', 'subroutine_items', 'tasks', 'types', 'weeks']);
    const tx = db.idb.transaction(['fixed', 'activities', 'subroutine_items', 'tasks', 'weeks'], 'readonly');
    expect([...tx.objectStore('fixed').indexNames]).toEqual(['typeId']);
    expect([...tx.objectStore('activities').indexNames]).toEqual(['typeId']);
    expect([...tx.objectStore('subroutine_items').indexNames]).toEqual(['typeId']);
    expect([...tx.objectStore('tasks').indexNames]).toEqual(['date']);
    expect(tx.objectStore('weeks').keyPath).toBe('weekStart');
    db.close();
  });

  it('nasce com os contadores zerados em kv/meta e reabrir não recria nem zera', async () => {
    const db = await open();
    const r = await runTransaction(db, [], 'readonly', (tx) => tx.counters());
    expect(r).toEqual(ok({ type: 0, fixed: 0, activity: 0, session: 0, task: 0, subroutineItem: 0 }));
    await runTransaction(db, ['types'], 'readwrite', async (tx) => {
      await tx.nextId('type');
      return ok(undefined);
    });
    db.close();
    const again = await open();
    const c = await runTransaction(again, [], 'readonly', (tx) => tx.counters());
    expect(c.ok && c.value.type).toBe(1);
    again.close();
  });

  it('sem IndexedDB devolve DB_UNAVAILABLE', async () => {
    expect(await openDb(undefined)).toEqual(err({ code: 'DB_UNAVAILABLE' }));
  });

  it('banco com versão maior que a do código: NEWER_SCHEMA e nada é alterado', async () => {
    await new Promise<void>((resolve, reject) => {
      const req = factory.open(STORAGE_KEYS.dbName, DB_VERSION + 1);
      req.onupgradeneeded = () => req.result.createObjectStore('futuro');
      req.onsuccess = () => {
        req.result.close();
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
    expect(await openDb(factory)).toEqual(err({ code: 'NEWER_SCHEMA' }));
  });
});

describe('db.ts: criar e ler (IDs crescentes com contador persistido, I-09)', () => {
  it('cria registros com IDs 1, 2, 3, lê um e todos, e o contador persiste ao reabrir', async () => {
    const db = await open();
    const made = await runTransaction(db, ['types'], 'readwrite', async (tx) => {
      const a = await tx.create('types', (id) => aType({ id, name: 'Trabalho' }));
      const b = await tx.create('types', (id) => aType({ id, name: 'Estudo', colorId: 'purple', iconId: 'book-open' }));
      const c = await tx.create('types', (id) => aType({ id, name: 'Outros', isDefault: true, colorId: 'slate', iconId: 'shapes' }));
      if (!a.ok) return a;
      if (!b.ok) return b;
      return c.ok ? ok([a.value.id, b.value.id, c.value.id]) : c;
    });
    expect(made).toEqual(ok([1, 2, 3]));
    db.close();

    const again = await open();
    const read = await runTransaction(again, ['types'], 'readonly', async (tx) => {
      const one = await tx.get('types', 2);
      const all = await tx.getAll('types');
      const missing = await tx.get('types', 99);
      return ok({ one, all, missing });
    });
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.value.one).toEqual(ok(aType({ id: 2, name: 'Estudo', colorId: 'purple', iconId: 'book-open' })));
    expect(read.value.all.ok && read.value.all.value.map((t) => t.name)).toEqual(['Trabalho', 'Estudo', 'Outros']);
    expect(read.value.missing).toEqual(ok(null));
    const next = await runTransaction(again, ['types'], 'readwrite', (tx) => tx.nextId('type'));
    expect(next).toEqual(ok(4));
    again.close();
  });

  it('ID nunca é reutilizado depois de remover (o ID é a ordem de cadastro)', async () => {
    const db = await open();
    await runTransaction(db, ['fixed'], 'readwrite', async (tx) => {
      await tx.create('fixed', (id) => aFixed({ id }));
      await tx.create('fixed', (id) => aFixed({ id }));
      return ok(undefined);
    });
    await runTransaction(db, ['fixed'], 'readwrite', (tx) => tx.delete('fixed', 2));
    const third = await runTransaction(db, ['fixed'], 'readwrite', (tx) => tx.create('fixed', (id) => aFixed({ id })));
    expect(third.ok && third.value.id).toBe(3);
    db.close();
  });

  it('cada entidade tem o seu contador; semana usa a chave weekStart e sessão tem contador próprio', async () => {
    const db = await open();
    const r = await runTransaction(db, ['types', 'fixed', 'activities', 'tasks', 'subroutine_items', 'weeks'], 'readwrite', async (tx) => {
      await tx.create('types', (id) => aType({ id }));
      await tx.create('fixed', (id) => aFixed({ id }));
      await tx.create('activities', (id) => anActivity({ id }));
      await tx.create('tasks', (id) => aTask({ id }));
      await tx.create('subroutine_items', (id) => anItem({ id }));
      const sessionId = await tx.nextId('session');
      if (!sessionId.ok) return sessionId;
      const week = await tx.put('weeks', aWeek({ sessions: [{ ...aWeek().sessions[0]!, id: sessionId.value }] }));
      if (!week.ok) return week;
      return tx.counters();
    });
    expect(r).toEqual(ok({ type: 1, fixed: 1, activity: 1, session: 1, task: 1, subroutineItem: 1 }));
    const week = await runTransaction(db, ['weeks'], 'readonly', (tx) => tx.get('weeks', '2026-12-21'));
    expect(week.ok && week.value?.weekStart).toBe('2026-12-21');
    db.close();
  });

  it('I-09: gravar ID acima do contador é recusado (INVALID_RECORD)', async () => {
    const db = await open();
    const r = await runTransaction(db, ['types'], 'readwrite', (tx) => tx.put('types', aType({ id: 5 })));
    expect(r).toEqual(err({ code: 'INVALID_RECORD', store: 'types', key: 5, issues: [{ code: 'COUNTER_BEHIND', path: 'id' }] }));
    expect(await rawCount(db, 'types')).toBe(0);
    db.close();
  });

  it('gravação recusa registro que não decodifica (mesmo código de campo da leitura) e não grava nada', async () => {
    const db = await open();
    const r = await runTransaction(db, ['types'], 'readwrite', (tx) => tx.create('types', (id) => aType({ id, name: ' sem aparar ' })));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.code).toBe('INVALID_RECORD');
    expect(!r.ok && r.error.issues).toEqual([{ code: 'TEXT_NOT_NORMALIZED', path: 'name' }]);
    expect(await rawCount(db, 'types')).toBe(0);
    db.close();
  });

  it('esgotar o contador devolve LIMIT_REACHED e não grava', async () => {
    const db = await open();
    await rawPut(db, 'kv', { counters: { type: 2147483647, fixed: 0, activity: 0, session: 0, task: 0, subroutineItem: 0 } }, 'meta');
    const r = await runTransaction(db, ['types'], 'readwrite', (tx) => tx.create('types', (id) => aType({ id })));
    expect(!r.ok && r.error.code).toBe('LIMIT_REACHED');
    expect(await rawCount(db, 'types')).toBe(0);
    db.close();
  });
});

describe('db.ts: transação revertida em erro (I-01; RN-75a: gravação atômica, parte da transação única)', () => {
  it('RN-75a: exceção no meio do caso de uso desfaz tudo, inclusive o contador', async () => {
    const db = await open();
    const r = await runTransaction(db, ['types', 'fixed'], 'readwrite', async (tx) => {
      await tx.create('types', (id) => aType({ id }));
      await tx.create('fixed', (id) => aFixed({ id }));
      throw new Error('falha injetada');
    });
    expect(r).toEqual(err({ code: 'TRANSACTION_FAILED', details: { name: 'Error' } }));
    expect(await rawCount(db, 'types')).toBe(0);
    expect(await rawCount(db, 'fixed')).toBe(0);
    const c = await runTransaction(db, [], 'readonly', (tx) => tx.counters());
    expect(c.ok && c.value.type).toBe(0);
    expect(c.ok && c.value.fixed).toBe(0);
    db.close();
  });

  it('RN-75a: Result de falha no meio (ex.: registro inválido na 2ª gravação) desfaz a 1ª', async () => {
    const db = await open();
    const r = await runTransaction(db, ['types'], 'readwrite', async (tx) => {
      const first = await tx.create('types', (id) => aType({ id }));
      if (!first.ok) return first;
      return tx.create('types', (id) => aType({ id, colorId: 'rosa' as never }));
    });
    expect(!r.ok && r.error.code).toBe('INVALID_RECORD');
    expect(await rawCount(db, 'types')).toBe(0);
    const next = await runTransaction(db, [], 'readwrite', (tx) => tx.nextId('type'));
    expect(next).toEqual(ok(1)); // o contador também voltou
    db.close();
  });

  it('RN-75a: o que foi confirmado antes continua depois de uma transação que falha', async () => {
    const db = await open();
    await runTransaction(db, ['types'], 'readwrite', (tx) => tx.create('types', (id) => aType({ id })));
    await runTransaction(db, ['types'], 'readwrite', async (tx) => {
      await tx.delete('types', 1);
      return err({ code: 'LIMIT_REACHED' as const });
    });
    expect(await rawCount(db, 'types')).toBe(1);
    db.close();
  });

  it('transação somente leitura não grava', async () => {
    const db = await open();
    const r = await runTransaction(db, ['types'], 'readonly', (tx) => tx.create('types', (id) => aType({ id })));
    expect(r.ok).toBe(false);
    expect(await rawCount(db, 'types')).toBe(0);
    db.close();
  });
});

describe('db.ts: registro corrompido (I-11, SEC-07: INCONSISTENT_RECORD, nada apagado em silêncio)', () => {
  it('get devolve INCONSISTENT_RECORD com caminhos e códigos, sem o valor, e o registro continua no banco', async () => {
    const db = await open();
    const secret = 'dado-pessoal-que-nao-pode-aparecer';
    await rawPut(db, 'types', { ...aType({ id: 1 }), colorId: secret });
    await rawPut(db, 'kv', { counters: { type: 1, fixed: 0, activity: 0, session: 0, task: 0, subroutineItem: 0 } }, 'meta');
    const r = await runTransaction(db, ['types'], 'readonly', (tx) => tx.get('types', 1));
    expect(r).toEqual(err({ code: 'INCONSISTENT_RECORD', store: 'types', key: 1, issues: [{ code: 'INVALID_ENUM', path: 'colorId' }], details: { count: 1 } }));
    expect(JSON.stringify(r)).not.toContain(secret);
    expect(await rawGet(db, 'types', 1)).toMatchObject({ id: 1, colorId: secret }); // intacto
    db.close();
  });

  it('G1: chave de 100000 caracteres com marcador não aparece no erro (getAll, get e put)', async () => {
    const db = await open();
    const marker = 'SEGREDO-' + 'y'.repeat(100000);
    await rawPut(db, 'kv', { counters: { type: 0, fixed: 0, activity: 0, session: 0, task: 0, subroutineItem: 0 } }, 'meta');
    await rawPut(db, 'weeks', { ...aWeek(), weekStart: marker });
    const all = await runTransaction(db, ['weeks'], 'readonly', (tx) => tx.getAll('weeks'));
    expect(!all.ok && all.error.code).toBe('INCONSISTENT_RECORD');
    expect(!all.ok && 'key' in all.error).toBe(false);
    expect(JSON.stringify(all)).not.toContain('SEGREDO');
    const one = await runTransaction(db, ['weeks'], 'readonly', (tx) => tx.get('weeks', marker));
    expect(!one.ok && one.error.code).toBe('INCONSISTENT_RECORD');
    expect(JSON.stringify(one)).not.toContain('SEGREDO');
    const put = await runTransaction(db, ['weeks', 'kv'], 'readwrite', (tx) => tx.put('weeks', { ...aWeek(), weekStart: marker }));
    expect(!put.ok && put.error.code).toBe('INVALID_RECORD');
    expect(JSON.stringify(put)).not.toContain('SEGREDO');
    expect(JSON.stringify(put).length).toBeLessThan(1000);
    db.close();
  });

  it('getAll acusa o registro corrompido, conta quantos são e não apaga nem conserta nenhum', async () => {
    const db = await open();
    await rawPut(db, 'kv', { counters: { type: 0, fixed: 0, activity: 0, session: 0, task: 3, subroutineItem: 0 } }, 'meta');
    await rawPut(db, 'tasks', aTask({ id: 1 }));
    await rawPut(db, 'tasks', { ...aTask({ id: 2 }), date: '2026-02-30' });
    await rawPut(db, 'tasks', { ...aTask({ id: 3 }), title: 42 });
    const r = await runTransaction(db, ['tasks'], 'readonly', (tx) => tx.getAll('tasks'));
    expect(!r.ok && r.error.code).toBe('INCONSISTENT_RECORD');
    expect(!r.ok && r.error.key).toBe(2);
    expect(!r.ok && r.error.details).toEqual({ count: 2 });
    expect(await rawCount(db, 'tasks')).toBe(3);
    expect(await rawGet(db, 'tasks', 2)).toMatchObject({ date: '2026-02-30' });
    db.close();
  });

  it('registro com forma estranha (chave extra, chaves faltando) também é inconsistente', async () => {
    const db = await open();
    await rawPut(db, 'kv', { counters: { type: 2, fixed: 0, activity: 0, session: 0, task: 0, subroutineItem: 0 } }, 'meta');
    await rawPut(db, 'types', { ...aType({ id: 1 }), extra: 'x' });
    await rawPut(db, 'types', { id: 2 });
    const r = await runTransaction(db, ['types'], 'readonly', (tx) => tx.getAll('types'));
    expect(!r.ok && r.error.code).toBe('INCONSISTENT_RECORD');
    expect(!r.ok && r.error.details).toEqual({ count: 2 });
    expect(await rawCount(db, 'types')).toBe(2);
    db.close();
  });

  it('I-09: ID acima do contador na leitura é inconsistente (COUNTER_BEHIND); sessão e cópia de fixo da semana também', async () => {
    const db = await open();
    await rawPut(db, 'types', aType({ id: 7 })); // contador de tipos é 0
    const t = await runTransaction(db, ['types'], 'readonly', (tx) => tx.getAll('types'));
    expect(!t.ok && t.error.issues).toEqual([{ code: 'COUNTER_BEHIND', path: 'id' }]);
    await rawPut(db, 'weeks', aWeek()); // sessão 1 e fixo 1, contadores 0
    const w = await runTransaction(db, ['weeks'], 'readonly', (tx) => tx.get('weeks', '2026-12-21'));
    expect(!w.ok && w.error.issues).toEqual([
      { code: 'COUNTER_BEHIND', path: 'sessions[0].id' },
      { code: 'COUNTER_BEHIND', path: 'fixedCopy[0].id' },
    ]);
    expect(await rawCount(db, 'types')).toBe(1);
    expect(await rawCount(db, 'weeks')).toBe(1);
    db.close();
  });

  it('I-09: ID de sessão repetido entre semanas é inconsistente (DUPLICATE_ID); fixo "meio par" também (BAD_PAIR)', async () => {
    const db = await open();
    await rawPut(db, 'kv', { counters: { type: 0, fixed: 1, activity: 0, session: 1, task: 0, subroutineItem: 0 } }, 'meta');
    await rawPut(db, 'weeks', aWeek({ weekStart: '2026-12-21' }));
    await rawPut(db, 'weeks', aWeek({ weekStart: '2026-12-28' }));
    const w = await runTransaction(db, ['weeks'], 'readonly', (tx) => tx.getAll('weeks'));
    expect(!w.ok && w.error.issues).toEqual([{ code: 'DUPLICATE_ID', path: 'sessions[0].id' }]);
    await rawPut(db, 'fixed', aFixed({ id: 1, pairId: 1 }));
    const f = await runTransaction(db, ['fixed'], 'readonly', (tx) => tx.getAll('fixed'));
    expect(!f.ok && f.error.issues).toEqual([{ code: 'BAD_PAIR', path: 'pairId' }]);
    db.close();
  });

  it('I-05c: semana com sessão sobre o fixo é lida normalmente (sobreposição não é inconsistência)', async () => {
    const db = await open();
    await rawPut(db, 'kv', { counters: { type: 0, fixed: 1, activity: 0, session: 1, task: 0, subroutineItem: 0 } }, 'meta');
    await rawPut(db, 'weeks', aWeek());
    const w = await runTransaction(db, ['weeks'], 'readonly', (tx) => tx.getAll('weeks'));
    expect(w.ok && w.value).toHaveLength(1);
    expect(w.ok && w.value[0]?.sessions[0]?.needsReadjust).toBe(true);
    db.close();
  });

  it('kv/meta corrompido impede criar ID e é acusado, sem sobrescrever o que existe', async () => {
    const db = await open();
    await rawPut(db, 'kv', { counters: { type: 'muitos' } }, 'meta');
    const r = await runTransaction(db, ['types'], 'readwrite', (tx) => tx.create('types', (id) => aType({ id })));
    expect(!r.ok && r.error.code).toBe('INCONSISTENT_RECORD');
    expect(!r.ok && r.error.store).toBe('kv');
    expect(await rawGet(db, 'kv', 'meta')).toEqual({ counters: { type: 'muitos' } });
    expect(await rawCount(db, 'types')).toBe(0);
    db.close();
  });
});

describe('db.ts: mapeamento de falhas do navegador', () => {
  it('quota estourada vira STORAGE_FULL; nome desconhecido vira TRANSACTION_FAILED sem a mensagem', () => {
    expect(mapIdbError({ name: 'QuotaExceededError', message: 'dado pessoal' })).toEqual({ code: 'STORAGE_FULL' });
    expect(mapIdbError({ name: 'VersionError' })).toEqual({ code: 'NEWER_SCHEMA' });
    expect(mapIdbError({ name: 'AbortError', message: 'dado pessoal' })).toEqual({ code: 'TRANSACTION_FAILED', details: { name: 'AbortError' } });
    expect(mapIdbError(null)).toEqual({ code: 'TRANSACTION_FAILED', details: { name: 'Error' } });
  });
});
