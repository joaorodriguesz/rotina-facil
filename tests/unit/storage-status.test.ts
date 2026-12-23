// T-044 (RF-18, RN-75, RN-76, SEC-32): escritor único, gravação recusada na aba que só lê, falta de espaço e `persist()`.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { err } from '../../src/domain/result';
import { openDb, runTransaction, type DataDb, type DbHooks } from '../../src/persistence/db';
import { claimWriter, type WriterChannel, type WriterLocks } from '../../src/platform/single-writer';
import { aFixed, aType } from './data-fixtures';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Web Locks de mentira: um dono por nome, fila, `ifAvailable` e sinal. `delayMs` atrasa toda resposta (aparelho lento);
 * como no navegador, sinal abortado antes da entrega perde o lock mesmo que ele esteja livre.
 */
function fakeLocks(delayMs = 0): WriterLocks & { release(name: string): void } {
  const held = new Set<string>();
  const queue: { name: string; grant: () => void }[] = [];
  return {
    request: (name, { signal, ifAvailable }, callback) =>
      new Promise((resolve, reject) => {
        const grant = () => {
          held.add(name);
          void callback({ name }).then(resolve);
        };
        signal?.addEventListener('abort', () => reject(new Error('AbortError')));
        setTimeout(() => {
          if (signal?.aborted) return;
          if (!held.has(name)) grant();
          else if (ifAvailable) void callback(null).then(resolve);
          else queue.push({ name, grant: () => void (signal?.aborted || grant()) });
        }, delayMs);
      }),
    release: (name) => {
      held.delete(name);
      const next = queue.findIndex((q) => q.name === name);
      if (next >= 0) queue.splice(next, 1)[0]!.grant();
    },
  };
}

/** Canais de mentira ligados entre si: cada um recebe o que os outros mandam. */
function fakeChannels(): () => WriterChannel {
  const all: WriterChannel[] = [];
  return () => {
    const channel: WriterChannel = {
      onmessage: null,
      postMessage: (message) => all.filter((c) => c !== channel).forEach((c) => queueMicrotask(() => c.onmessage?.({ data: message }))),
    };
    all.push(channel);
    return channel;
  };
}

describe('RN-75: escritor único', () => {
  it('com Web Locks, só o primeiro grava; o segundo não fica esperando', async () => {
    const options = { lockName: 'x', locks: fakeLocks(), openChannel: undefined, waitMs: 5 };
    expect(await claimWriter(options)).toBe(true);
    expect(await claimWriter(options)).toBe(false);
  });

  it('lock lento não vira "outra aba": a aba única grava', async () => {
    expect(await claimWriter({ lockName: 'x', locks: fakeLocks(30), openChannel: undefined, waitMs: 5 })).toBe(true);
  });

  it('com Web Locks lentos, a segunda aba continua somente leitura', async () => {
    const options = { lockName: 'x', locks: fakeLocks(30), openChannel: undefined, waitMs: 5 };
    expect(await claimWriter(options)).toBe(true);
    expect(await claimWriter(options)).toBe(false);
  });

  it('recarregamento: o lock solto durante a espera, ou logo depois dela, é da nova página', async () => {
    // Relógio falso: com o real, a ordem entre a soltura e a resposta do lock dependia da precisão dos temporizadores.
    // Respostas levam 20 ms. 2º caso: a espera acaba em 25 ms, o lock é solto em 35 e a nova pergunta responde em 45.
    vi.useFakeTimers();
    try {
      for (const [releaseAt, waitMs] of [[30, 200], [35, 5]] as const) {
        const locks = fakeLocks(20);
        const options = { lockName: 'x', locks, openChannel: undefined, waitMs };
        const first = claimWriter(options);
        await vi.advanceTimersByTimeAsync(20);
        expect(await first).toBe(true);
        const reloaded = claimWriter(options);
        await vi.advanceTimersByTimeAsync(releaseAt);
        locks.release('x');
        await vi.advanceTimersByTimeAsync(20);
        expect(await reloaded).toBe(true);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('a somente leitura não fica na fila: fechada a primeira, quem recarrega grava', async () => {
    const locks = fakeLocks();
    const options = { lockName: 'x', locks, openChannel: undefined, waitMs: 5 };
    await claimWriter(options);
    expect(await claimWriter(options)).toBe(false);
    locks.release('x');
    expect(await claimWriter(options)).toBe(true);
  });

  it('recusa que não é o fim da espera não deixa o app sem gravar', async () => {
    const locks: WriterLocks = { request: () => Promise.reject(new Error('SecurityError')) };
    expect(await claimWriter({ lockName: 'x', locks, openChannel: undefined })).toBe(true);
  });

  it('sem Web Locks, o canal diz se já há quem grave', async () => {
    const options = { lockName: 'x', locks: undefined, openChannel: fakeChannels(), waitMs: 5 };
    expect(await claimWriter(options)).toBe(true);
    expect(await claimWriter(options)).toBe(false);
  });
});

async function open(factory: IDBFactory, hooks?: DbHooks): Promise<DataDb> {
  const r = await openDb(factory, hooks);
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
}

const save = (db: DataDb) =>
  runTransaction(db, ['types', 'fixed'], 'readwrite', async (tx) => {
    for (const counter of ['type', 'fixed'] as const) {
      const moved = await tx.advanceCounter(counter, 1);
      if (!moved.ok) return moved;
    }
    const type = await tx.put('types', aType());
    return type.ok ? tx.put('fixed', aFixed()) : type;
  });

describe('ganchos da conexão', () => {
  it('RN-75: aba somente leitura não grava nada e continua lendo', async () => {
    const afterWrite = vi.fn();
    const db = await open(new IDBFactory(), { canWrite: () => false, afterWrite });
    const run = vi.fn(async () => err({ code: 'NOT_FOUND' as const }));
    expect(await runTransaction(db, ['types'], 'readwrite', run)).toEqual(err({ code: 'READ_ONLY' }));
    expect(run).not.toHaveBeenCalled();
    expect(afterWrite).not.toHaveBeenCalled();
    expect((await runTransaction(db, ['types'], 'readonly', (tx) => tx.count('types'))).ok).toBe(true);
  });

  it('RN-76: dados continuam ao fechar e reabrir o banco', async () => {
    const factory = new IDBFactory();
    const db = await open(factory);
    await runTransaction(db, [], 'readwrite', (tx) => tx.putDevice({ persist: 'denied' }));
    db.close();
    const again = await open(factory);
    expect(await runTransaction(again, [], 'readonly', (tx) => tx.device())).toEqual({ ok: true, value: { persist: 'denied' } });
  });

  it('kv/device recusa chave ou valor fora do esquema', async () => {
    const db = await open(new IDBFactory());
    for (const bad of [{ persist: 'sim' }, { outra: 1 }]) {
      const r = await runTransaction(db, [], 'readwrite', (tx) => tx.putDevice(bad as never));
      expect(!r.ok && r.error.code).toBe('INVALID_RECORD');
    }
  });
});

describe('estado do armazenamento', () => {
  const persist = vi.fn(async () => false);
  beforeEach(() => {
    vi.resetModules();
    persist.mockClear();
    vi.stubGlobal('navigator', { storage: { persist } });
    vi.stubGlobal('BroadcastChannel', undefined);
  });
  afterEach(() => void vi.unstubAllGlobals());

  it('SEC-32: persist() só depois de um item gravado, uma vez, e o resultado fica guardado', async () => {
    const { STORAGE_HOOKS, loadPersistResult } = await import('../../src/app/storage-status');
    const db = await open(new IDBFactory(), STORAGE_HOOKS);
    await runTransaction(db, [], 'readwrite', (tx) => tx.putUsage({ phrasesTotal: 0, phrasesUnderstood: 0 }));
    await new Promise((r) => setTimeout(r, 20));
    expect(persist).not.toHaveBeenCalled();
    expect(await loadPersistResult(db)).toEqual({ ok: true, value: null });

    expect((await save(db)).ok).toBe(true);
    await vi.waitFor(async () => expect(await loadPersistResult(db)).toEqual({ ok: true, value: 'denied' }));
    await save(db);
    await new Promise((r) => setTimeout(r, 20));
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('falta de espaço marca o estado; a próxima gravação que entra o limpa', async () => {
    const { STORAGE_HOOKS, getStorageStatus, subscribeStorageStatus } = await import('../../src/app/storage-status');
    const db = await open(new IDBFactory(), STORAGE_HOOKS);
    const seen = vi.fn();
    subscribeStorageStatus(seen);
    STORAGE_HOOKS.afterWrite(db, { code: 'STORAGE_FULL' });
    expect(getStorageStatus().full).toBe(true);
    STORAGE_HOOKS.afterWrite(db, { code: 'INVALID_RECORD' });
    expect(getStorageStatus().full).toBe(true);
    STORAGE_HOOKS.afterWrite(db, null);
    expect(getStorageStatus().full).toBe(false);
    expect(seen).toHaveBeenCalledTimes(2);
  });
});
