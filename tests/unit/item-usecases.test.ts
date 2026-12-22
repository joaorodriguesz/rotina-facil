// Editar e remover itens (T-035; RF-06, RF-16, RN-05, RN-63, RN-65, RN-66, RN-73, RF-17) com fake-indexeddb. Dados fictícios.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  confirmReview,
  createStore,
  loadManageState,
  removeActivityUseCase,
  removeFixedUseCase,
  ReviewUseCaseError,
  updateActivityUseCase,
  updateFixedUseCase,
} from '../../src/app';
import type { ManageState, ReviewedItem } from '../../src/app';
import { loadItems, saveItem } from '../../src/app/items';
import { ok } from '../../src/domain/result';
import { openDb } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import { saveWeek, seedInitialTypes } from '../../src/persistence/repositories';
import { createFakeClock } from '../../src/platform/clock';
import type { FakeClock } from '../../src/platform/clock';
import { aWeek, T0 } from './data-fixtures';

let db: DataDb;
let clock: FakeClock;
let deps: { db: DataDb; clock: FakeClock };

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}

const fixed = (start: number, end: number, days: number[] = [0]): ReviewedItem => ({ kind: 'fixed', title: 'Plantão', typeId: 1, days, start, end });
const activity: ReviewedItem = {
  kind: 'activity', title: 'Academia', typeId: 3, sessions: 3, sessionMinutes: 60, priority: 'media', window: null, windowStrict: false,
};
const create = (...items: ReviewedItem[]) => confirmReview(deps, items).run({ fixed: [], activities: [] });
const state = () => must(loadManageState(db));
const input = (start: number, end: number, days: number[] = [0]) => ({ title: 'Plantão', typeId: 1, days, start, end });
const week = (weekStart: string, activityId: number, sessionId = 1) =>
  aWeek({
    weekStart,
    fixedCopy: [],
    suppressed: [],
    sessions: [{ id: sessionId, activityId, day: 0, start: 600, minutes: 60, locked: false, manual: false, needsReadjust: false, reason: 'sem_janela' }],
  });
/** Executa na store e devolve o desfazer. */
async function execute(useCase: Parameters<ReturnType<typeof createStore<ManageState>>['execute']>[0]) {
  const store = createStore(await state());
  const done = await store.execute(useCase);
  return { after: store.getState(), done, undo: () => store.execute(done.inverse).then(() => store.getState()) };
}

beforeEach(async () => {
  db = await must(openDb(new IDBFactory()));
  clock = createFakeClock(T0); // 2025-12-20
  deps = { db, clock };
  await must(seedInitialTypes(db, T0));
});
afterEach(() => db.close());

describe('fixo: editar e remover o item inteiro', () => {
  it('RN-66a: par noturno com domingo grava os dias da 2ª metade em ordem crescente', async () => {
    await create(fixed(1320, 360, [4, 6]));
    expect((await state()).fixed.map((f) => [f.days, f.start, f.end])).toEqual([
      [[4, 6], 1320, 1440],
      [[0, 5], 0, 360],
    ]);
  });

  it('vira par, volta a bloco único e desfaz, sempre com adjustDelta 0', async () => {
    await create(fixed(600, 660));
    const toPair = await execute(updateFixedUseCase(deps, 1, input(1320, 360)));
    expect(toPair.done.adjustDelta).toBe(0);
    expect(toPair.after.fixed).toMatchObject([
      { id: 1, start: 1320, end: 1440, pairId: 1 },
      { id: 2, days: [1], start: 0, end: 360, pairId: 1 },
    ]);
    // editar pela 2ª metade age no par e mantém os IDs
    const moved = await execute(updateFixedUseCase(deps, 2, input(1260, 420, [2])));
    expect(moved.after.fixed).toMatchObject([
      { id: 1, days: [2], start: 1260 },
      { id: 2, days: [3], end: 420 },
    ]);
    const single = await execute(updateFixedUseCase(deps, 1, input(540, 1440)));
    expect(single.after.fixed).toMatchObject([{ id: 1, start: 540, end: 1440, pairId: null }]);
    expect(single.after.fixed).toHaveLength(1);
    expect((await single.undo()).fixed).toEqual(moved.after.fixed);
  });

  it('remover uma metade remove o par; desfazer devolve os dois', async () => {
    await create(fixed(1320, 360));
    const before = (await state()).fixed;
    const removed = await execute(removeFixedUseCase(deps, 2));
    expect(removed.after.fixed).toEqual([]);
    expect((await removed.undo()).fixed).toEqual(before);
  });

  it('RN-73: passar de 60 registros ao virar par não grava nada', async () => {
    await create(...Array.from({ length: 60 }, () => fixed(600, 660)));
    const before = await state();
    await expect(updateFixedUseCase(deps, 1, input(1320, 360)).run(before)).rejects.toMatchObject({ error: { code: 'LIMIT_REACHED' } });
    expect(await state()).toEqual(before);
  });
});

describe('atividade: editar e remover', () => {
  it('editar grava os campos e desfaz', async () => {
    await create(activity);
    const before = (await state()).activities;
    const edited = await execute(
      updateActivityUseCase(deps, 1, { title: 'Natação', typeId: 4, sessions: 2, sessionMinutes: 45, priority: 'alta', window: null, windowStrict: false }),
    );
    expect(edited.after.activities).toMatchObject([{ id: 1, title: 'Natação', sessions: 2, sessionMinutes: 45 }]);
    expect((await edited.undo()).activities).toEqual(before);
  });

  it('remover tira as sessões das semanas atual e futuras na mesma transação, e a semana segue gravável', async () => {
    await create(activity);
    await must(saveWeek(db, week('2025-12-15', 1))); // semana atual (termina 21/12)
    await must(saveWeek(db, week('2025-12-22', 1, 2)));
    const before = await state();
    const removed = await execute(removeActivityUseCase(deps, 1));
    expect(removed.after.activities).toEqual([]);
    expect(removed.after.weeks.map((w) => w.sessions)).toEqual([[], []]);
    for (const w of removed.after.weeks) await must(saveWeek(db, w)); // sem DANGLING_REF
    const undone = await removed.undo();
    expect(undone.activities).toEqual(before.activities);
    expect(undone.weeks).toEqual(before.weeks);
  });

  it('RN-65a: com sessão em semana passada, não remove nada', async () => {
    await create(activity);
    await must(saveWeek(db, week('2025-12-08', 1)));
    await must(saveWeek(db, week('2025-12-22', 1, 2)));
    const before = await state();
    const attempt = removeActivityUseCase(deps, 1).run(before);
    await expect(attempt).rejects.toBeInstanceOf(ReviewUseCaseError);
    await expect(removeActivityUseCase(deps, 1).run(before)).rejects.toMatchObject({ error: { code: 'REFERENCED_BY_PAST_WEEK' } });
    expect(await state()).toEqual(before);
  });
});

describe('formulário (app/items)', () => {
  it('o par noturno vira um item só (início da 1ª metade, fim da 2ª) e salvar por cima não duplica', async () => {
    await create(fixed(1320, 360, [4, 6]), activity);
    const items = await must(loadItems(db));
    expect(items.fixed).toMatchObject([{ key: 1, days: [4, 6], start: 1320, end: 360 }]);
    const saved = await saveItem(items, { kind: 'fixed', id: 1 }, { ...items.fixed[0]!, title: 'Vigia' }, clock, async () => ok(db));
    expect(saved.ok).toBe(true);
    expect((await state()).fixed.map((f) => f.title)).toEqual(['Vigia', 'Vigia']);
  });

  it('janela que não é um dos três períodos não se perde ao editar o nome', async () => {
    await create({ ...activity, window: { start: 300, end: 360 }, windowStrict: true } as ReviewedItem);
    const items = await must(loadItems(db));
    await saveItem(items, { kind: 'activity', id: 1 }, { ...items.activities[0]!, title: 'Yoga' }, clock, async () => ok(db));
    expect((await state()).activities).toMatchObject([{ title: 'Yoga', window: { start: 300, end: 360 }, windowStrict: true }]);
  });
});
