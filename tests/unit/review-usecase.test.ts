// Caso de uso "confirmar revisão" com fake-indexeddb (T-024; RN-75, RF-05, RF-17, D-25, RN-73).
// Critério de T-016 (desfazer não é retrofit): `inverse` e `adjustDelta` presentes; o inverso restaura o estado exato.
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmReview, createStore, ReviewUseCaseError, restoreItems } from '../../src/app';
import type { ItemsState, ReviewedItem, Store } from '../../src/app';
import { openDb } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import { loadItemsState, seedInitialTypes } from '../../src/persistence/repositories';
import { createFakeClock } from '../../src/platform/clock';
import type { FakeClock } from '../../src/platform/clock';
import { T0 } from './data-fixtures';

let db: DataDb;
let clock: FakeClock;
let store: Store<ItemsState>;
let deps: { db: DataDb; clock: FakeClock };

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}

const fixed = (over: Partial<Extract<ReviewedItem, { kind: 'fixed' }>> = {}): ReviewedItem => ({
  kind: 'fixed', title: 'Expediente', typeId: 1, days: [0, 1, 2, 3, 4], start: 540, end: 1080, ...over,
});
const activity = (over: Partial<Extract<ReviewedItem, { kind: 'activity' }>> = {}): ReviewedItem => ({
  kind: 'activity', title: 'Academia', typeId: 3, sessions: 3, sessionMinutes: 60, priority: 'media', window: null, windowStrict: false, ...over,
});
const eight = (): ReviewedItem[] => [
  fixed({ title: 'F1' }), fixed({ title: 'Plantão', days: [6], start: 1320, end: 360 }), fixed({ title: 'F3', days: [5] }),
  activity({ title: 'A1' }), activity({ title: 'A2', priority: 'alta' }), activity({ title: 'A3', window: { start: 1080, end: 1320 }, windowStrict: true }),
  activity({ title: 'A4' }), activity({ title: 'A5' }),
]; // 8 itens, 9 registros (o plantão vira par)

const rejection = async (p: Promise<unknown>): Promise<ReviewUseCaseError> => {
  try {
    await p;
  } catch (e) {
    if (e instanceof ReviewUseCaseError) return e;
    throw e;
  }
  throw new Error('era para rejeitar');
};

beforeEach(async () => {
  const opened = await openDb(new IDBFactory());
  if (!opened.ok) throw new Error('abrir falhou');
  db = opened.value;
  clock = createFakeClock(T0);
  await must(seedInitialTypes(db, T0));
  store = createStore(await must(loadItemsState(db)));
  deps = { db, clock };
});
afterEach(() => vi.restoreAllMocks());

describe('confirmar revisão', () => {
  it('RN-75a e RF-05: nada é gravado antes de confirmar; confirmar 8 itens grava tudo, com par noturno em dois registros', async () => {
    const useCase = confirmReview(deps, eight()); // montar o caso de uso não grava
    expect(await must(loadItemsState(db))).toEqual({ fixed: [], activities: [] });
    expect(useCase.adjustDelta).toBe(0);
    const state = await store.execute(useCase).then(() => store.getState());
    expect(state.fixed.map((f) => [f.id, f.title, f.pairId])).toEqual([[1, 'F1', null], [2, 'Plantão', 2], [3, 'Plantão', 2], [4, 'F3', null]]);
    expect(state.activities.map((a) => a.title)).toEqual(['A1', 'A2', 'A3', 'A4', 'A5']);
    expect(await must(loadItemsState(db))).toEqual(state);
  });

  it('RF-17: confirmar 8 itens é 1 passo; o inverso devolve o estado exato, sem reutilizar IDs, e o inverso do inverso refaz', async () => {
    await store.execute(confirmReview(deps, [fixed({ title: 'Antes' }), activity({ title: 'Antiga' })]));
    const before = await must(loadItemsState(db));
    clock.advance(500);
    const done = await store.execute(confirmReview(deps, eight()));
    expect(done.adjustDelta).toBe(0);
    expect(Object.is(done.inverse.adjustDelta, 0)).toBe(true); // 0 - 0, nunca -0
    const after = await must(loadItemsState(db));
    expect(after.fixed.length + after.activities.length).toBe(before.fixed.length + before.activities.length + 9);
    const undone = await store.execute(done.inverse); // um único passo desfaz o lote inteiro
    expect(await must(loadItemsState(db))).toEqual(before);
    expect(store.getState()).toEqual(before);
    const redo = await store.execute(undone.inverse);
    expect(redo.inverse.adjustDelta).toBe(0);
    expect(await must(loadItemsState(db))).toEqual(after);
    await store.execute(done.inverse);
    clock.advance(10);
    await store.execute(confirmReview(deps, [fixed({ title: 'Novo' })]));
    const next = (await must(loadItemsState(db))).fixed.at(-1)!;
    expect(next.id).toBe(after.fixed.at(-1)!.id + 1); // IDs do lote desfeito não voltam
  });

  it('RN-75a: falha na 3ª gravação não deixa gravação parcial (fake-indexeddb) e o banco segue consistente', async () => {
    let writes = 0;
    const original = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<typeof original>) {
      if (this.name === 'fixed' || this.name === 'activities') {
        writes += 1;
        if (writes === 3) throw new DOMException('falha forçada', 'DataError');
      }
      return original.apply(this, args);
    });
    const e = await rejection(store.execute(confirmReview(deps, eight())));
    expect(writes).toBe(3);
    expect(e.error.code).toBe('TRANSACTION_FAILED');
    vi.restoreAllMocks();
    expect(await must(loadItemsState(db))).toEqual({ fixed: [], activities: [] });
    expect(store.getState()).toEqual({ fixed: [], activities: [] });
    await store.execute(confirmReview(deps, [fixed()])); // o banco continua utilizável e o contador não avançou
    expect((await must(loadItemsState(db))).fixed[0]!.id).toBe(1);
  });

  it('I-02 e RN-75a: typeId inexistente no 3º item aborta o lote inteiro com DANGLING_REF', async () => {
    const e = await rejection(store.execute(confirmReview(deps, [fixed(), activity(), activity({ typeId: 99 }), fixed({ title: 'Depois' })])));
    expect(e.error).toMatchObject({ code: 'INVALID_RECORD', issues: [{ code: 'DANGLING_REF', path: 'typeId' }] });
    expect(await must(loadItemsState(db))).toEqual({ fixed: [], activities: [] });
  });

  it('RN-73a: lote que estoura 60 fixos ou 40 atividades não grava nada (e o que cabe até o limite entra)', async () => {
    const fill = (n: number, kind: 'fixed' | 'activity'): ReviewedItem[] => Array.from({ length: n }, (_, i) => (kind === 'fixed' ? fixed({ title: `F${i}` }) : activity({ title: `A${i}` })));
    await store.execute(confirmReview(deps, fill(58, 'fixed')));
    const mid = await must(loadItemsState(db));
    const e1 = await rejection(store.execute(confirmReview(deps, [activity(), fixed({ title: 'a' }), fixed({ title: 'b' }), fixed({ title: 'c' })])));
    expect(e1.error).toMatchObject({ code: 'LIMIT_REACHED', store: 'fixed' });
    expect(await must(loadItemsState(db))).toEqual(mid);
    const e2 = await rejection(store.execute(confirmReview(deps, [fixed({ title: 'ok' }), fixed({ title: 'noturno', days: [1], start: 1320, end: 360 })])));
    expect(e2.error.code).toBe('LIMIT_REACHED'); // 59 + 2 registros do par > 60
    expect(await must(loadItemsState(db))).toEqual(mid);
    await store.execute(confirmReview(deps, fill(40, 'activity')));
    const full = await must(loadItemsState(db));
    expect(full.activities.length).toBe(40);
    const e3 = await rejection(store.execute(confirmReview(deps, [activity({ title: '41ª' })])));
    expect(e3.error).toMatchObject({ code: 'LIMIT_REACHED', store: 'activities' });
    expect(await must(loadItemsState(db))).toEqual(full);
  });

  it('RN-75a: item inválido (horário fora da grade) aborta o lote; lote vazio não muda nada', async () => {
    const e = await rejection(store.execute(confirmReview(deps, [activity(), fixed({ start: 541 })])));
    expect(e.error.code).toBe('INVALID_RECORD');
    expect(await must(loadItemsState(db))).toEqual({ fixed: [], activities: [] });
    await store.execute(confirmReview(deps, []));
    expect(await must(loadItemsState(db))).toEqual({ fixed: [], activities: [] });
  });

  it('RF-17: restoreItems recusa regravar item cujo tipo deixou de existir, sem mudar nada', async () => {
    const done = await store.execute(confirmReview(deps, [fixed()]));
    await store.execute(done.inverse);
    await new Promise<void>((resolve, reject) => {
      const tx = db.idb.transaction('types', 'readwrite');
      tx.objectStore('types').delete(1);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    const withItem = { fixed: [{ id: 1, title: 'x', typeId: 1, days: [0], start: 0, end: 60, pairId: null, createdAt: T0, updatedAt: T0 }], activities: [] } as ItemsState;
    const e = await rejection(Promise.resolve(restoreItems(deps, withItem).run(store.getState())));
    expect(e.error.issues).toEqual([{ code: 'DANGLING_REF', path: 'typeId' }]);
  });
});
