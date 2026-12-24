// Subrotina: casos de uso e persistência com fake-indexeddb (T-050; RF-25, RN-77, RN-78, RN-83, D-49, RF-17).
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addSubroutineItemUseCase,
  createStore,
  createTypeUseCase,
  loadSubroutine,
  removeSubroutineItemUseCase,
  removeTypeUseCase,
  reorderSubroutineItemUseCase,
  setSubroutineItemDoneUseCase,
  SubroutineUseCaseError,
  TypeUseCaseError,
  updateSubroutineItemUseCase,
} from '../../src/app';
import type { Store } from '../../src/app';
import type { ChecklistItem } from '../../src/domain';
import { openDb } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import { loadTypesState, loadTypesUsage, seedInitialTypes } from '../../src/persistence/repositories/types-repository';
import { createFakeClock } from '../../src/platform/clock';
import type { FakeClock } from '../../src/platform/clock';
import { T0 } from './data-fixtures';

type Items = readonly ChecklistItem[];

let factory: IDBFactory;
let db: DataDb;
let clock: FakeClock;
let store: Store<Items>;
let deps: { db: DataDb; clock: FakeClock };

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}

const add = async (typeId: number, ...texts: string[]): Promise<void> => {
  for (const text of texts) await store.execute(addSubroutineItemUseCase(deps, typeId, text));
};
const fill = (typeId: number, n: number): Promise<void> => add(typeId, ...Array.from({ length: n }, (_, i) => `Item ${i + 1}`));
const stored = (): Promise<Items> => must(loadSubroutine(db));
const view = async (typeId: number): Promise<string[]> =>
  (await stored()).filter((i) => i.typeId === typeId).map((i) => `${i.position}:${i.text}${i.done ? ':feito' : ''}`);
const idOf = (text: string): number => store.getState().find((i) => i.text === text)!.id;
const failure = async (work: Promise<unknown>): Promise<SubroutineUseCaseError> => {
  const e = await work.then(() => undefined, (x: unknown) => x);
  expect(e).toBeInstanceOf(SubroutineUseCaseError);
  return e as SubroutineUseCaseError;
};

beforeEach(async () => {
  factory = new IDBFactory();
  db = await must(openDb(factory));
  clock = createFakeClock(T0);
  deps = { db, clock };
  await must(seedInitialTypes(db, T0));
  store = createStore<Items>([]);
});

describe('subrotina (RF-25)', () => {
  it('adiciona ao fim, marca, desmarca, edita, reordena e remove renumerando 1..n', async () => {
    await add(1, 'a', '  b \n c ', 'd');
    expect(await view(1)).toEqual(['1:a', '2:b c', '3:d']);
    await store.execute(setSubroutineItemDoneUseCase(deps, idOf('a'), true));
    expect(await view(1)).toEqual(['1:a:feito', '2:b c', '3:d']);
    await store.execute(setSubroutineItemDoneUseCase(deps, idOf('a'), false));
    await store.execute(updateSubroutineItemUseCase(deps, idOf('d'), 'mandar email para xpo'));
    await store.execute(reorderSubroutineItemUseCase(deps, idOf('mandar email para xpo'), 1));
    expect(await view(1)).toEqual(['1:a', '2:mandar email para xpo', '3:b c']);
    await store.execute(reorderSubroutineItemUseCase(deps, idOf('a'), -1)); // fora da lista: nada muda
    await store.execute(removeSubroutineItemUseCase(deps, idOf('a')));
    expect(await view(1)).toEqual(['1:mandar email para xpo', '2:b c']);
    expect(store.getState()).toEqual(await stored());
  });

  it('RN-78: arrastar por várias posições é um passo só, e desfazer devolve a ordem (T-103)', async () => {
    await add(1, 'a', 'b', 'c', 'd');
    const done = await store.execute(reorderSubroutineItemUseCase(deps, idOf('d'), 0));
    expect(await view(1)).toEqual(['1:d', '2:a', '3:b', '4:c']);
    await store.execute(done.inverse);
    expect(await view(1)).toEqual(['1:a', '2:b', '3:c', '4:d']);
  });

  it('RN-77a: texto vazio, só invisível ou de 81 caracteres dá erro no campo "text" e nada é gravado', async () => {
    await add(1, 'x'.repeat(80));
    const before = await stored();
    for (const text of ['', '   ', '\u200B', 'x'.repeat(81)]) {
      for (const useCase of [addSubroutineItemUseCase(deps, 1, text), updateSubroutineItemUseCase(deps, before[0]!.id, text)]) {
        const e = await failure(store.execute(useCase));
        expect(e.code).toBe('INVALID');
        expect(e.error?.issues).toEqual([{ code: 'OUT_OF_RANGE', path: 'text' }]);
      }
    }
    expect(await stored()).toEqual(before);
  });

  it('RN-77b: o 31º item do tipo é recusado; outro tipo continua aceitando', async () => {
    await fill(1, 30);
    const before = await stored();
    const e = await failure(store.execute(addSubroutineItemUseCase(deps, 1, 'trinta e um')));
    expect(e.code).toBe('LIMIT');
    expect(e.error?.details).toEqual({ count: 30, adding: 1, max: 30 });
    expect(await stored()).toEqual(before);
    await add(2, 'cabe');
    expect(await view(2)).toEqual(['1:cabe']);
  });

  it('I-08: desfazer "adicionar" fora de ordem não deixa lacuna (recusa)', async () => {
    const first = await store.execute(addSubroutineItemUseCase(deps, 1, 'a'));
    await add(1, 'b');
    expect((await failure(store.execute(first.inverse))).code).toBe('CHANGED');
    expect(await view(1)).toEqual(['1:a', '2:b']);
  });

  it('tipo inexistente e item inexistente são recusados', async () => {
    const missing = await failure(store.execute(addSubroutineItemUseCase(deps, 99, 'a')));
    expect(missing.code).toBe('TYPE_NOT_FOUND');
    expect(missing.error?.issues).toEqual([{ code: 'DANGLING_REF', path: 'typeId' }]);
    expect((await failure(store.execute(removeSubroutineItemUseCase(deps, 99)))).code).toBe('NOT_FOUND');
    expect(await stored()).toEqual([]);
  });

  it('RN-78a: estado e ordem sobrevivem a reabrir o banco na semana seguinte', async () => {
    await add(1, 'a', 'b');
    await store.execute(reorderSubroutineItemUseCase(deps, idOf('b'), 0));
    await store.execute(setSubroutineItemDoneUseCase(deps, idOf('b'), true));
    const before = await stored();
    db.close();
    clock.advance(8 * 86_400);
    db = await must(openDb(factory));
    expect(await stored()).toEqual(before);
    expect(await view(1)).toEqual(['1:b:feito', '2:a']);
  });

  it('RN-83: o item gravado só tem texto, posição e feito (sem duração nem cronômetro)', async () => {
    await add(1, 'a');
    expect(Object.keys((await stored())[0]!).sort()).toEqual(['createdAt', 'done', 'id', 'position', 'text', 'typeId', 'updatedAt']);
  });

  it('RF-17: o inverso de cada ação restaura o estado anterior, e o inverso do inverso refaz', async () => {
    await add(1, 'a', 'b', 'c');
    const cases = [
      () => addSubroutineItemUseCase(deps, 1, 'd'),
      () => updateSubroutineItemUseCase(deps, idOf('b'), 'z'),
      () => setSubroutineItemDoneUseCase(deps, idOf('c'), true),
      () => reorderSubroutineItemUseCase(deps, idOf('a'), 2),
      () => removeSubroutineItemUseCase(deps, idOf('a')),
    ];
    for (const make of cases) {
      clock.advance(1);
      const before = await stored();
      const done = await store.execute(make());
      const after = await stored();
      expect(after).not.toEqual(before);
      const undone = await store.execute(done.inverse);
      expect(await stored()).toEqual(before);
      await store.execute(undone.inverse);
      expect(await stored()).toEqual(after);
    }
  });

  it('RF-17: o inverso recusa se o item mudou depois ou se repor passaria de 30', async () => {
    await fill(1, 30);
    const removed = await store.execute(removeSubroutineItemUseCase(deps, idOf('Item 30')));
    await add(1, 'novo');
    expect((await failure(store.execute(removed.inverse))).code).toBe('CHANGED');
    const marked = await store.execute(setSubroutineItemDoneUseCase(deps, idOf('novo'), true));
    await store.execute(updateSubroutineItemUseCase(deps, idOf('novo'), 'outro'));
    expect((await failure(store.execute(marked.inverse))).code).toBe('CHANGED');
    expect((await stored()).length).toBe(30);
  });
});

describe('remover tipo com subrotina (D-49)', () => {
  const types = async () => createStore(await must(loadTypesState(db)));

  it('item de subrotina deixa o tipo em uso e exige destino', async () => {
    await add(3, 'a');
    expect([...(await must(loadTypesUsage(db))).used]).toEqual([3]);
    const e = await (await types()).execute(removeTypeUseCase(deps, 3)).catch((x: unknown) => x);
    expect((e as TypeUseCaseError).error.code).toBe('DESTINATION_REQUIRED');
  });

  it('RN-78b: os itens vão para o fim do destino, na mesma ordem e com o mesmo estado; o desfazer volta', async () => {
    await add(5, 'x');
    await add(3, 'a', 'b');
    await store.execute(setSubroutineItemDoneUseCase(deps, idOf('b'), true));
    const before = await stored();
    const typeStore = await types();
    const removed = await typeStore.execute(removeTypeUseCase(deps, 3, 5));
    expect(await view(5)).toEqual(['1:x', '2:a', '3:b:feito']);
    expect(await view(3)).toEqual([]);
    await typeStore.execute(removed.inverse);
    expect(await stored()).toEqual(before);
  });

  it('RF-17: o desfazer usa os itens movidos na remoção, não o retrato antigo da store de tipos; refazer volta', async () => {
    await add(5, 'x');
    await add(3, 'a', 'b');
    const typeStore = await types(); // retrato anterior às mudanças abaixo
    await store.execute(reorderSubroutineItemUseCase(deps, idOf('b'), 0));
    await add(3, 'c');
    const removed = await typeStore.execute(removeTypeUseCase(deps, 3, 5));
    const after = await stored();
    const undone = await typeStore.execute(removed.inverse);
    expect(await view(3)).toEqual(['1:b', '2:a', '3:c']);
    expect(await view(5)).toEqual(['1:x']);
    const redone = await typeStore.execute(undone.inverse);
    expect(await stored()).toEqual(after);
    await typeStore.execute(redone.inverse);
    expect(await view(3)).toEqual(['1:b', '2:a', '3:c']);
  });

  it('I-08: mexer no destino antes de desfazer não duplica posição', async () => {
    await add(5, 'x');
    await add(3, 'a', 'b');
    const typeStore = await types();
    const removed = await typeStore.execute(removeTypeUseCase(deps, 3, 5));
    await add(5, 'y');
    await store.execute(reorderSubroutineItemUseCase(deps, idOf('y'), 0));
    await typeStore.execute(removed.inverse);
    expect(await view(3)).toEqual(['1:a', '2:b']);
    expect(await view(5)).toEqual(['1:y', '2:x']);
  });

  it('I-02: desfazer "criar tipo" ou refazer a remoção com item no tipo é recusado e nada muda', async () => {
    const typeStore = await types();
    const created = await typeStore.execute(createTypeUseCase(deps, { name: 'Novo', colorId: 'blue', iconId: 'user' }));
    const newId = typeStore.getState().types.at(-1)!.id;
    await add(newId, 'a');
    const state = await must(loadTypesState(db));
    const e = await typeStore.execute(created.inverse).catch((x: unknown) => x);
    expect((e as TypeUseCaseError).error.code).toBe('TYPE_REFERENCED');
    expect(await must(loadTypesState(db))).toEqual(state);

    const removed = await typeStore.execute(removeTypeUseCase(deps, newId, 5));
    const undone = await typeStore.execute(removed.inverse);
    await add(newId, 'b');
    const restored = await must(loadTypesState(db));
    const again = await typeStore.execute(undone.inverse).catch((x: unknown) => x);
    expect((again as TypeUseCaseError).error.code).toBe('TYPE_REFERENCED');
    expect(await must(loadTypesState(db))).toEqual(restored);
  });

  it('RN-77c: destino que passaria de 30 recusa a remoção e nada é descartado nem muda', async () => {
    await fill(5, 29);
    await add(3, 'a', 'b');
    const items = await stored();
    const state = await must(loadTypesState(db));
    const e = await (await types()).execute(removeTypeUseCase(deps, 3, 5)).catch((x: unknown) => x);
    expect((e as TypeUseCaseError).error).toMatchObject({ code: 'LIMIT_REACHED', store: 'subroutine_items', key: 5, details: { count: 29, adding: 2, max: 30 } });
    expect(await stored()).toEqual(items);
    expect(await must(loadTypesState(db))).toEqual(state);
    // exatamente 30 cabe
    await store.execute(removeSubroutineItemUseCase(deps, items.find((i) => i.typeId === 5)!.id));
    await (await types()).execute(removeTypeUseCase(deps, 3, 5));
    expect((await stored()).filter((i) => i.typeId === 5).length).toBe(30);
  });
});
