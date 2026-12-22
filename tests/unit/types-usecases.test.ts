// Tipos de rotina: repositório e casos de uso com fake-indexeddb (T-019; RN-12, RN-40..42, D-19, D-48, D-49, D-25, RF-17).
// Critério de T-016 (desfazer não é retrofit): cada caso de uso tem `inverse` e `adjustDelta`, e o inverso restaura o estado exato.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createStore,
  createTypeUseCase,
  removeTypeUseCase,
  renameType,
  restoreTypes,
  setTypeAppearance,
  setTypeWindows,
  TypeUseCaseError,
  updateTypeUseCase,
} from '../../src/app';
import type { Store } from '../../src/app';
import { openDb, runTransaction } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import { getSettings, loadTypesState, removeType, seedInitialTypes, setReminder } from '../../src/persistence/repositories';
import type { TypesState } from '../../src/persistence/repositories';
import { createFakeClock } from '../../src/platform/clock';
import type { FakeClock } from '../../src/platform/clock';
import { aFixed, anActivity, aTask, aType, aWeek, anItem, T0 } from './data-fixtures';

let db: DataDb;
let clock: FakeClock;
let store: Store<TypesState>;
let deps: { db: DataDb; clock: FakeClock };

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}

function rawPut(store: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.idb.transaction(store, 'readwrite');
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Fixo e atividade criados pelo repositório de dados (contadores coerentes). */
async function addItems(typeId: number): Promise<void> {
  await must(
    runTransaction(db, ['fixed', 'activities'], 'readwrite', async (tx) => {
      const f = await tx.create('fixed', (id) => aFixed({ id, title: `Fixo ${id}`, typeId }));
      if (!f.ok) return f;
      return tx.create('activities', (id) => anActivity({ id, title: `Atividade ${id}`, typeId }));
    }),
  );
}

async function boot(): Promise<void> {
  await must(seedInitialTypes(db, clock.nowSeconds()));
  store = createStore(await must(loadTypesState(db)));
  deps = { db, clock };
}

beforeEach(async () => {
  const opened = await openDb(new IDBFactory());
  if (!opened.ok) throw new Error('abrir falhou');
  db = opened.value;
  clock = createFakeClock(T0);
  await boot();
});

const typeId = (name: string): number => store.getState().types.find((t) => t.name === name)!.id;

describe('seed dos tipos iniciais (RN-40a, I-12)', () => {
  it('RN-40a: a primeira abertura grava os cinco tipos com IDs 1..5 e um único padrão; a segunda não muda nada', async () => {
    const first = store.getState();
    expect(first.types.map((t) => [t.id, t.name, t.isDefault])).toEqual([[1, 'Trabalho', false], [2, 'Estudos', false], [3, 'Treino', false], [4, 'Pessoal', false], [5, 'Outros', true]]);
    clock.advance(100);
    const again = await must(seedInitialTypes(db, clock.nowSeconds()));
    expect(again).toEqual(first);
  });

  it('I-12: tipos sem exatamente um padrão são lidos como INCONSISTENT_RECORD, sem apagar nada', async () => {
    await rawPut('types', aType({ id: 5, name: 'Outros', isDefault: false }));
    const r = await loadTypesState(db);
    expect(r).toMatchObject({ ok: false, error: { code: 'INCONSISTENT_RECORD', store: 'types' } });
    await rawPut('types', aType({ id: 5, name: 'Outros', isDefault: true }));
    expect((await loadTypesState(db)).ok).toBe(true);
  });
});

describe('criar tipo (RN-41, D-48)', () => {
  it('RN-41: cria, o estado da store reflete o banco e o inverso restaura o estado exato', async () => {
    const before = store.getState();
    clock.advance(10);
    const done = await store.execute(createTypeUseCase(deps, { name: 'Idiomas', colorId: 'blue', iconId: 'book-open' }));
    const created = store.getState().types.at(-1)!;
    expect(created).toMatchObject({ id: 6, name: 'Idiomas', isDefault: false, windows: [], createdAt: T0 + 10 });
    expect(store.getState()).toEqual(await must(loadTypesState(db)));
    await store.execute(done.inverse);
    expect(store.getState()).toEqual(before);
    expect(await must(loadTypesState(db))).toEqual(before);
  });

  it('RN-41: o ID de um tipo desfeito não é reutilizado (I-09)', async () => {
    const done = await store.execute(createTypeUseCase(deps, { name: 'Idiomas', colorId: 'blue', iconId: 'book-open' }));
    await store.execute(done.inverse);
    await store.execute(createTypeUseCase(deps, { name: 'Leitura', colorId: 'green', iconId: 'user' }));
    expect(store.getState().types.at(-1)).toMatchObject({ id: 7, name: 'Leitura' });
  });

  it('RN-41: o 11º tipo é recusado com LIMIT_REACHED, nada muda e a fila segue', async () => {
    for (let i = 0; i < 5; i += 1) await store.execute(createTypeUseCase(deps, { name: `Extra ${i}`, colorId: 'slate', iconId: 'shapes' }));
    expect(store.getState().types).toHaveLength(10);
    const before = store.getState();
    const failure = await store.execute(createTypeUseCase(deps, { name: 'Onze', colorId: 'slate', iconId: 'shapes' })).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(TypeUseCaseError);
    expect((failure as TypeUseCaseError).error).toMatchObject({ code: 'LIMIT_REACHED', details: { count: 10, max: 10 } });
    expect(store.getState()).toBe(before);
    expect(await must(loadTypesState(db))).toEqual(before);
    await store.execute(renameType(deps, 1, 'Emprego')); // a fila continua
    expect(store.getState().types[0]!.name).toBe('Emprego');
  });

  it('RN-41: nome duplicado sem diferenciar caixa, nome com 31 caracteres e vazio são recusados sem gravar', async () => {
    const before = await must(loadTypesState(db));
    for (const [name, code] of [['TREINO', 'DUPLICATE_NAME'], ['a'.repeat(31), 'INVALID_RECORD'], ['', 'INVALID_RECORD']] as const) {
      const failure = await store.execute(createTypeUseCase(deps, { name, colorId: 'blue', iconId: 'user' })).catch((e: unknown) => e);
      expect((failure as TypeUseCaseError).error.code).toBe(code);
    }
    expect(await must(loadTypesState(db))).toEqual(before);
  });

  it('RN-41: duas criações simultâneas passam pela fila e ficam com IDs 6 e 7', async () => {
    await Promise.all([
      store.execute(createTypeUseCase(deps, { name: 'A', colorId: 'blue', iconId: 'user' })),
      store.execute(createTypeUseCase(deps, { name: 'B', colorId: 'blue', iconId: 'user' })),
    ]);
    expect(store.getState().types.slice(-2).map((t) => [t.id, t.name])).toEqual([[6, 'A'], [7, 'B']]);
  });
});

describe('editar tipo (RN-41, RN-12a)', () => {
  it('RN-41: renomear, recolorir e trocar o ícone gravam e o inverso restaura o estado exato', async () => {
    const before = store.getState();
    clock.advance(5);
    const a = await store.execute(renameType(deps, 3, 'Academia'));
    const b = await store.execute(setTypeAppearance(deps, 3, 'orange', 'user'));
    expect(store.getState().types.find((t) => t.id === 3)).toMatchObject({ name: 'Academia', colorId: 'orange', iconId: 'user', updatedAt: T0 + 5 });
    await store.execute(b.inverse);
    await store.execute(a.inverse);
    expect(store.getState()).toEqual(before);
    expect(await must(loadTypesState(db))).toEqual(before);
  });

  it('RN-12a: editar as janelas grava e o inverso devolve as janelas padrão; janela inválida não grava', async () => {
    const before = store.getState();
    clock.advance(5);
    const done = await store.execute(setTypeWindows(deps, 3, [{ start: 300, end: 420 }]));
    expect(store.getState().types.find((t) => t.id === 3)!.windows).toEqual([{ start: 300, end: 420 }]);
    await store.execute(done.inverse);
    expect(store.getState()).toEqual(before);
    const failure = await store.execute(setTypeWindows(deps, 3, [{ start: 420, end: 300 }])).catch((e: unknown) => e);
    expect((failure as TypeUseCaseError).error).toMatchObject({ code: 'INVALID_RECORD', issues: [{ code: 'BAD_WINDOWS' }] });
    expect(await must(loadTypesState(db))).toEqual(before);
  });

  it('RN-41: editar tipo inexistente dá NOT_FOUND; "Outros" pode ser renomeado e segue protegido', async () => {
    const failure = await store.execute(updateTypeUseCase(deps, 99, { name: 'X' })).catch((e: unknown) => e);
    expect((failure as TypeUseCaseError).error.code).toBe('NOT_FOUND');
    await store.execute(renameType(deps, 5, 'Diversos'));
    expect(store.getState().types.find((t) => t.id === 5)).toMatchObject({ name: 'Diversos', isDefault: true });
  });
});

describe('remover tipo (RN-42a, D-49)', () => {
  it('RN-42a: em uso, reatribui fixos e atividades ao destino, tira o lembrete do removido e o inverso restaura o estado exato', async () => {
    await addItems(3);
    await addItems(1);
    await must(setReminder(db, { typeId: 3, enabled: false, intervalMin: 45 }));
    await must(setReminder(db, { typeId: 5, enabled: true, intervalMin: 60 }));
    store = createStore(await must(loadTypesState(db)));
    const before = store.getState();
    expect(before.reminders).toHaveLength(2);
    clock.advance(20);

    const done = await store.execute(removeTypeUseCase(deps, 3, 5));
    const after = store.getState();
    expect(after.types.map((t) => t.id)).toEqual([1, 2, 4, 5]);
    expect(after.fixed.map((f) => [f.id, f.typeId])).toEqual([[1, 5], [2, 1]]);
    expect(after.activities.map((a) => [a.id, a.typeId])).toEqual([[1, 5], [2, 1]]);
    expect(after.fixed[0]!.updatedAt).toBe(T0 + 20);
    expect(after.fixed[1]).toEqual(before.fixed[1]); // o fixo de outro tipo não é tocado
    expect(after.reminders).toEqual([{ typeId: 5, enabled: true, intervalMin: 60 }]);
    expect((await must(getSettings(db))).reminders).toEqual(after.reminders);
    expect(after).toEqual(await must(loadTypesState(db)));

    await store.execute(done.inverse);
    expect(store.getState()).toEqual(before);
    expect(await must(loadTypesState(db))).toEqual(before);

    // refazer: o inverso do inverso volta ao estado removido
    const redo = await store.execute(restoreTypes(deps, after));
    expect(store.getState()).toEqual(after);
    await store.execute(redo.inverse);
    expect(store.getState()).toEqual(before);
  });

  it('RN-42a: tarefas do tipo removido também vão ao destino (tarefa sem tipo fica como está) e o inverso as restaura com os carimbos', async () => {
    await must(
      runTransaction(db, ['tasks'], 'readwrite', async (tx) => {
        const a = await tx.create('tasks', (id) => aTask({ id, typeId: 3 }));
        if (!a.ok) return a;
        const b = await tx.create('tasks', (id) => aTask({ id, typeId: null }));
        if (!b.ok) return b;
        return tx.create('tasks', (id) => aTask({ id, typeId: 1 }));
      }),
    );
    store = createStore(await must(loadTypesState(db)));
    const before = store.getState();
    clock.advance(30);

    const done = await store.execute(removeTypeUseCase(deps, 3, 5)); // só tarefa usa o tipo: já conta como uso
    const after = store.getState();
    expect(after.tasks.map((t) => [t.id, t.typeId])).toEqual([[1, 5], [2, null], [3, 1]]);
    expect(after.tasks[0]!.updatedAt).toBe(T0 + 30);
    expect(after.tasks[1]).toEqual(before.tasks[1]);
    expect(after.tasks[2]).toEqual(before.tasks[2]);
    expect(after).toEqual(await must(loadTypesState(db)));

    await store.execute(done.inverse);
    expect(store.getState()).toEqual(before);
    expect(await must(loadTypesState(db))).toEqual(before);

    const failure = await store.execute(removeTypeUseCase(deps, 3)).catch((e: unknown) => e);
    expect((failure as TypeUseCaseError).error.code).toBe('DESTINATION_REQUIRED');
  });

  it('RN-42a: com o relógio atrás do carimbo do item, a remoção não falha e o updatedAt não diminui (I-13)', async () => {
    await must(
      runTransaction(db, ['fixed', 'tasks'], 'readwrite', async (tx) => {
        const f = await tx.create('fixed', (id) => aFixed({ id, typeId: 3, createdAt: T0 + 500, updatedAt: T0 + 500 }));
        if (!f.ok) return f;
        return tx.create('tasks', (id) => aTask({ id, typeId: 3, createdAt: T0 + 600, updatedAt: T0 + 600 }));
      }),
    );
    store = createStore(await must(loadTypesState(db)));
    const result = await removeType(db, 3, 5, T0 + 10); // agora (T0 + 10) < carimbos dos itens
    expect(result.ok).toBe(true);
    const state = await must(loadTypesState(db));
    expect(state.fixed[0]).toMatchObject({ typeId: 5, updatedAt: T0 + 500 });
    expect(state.tasks[0]).toMatchObject({ typeId: 5, updatedAt: T0 + 600 });
  });

  it('RN-42a: remover tipo em uso sem destino dá DESTINATION_REQUIRED e nada muda', async () => {
    await addItems(3);
    store = createStore(await must(loadTypesState(db)));
    const before = store.getState();
    const failure = await store.execute(removeTypeUseCase(deps, 3)).catch((e: unknown) => e);
    expect((failure as TypeUseCaseError).error.code).toBe('DESTINATION_REQUIRED');
    expect(await must(loadTypesState(db))).toEqual(before);
  });

  it('RN-42a: sem uso remove sem destino; só atividade também conta como uso', async () => {
    const before = store.getState();
    const done = await store.execute(removeTypeUseCase(deps, 4));
    expect(store.getState().types.map((t) => t.id)).toEqual([1, 2, 3, 5]);
    await store.execute(done.inverse);
    expect(store.getState()).toEqual(before);
    await must(runTransaction(db, ['activities'], 'readwrite', (tx) => tx.create('activities', (id) => anActivity({ id, typeId: 4 }))));
    store = createStore(await must(loadTypesState(db)));
    const failure = await store.execute(removeTypeUseCase(deps, 4)).catch((e: unknown) => e);
    expect((failure as TypeUseCaseError).error.code).toBe('DESTINATION_REQUIRED');
  });

  it('RN-42a: "Outros" não é removido; destino inexistente ou igual ao removido é recusado', async () => {
    const before = await must(loadTypesState(db));
    const codes: string[] = [];
    for (const uc of [removeTypeUseCase(deps, 5, 1), removeTypeUseCase(deps, 3, 3), removeTypeUseCase(deps, 3, 99), removeTypeUseCase(deps, 99, 1)]) {
      const failure = await store.execute(uc).catch((e: unknown) => e);
      codes.push((failure as TypeUseCaseError).error.code);
    }
    expect(codes).toEqual(['DEFAULT_TYPE_PROTECTED', 'DESTINATION_INVALID', 'DESTINATION_INVALID', 'NOT_FOUND']);
    expect(await must(loadTypesState(db))).toEqual(before);
  });

  it('RN-42a: referência em subrotina (T-050) recusa a remoção e nada muda; cópia de semana é reatribuída (T-029, D-49)', async () => {
    const before = await must(loadTypesState(db));
    await must(runTransaction(db, ['subroutine_items'], 'readwrite', (tx) => tx.create('subroutine_items', (id) => anItem({ id, typeId: 3 }))));
    expect(await removeType(db, 3, 5, T0 + 1)).toMatchObject({ ok: false, error: { code: 'TYPE_REFERENCED', store: 'subroutine_items' } });
    await must(runTransaction(db, ['subroutine_items'], 'readwrite', (tx) => tx.delete('subroutine_items', 1)));

    await must(
      runTransaction(db, ['fixed', 'weeks'], 'readwrite', async (tx) => {
        const f = await tx.create('fixed', (id) => aFixed({ id, typeId: 1 }));
        const s = await tx.nextId('session');
        if (!f.ok) return f;
        if (!s.ok) return s;
        return tx.put('weeks', aWeek({ suppressed: [], fixedCopy: [{ id: 1, title: 'Expediente', typeId: 3, days: [0], start: 540, end: 600, pairId: null }], sessions: [] }));
      }),
    );
    // só a cópia da semana usa o tipo: conta como "em uso" (exige destino)
    expect(await removeType(db, 3, undefined, T0 + 1)).toMatchObject({ ok: false, error: { code: 'DESTINATION_REQUIRED' } });
    expect((await removeType(db, 3, 5, T0 + 1)).ok).toBe(true);
    const week = await must(runTransaction(db, ['weeks'], 'readonly', (tx) => tx.get('weeks', '2026-12-21')));
    expect(week!.fixedCopy.map((c) => c.typeId)).toEqual([5]);
    const state = await must(loadTypesState(db));
    expect(state.types).toEqual(before.types.filter((t) => t.id !== 3));
    expect(state.fixed.every((f) => f.typeId === 1)).toBe(true);
  });

  it('RN-42a: registro corrompido impede a remoção (INCONSISTENT_RECORD) e nada é reatribuído nem apagado', async () => {
    await addItems(3);
    // atividade corrompida (título vazio) faz a leitura devolver INCONSISTENT_RECORD: nada pode mudar
    await rawPut('activities', { ...anActivity({ id: 1, typeId: 3 }), title: '' });
    const failure = await removeType(db, 3, 5, T0 + 1);
    expect(failure).toMatchObject({ ok: false, error: { code: 'INCONSISTENT_RECORD' } });
    const types = await must(runTransaction(db, ['types'], 'readonly', (tx) => tx.getAll('types')));
    expect(types.map((t) => t.id)).toEqual([1, 2, 3, 4, 5]);
    const fixed = await must(runTransaction(db, ['fixed'], 'readonly', (tx) => tx.getAll('fixed')));
    expect(fixed[0]!.typeId).toBe(3);
  });
});

describe('adjustDelta e inverso (D-25, RF-17)', () => {
  it('todo caso de uso de tipos tem adjustDelta 0 e o inverso devolve 0 (nunca -0)', async () => {
    const useCases = [
      createTypeUseCase(deps, { name: 'A', colorId: 'blue', iconId: 'user' }),
      updateTypeUseCase(deps, 1, { name: 'B' }),
      renameType(deps, 1, 'C'),
      setTypeWindows(deps, 1, []),
      setTypeAppearance(deps, 1, 'blue', 'user'),
      removeTypeUseCase(deps, 3, 5),
    ];
    for (const uc of useCases) {
      expect(Object.is(uc.adjustDelta, 0)).toBe(true);
      const inverse = uc.inverse(store.getState());
      expect(Object.is(inverse.adjustDelta, 0)).toBe(true);
      expect(Object.is(inverse.inverse(store.getState()).adjustDelta, 0)).toBe(true);
    }
  });

  it('o erro do caso de uso carrega só o código, sem dado do registro', async () => {
    const failure = await store.execute(renameType(deps, 3, 'Estudos')).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(TypeUseCaseError);
    expect(JSON.stringify((failure as TypeUseCaseError).error)).not.toContain('Estudos');
  });
});
