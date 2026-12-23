// Editar e remover itens: só esta ocorrência, todas, par noturno, "precisa reajustar" e o inverso de cada caso
// (T-047; RF-16, RF-17, RN-60..66), com fake-indexeddb e relógio falso. Dados fictícios.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addSavedSession,
  buildSavedWeek,
  createStore,
  loadManageState,
  loadWeek,
  moveSavedSession,
  removeActivityUseCase,
  removeFixedOccurrenceUseCase,
  removeFixedUseCase,
  removeSavedSession,
  reproposeSavedWeek,
  updateActivityUseCase,
  updateFixedUseCase,
} from '../../src/app';
import type { ItemDeps, ManageState, UseCase } from '../../src/app';
import { loadItems } from '../../src/app/items';
import { loadWeekView } from '../../src/app/week-view';
import { openDb, runTransaction } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import { createActivity, createFixed, getWeek, listActivities, saveWeek, seedInitialTypes } from '../../src/persistence/repositories';
import { createFakeClock } from '../../src/platform/clock';
import type { FakeClock } from '../../src/platform/clock';
import { aWeek } from './data-fixtures';

const PAST = '2026-12-14';
const MONDAY = '2026-12-21';
const NEXT = '2026-12-28';
const h = (hh: number, mm = 0): number => hh * 60 + mm;

let factory: IDBFactory;
let db: DataDb;
let clock: FakeClock;
let deps: ItemDeps;

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}
const state = (): Promise<ManageState> => must(loadManageState(db));
const stored = (weekStart = MONDAY) => must(getWeek(db, weekStart));
const session = (id: number, day: number, start: number) =>
  ({ id, activityId: 1, day: day as 0, start, minutes: 60, locked: false, manual: false, needsReadjust: false, reason: 'sem_janela' }) as const;
const week = (weekStart: string, sessions = [session(1, 0, h(18))]) => aWeek({ weekStart, fixedCopy: [], suppressed: [], sessions });

/** Fixo 1: expediente seg-sex 09-18. */
const office = () => must(createFixed(db, { title: 'Expediente', typeId: 1, days: [0, 1, 2, 3, 4], start: h(9), end: h(18) }, clock.nowSeconds()));
/** Fixos 1 (22-24) e 2 (00-06): plantão que começa nos dias dados. */
const nights = (days: number[]) => must(createFixed(db, { title: 'Plantão', typeId: 1, days, start: h(22), end: h(6) }, clock.nowSeconds()));
const training = () =>
  must(
    createActivity(
      db,
      { title: 'Treino', typeId: 3, sessions: 1, sessionMinutes: 60, priority: 'media', window: null, windowStrict: false },
      clock.nowSeconds(),
    ),
  );
const officeInput = (end: number) => ({ title: 'Expediente', typeId: 1, days: [0, 1, 2, 3, 4], start: h(9), end });
const savedWeeks = async () => {
  await must(saveWeek(db, week(PAST, [session(5, 0, h(18))])));
  await must(saveWeek(db, week(MONDAY)));
  await must(saveWeek(db, week(NEXT, [session(3, 0, h(18))])));
};

async function execute(useCase: UseCase<ManageState>) {
  const store = createStore(await state());
  const done = await store.execute(useCase);
  let inverse = done.inverse;
  /** Desfaz; chamada de novo, refaz. */
  const undo = async () => {
    inverse = (await store.execute(inverse)).inverse;
    return state();
  };
  return { after: store.getState(), done, undo };
}

/** O que importa ao refazer: tudo menos os carimbos das semanas. */
const shape = (s: ManageState) => ({
  fixed: s.fixed,
  activities: s.activities,
  weeks: s.weeks.map((w) => ({ ...w, createdAt: 0, updatedAt: 0 })),
});

beforeEach(async () => {
  factory = new IDBFactory();
  db = await must(openDb(factory));
  clock = createFakeClock(Date.parse(`${MONDAY}T08:00:00Z`) / 1000);
  deps = { db, clock };
  await must(seedInitialTypes(db, clock.nowSeconds()));
});
afterEach(() => db.close());

describe('fazer e desfazer cada caso (RF-17)', () => {
  const all = async (first: () => Promise<unknown>) => {
    await first();
    await training();
    await savedWeeks();
  };
  const cases: [string, () => Promise<unknown>, () => UseCase<ManageState>][] = [
    ['só esta ocorrência, semana ainda não gravada', office, () => removeFixedOccurrenceUseCase(deps, 1, '2026-12-23')],
    ['só esta ocorrência, semana gravada', () => all(office), () => removeFixedOccurrenceUseCase(deps, 1, MONDAY)],
    ['só esta ocorrência, par na mesma semana', () => nights([2]), () => removeFixedOccurrenceUseCase(deps, 1, '2026-12-23')],
    ['só esta ocorrência, par que cruza a semana', () => nights([6]), () => removeFixedOccurrenceUseCase(deps, 1, '2026-12-27')],
    ['todas: fixo', () => all(office), () => removeFixedUseCase(deps, 1)],
    ['todas: par noturno', () => all(() => nights([0])), () => removeFixedUseCase(deps, 2)],
    ['todas: atividade', async () => (await training(), await must(saveWeek(db, week(MONDAY)))), () => removeActivityUseCase(deps, 1)],
    ['editar fixo', () => all(office), () => updateFixedUseCase(deps, 1, officeInput(h(19)))],
    [
      'editar par noturno',
      () => all(() => nights([0])),
      () => updateFixedUseCase(deps, 2, { title: 'Vigia', typeId: 1, days: [0], start: h(18), end: h(7) }),
    ],
    [
      'editar atividade',
      training,
      () => updateActivityUseCase(deps, 1, { title: 'Natação', typeId: 4, sessions: 2, sessionMinutes: 45, priority: 'alta', window: null, windowStrict: false }),
    ],
  ];
  it.each(cases)('RN-64a: %s', async (_name, arrange, act) => {
    await arrange();
    clock.advance(60);
    const before = await state();
    const { after, done, undo } = await execute(act());
    expect(done.adjustDelta).toBe(0);
    expect(after).not.toEqual(before);
    expect(await state()).toEqual(after);
    expect(await undo()).toEqual(before);
    expect(shape(await undo())).toEqual(shape(after));
    expect(await undo()).toEqual(before);
  });
});

describe('só esta ocorrência (RN-60, RN-65, RN-66)', () => {
  it('RN-60: suprime só a data exibida; a semana seguinte continua sem gravação e mostra o item', async () => {
    await office();
    await execute(removeFixedOccurrenceUseCase(deps, 1, '2026-12-23'));
    expect((await stored())!.suppressed).toEqual([{ fixedId: 1, day: 2 }]);
    expect(await stored(NEXT)).toBeNull();
    const next = await loadWeek(deps, '2026-12-30');
    expect(next.record).toBeNull();
    expect(next.fixed[0]!.days).toContain(2);
  });

  it.each([
    ['pela 1ª metade, no meio da semana', 2, 1, '2026-12-23', { [MONDAY]: ['1:2', '2:3'] }],
    ['pela 2ª metade, no meio da semana', 2, 2, '2026-12-24', { [MONDAY]: ['1:2', '2:3'] }],
    ['de domingo para segunda (grava as duas semanas)', 6, 1, '2026-12-27', { [MONDAY]: ['1:6'], [NEXT]: ['2:0'] }],
    ['de segunda de manhã, com a véspera em semana passada intacta', 6, 2, MONDAY, { [MONDAY]: ['2:0'] }],
  ])('RN-66: par suprimido %s', async (_name, start, id, date, expected) => {
    await nights([start]);
    await execute(removeFixedOccurrenceUseCase(deps, id, date));
    const weeks = (await state()).weeks;
    expect(Object.fromEntries(weeks.map((w) => [w.weekStart, w.suppressed.map((s) => `${s.fixedId}:${s.day}`).sort()]))).toEqual(expected);
  });

  it('RN-66: fixo suprimido que depois vira noturno não deixa a madrugada daquela noite', async () => {
    await must(createFixed(db, { title: 'Plantão', typeId: 1, days: [2], start: h(18), end: h(23) }, clock.nowSeconds()));
    await execute(removeFixedOccurrenceUseCase(deps, 1, '2026-12-23'));
    await execute(updateFixedUseCase(deps, 1, { title: 'Plantão', typeId: 1, days: [2], start: h(22), end: h(6) }));
    expect((await stored())!.suppressed.map((x) => `${x.fixedId}:${x.day}`).sort()).toEqual(['1:2', '2:3']);
  });

  it.each([
    ['semana passada', '2026-12-16', 'WEEK_FROZEN'],
    ['dia em que o fixo não acontece', '2026-12-26', 'INVALID_INPUT'],
    ['data inválida', '2026-13-01', 'INVALID_INPUT'],
  ])('recusa sem gravar: %s', async (_name, date, code) => {
    await office();
    await expect(removeFixedOccurrenceUseCase(deps, 1, date).run(await state())).rejects.toMatchObject({ code });
    expect((await state()).weeks).toEqual([]);
  });

  it('suprimir duas vezes é NO_CHANGE; desfazer depois de outra mudança é UNDO_CONFLICT e não grava', async () => {
    await office();
    const first = await execute(removeFixedOccurrenceUseCase(deps, 1, '2026-12-23'));
    await expect(removeFixedOccurrenceUseCase(deps, 1, '2026-12-23').run(first.after)).rejects.toMatchObject({ code: 'NO_CHANGE' });
    await execute(removeFixedOccurrenceUseCase(deps, 1, '2026-12-24'));
    const before = await state();
    await expect(first.undo()).rejects.toMatchObject({ code: 'UNDO_CONFLICT' });
    expect(await state()).toEqual(before);
  });

  it('atividade: só esta ocorrência é remover a sessão da semana; desfazer devolve e a atividade continua', async () => {
    await training();
    const store = createStore(await loadWeek(deps, MONDAY));
    await store.execute(buildSavedWeek(deps));
    const built = (await stored())!;
    const done = await store.execute(removeSavedSession(deps, built.sessions[0]!.id));
    expect((await stored())!.sessions).toEqual([]);
    expect((await state()).activities).toHaveLength(1);
    await store.execute(done.inverse);
    expect((await stored())!.sessions).toEqual(built.sessions);
  });
});

describe('todas e edição nas semanas gravadas (RN-62, RN-63, RN-65)', () => {
  beforeEach(async () => {
    await office();
    await training();
    await savedWeeks();
  });

  it('RN-62: fixo que passa a cobrir a sessão marca "precisa reajustar" sem mover nem apagar; passada intacta', async () => {
    const past = await stored(PAST);
    await execute(updateFixedUseCase(deps, 1, officeInput(h(19))));
    for (const start of [MONDAY, NEXT]) {
      const w = (await stored(start))!;
      expect(w.fixedCopy[0]!.end).toBe(h(19));
      expect(w.sessions).toMatchObject([{ start: h(18), needsReadjust: true }]);
    }
    expect(await stored(PAST)).toEqual(past);
  });

  it.each([
    ['o fixo volta a não cobrir', () => updateFixedUseCase(deps, 1, officeInput(h(18)))],
    ['o fixo é removido (todas)', () => removeFixedUseCase(deps, 1)],
    ['só a ocorrência que cobria é suprimida', () => removeFixedOccurrenceUseCase(deps, 1, MONDAY)],
  ])('RN-62: a marca sai quando %s', async (_name, act) => {
    await execute(updateFixedUseCase(deps, 1, officeInput(h(19))));
    await execute(act());
    expect((await stored())!.sessions[0]!.needsReadjust).toBe(false);
  });

  it('RN-62: a pessoa resolve movendo ou propondo de novo', async () => {
    await execute(updateFixedUseCase(deps, 1, officeInput(h(19))));
    const current = createStore(await loadWeek(deps, MONDAY));
    await current.execute(moveSavedSession(deps, 1, 0, h(20)));
    expect((await stored())!.sessions[0]).toMatchObject({ start: h(20), needsReadjust: false });
    const next = createStore(await loadWeek(deps, NEXT));
    await next.execute(reproposeSavedWeek(deps));
    expect((await stored(NEXT))!.sessions).toMatchObject([{ needsReadjust: false }]);
  });

  it('RN-63: remover a atividade não apaga tarefas nem fixos', async () => {
    await must(saveWeek(db, { ...(await stored(PAST))!, sessions: [] }));
    const task = { title: 'Ligar', date: MONDAY, typeId: 3, start: null, minutes: null, position: 1, done: false, doneAt: null };
    await must(runTransaction(db, ['tasks'], 'readwrite', (tx) => tx.create('tasks', (id) => ({ ...task, id, createdAt: clock.nowSeconds(), updatedAt: clock.nowSeconds() }))));
    const { after } = await execute(removeActivityUseCase(deps, 1));
    expect(after.fixed).toHaveLength(1);
    expect(await must(runTransaction(db, ['tasks'], 'readonly', (tx) => tx.getAll('tasks')))).toHaveLength(1);
  });

  it.each([
    ['só esta ocorrência', (d: ItemDeps) => removeFixedOccurrenceUseCase(d, 1, MONDAY)],
    ['todas', (d: ItemDeps) => removeFixedUseCase(d, 1)],
    ['editar', (d: ItemDeps) => updateFixedUseCase(d, 1, officeInput(h(19)))],
  ])('RN-75a: aba somente leitura não grava (%s)', async (_name, act) => {
    const before = await state();
    const reader = await must(openDb(factory, { canWrite: () => false, afterWrite: () => undefined }));
    await expect(act({ db: reader, clock }).run(before)).rejects.toThrow();
    reader.close();
    expect(await state()).toEqual(before);
  });
});

const swim = { title: 'Natação', typeId: 4, sessions: 2, sessionMinutes: 45, priority: 'alta' as const, window: null, windowStrict: false };
const open = async () => ({ ok: true as const, value: db });

describe('remover "todas" de atividade com sessão em semana passada (RF-16, RN-65)', () => {
  beforeEach(async () => {
    await training();
    await savedWeeks();
  });
  const remove = () => execute(removeActivityUseCase(deps, 1));

  it('RN-65a: sai da semana atual e das futuras; a passada fica intacta e o cadastro é arquivado', async () => {
    const past = await stored(PAST);
    const { after } = await remove();
    expect(await stored(PAST)).toEqual(past);
    expect((await stored())!.sessions).toEqual([]);
    expect((await stored(NEXT))!.sessions).toEqual([]);
    expect(after.activities).toMatchObject([{ id: 1, archived: true }]);
  });

  it('RN-63: não reaparece em lista, proposta nem ajuste; a semana passada mostra o nome', async () => {
    await remove();
    expect(await must(listActivities(db))).toEqual([]);
    expect((await must(loadItems(db))).activities).toEqual([]);
    for (const start of [MONDAY, NEXT, '2027-01-04']) {
      const store = createStore(await loadWeek(deps, start));
      await store.execute(buildSavedWeek(deps));
      expect((await stored(start))?.sessions ?? []).toEqual([]);
    }
    const store = createStore(await loadWeek(deps, MONDAY));
    await expect(store.execute(addSavedSession(deps, 1, 0, h(18), 60))).rejects.toMatchObject({ code: 'ACTIVITY_NOT_FOUND' });
    const past = await must(loadWeekView(PAST, clock, open));
    expect(past.blocks.map((b) => b.title)).toEqual(['Treino']);
    expect((await must(loadWeekView(MONDAY, clock, open))).canBuild).toBe(false);
    await expect(updateActivityUseCase(deps, 1, swim).run(await state())).rejects.toMatchObject({ error: { code: 'NOT_FOUND' } });
    await expect(removeActivityUseCase(deps, 1).run(await state())).rejects.toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('RF-17: desfazer devolve cadastro e sessões; refazer arquiva de novo', async () => {
    const before = await state();
    const { after, undo } = await remove();
    expect(await undo()).toEqual(before);
    expect(shape(await undo())).toEqual(shape(after));
  });

  it('RN-73: arquivada não ocupa vaga no limite de 40; desfazer com o limite cheio é recusado', async () => {
    const removed = await remove();
    for (let i = 0; i < 40; i += 1) await training();
    expect(await must(listActivities(db))).toHaveLength(40);
    const full = await state();
    await expect(removed.undo()).rejects.toMatchObject({ code: 'LIMIT_REACHED' });
    expect(await state()).toEqual(full);
  });

  it('desfazer a remoção de uma sessão, feita antes, não traz a atividade arquivada de volta à semana', async () => {
    const store = createStore(await loadWeek(deps, MONDAY));
    const step = await store.execute(removeSavedSession(deps, 1));
    await remove();
    await expect(store.execute(step.inverse)).rejects.toMatchObject({ code: 'ACTIVITY_NOT_FOUND' });
    expect((await stored())!.sessions).toEqual([]);
  });
});

describe('desfazer não sobrescreve mudança posterior (RF-17)', () => {
  beforeEach(async () => {
    await office();
    await training();
    await savedWeeks();
    await execute(updateFixedUseCase(deps, 1, officeInput(h(18)))); // semanas com a cópia do fixo, como no app
  });
  const move = async () => {
    const store = createStore(await loadWeek(deps, MONDAY));
    await store.execute(moveSavedSession(deps, 1, 0, h(20)));
  };

  it('editar atividade, mover sessão e desfazer: o cadastro volta e a sessão movida fica', async () => {
    const edited = await execute(updateActivityUseCase(deps, 1, swim));
    await move();
    expect((await edited.undo()).activities).toMatchObject([{ title: 'Treino' }]);
    expect((await stored())!.sessions[0]!.start).toBe(h(20));
  });

  it.each([
    ['remover fixo', () => removeFixedUseCase(deps, 1)],
    ['editar fixo', () => updateFixedUseCase(deps, 1, officeInput(h(19)))],
  ])('sessão movida depois de %s: UNDO_CONFLICT sem gravar', async (_name, act) => {
    const done = await execute(act());
    await move();
    const before = await state();
    await expect(done.undo()).rejects.toMatchObject({ code: 'UNDO_CONFLICT' });
    expect(await state()).toEqual(before);
  });

  it('sessão acrescentada depois de remover atividade: UNDO_CONFLICT sem gravar', async () => {
    const done = await execute(removeActivityUseCase(deps, 1));
    await training();
    const store = createStore(await loadWeek(deps, MONDAY));
    await store.execute(addSavedSession(deps, 2, 0, h(20), 60));
    const before = await state();
    await expect(done.undo()).rejects.toMatchObject({ code: 'UNDO_CONFLICT' });
    expect(await state()).toEqual(before);
  });

  it.each([
    ['fixo', () => updateFixedUseCase(deps, 1, officeInput(h(19))), () => updateFixedUseCase(deps, 1, officeInput(h(20)))],
    ['atividade', () => updateActivityUseCase(deps, 1, swim), () => updateActivityUseCase(deps, 1, { ...swim, title: 'Remo' })],
  ])('cadastro mudado depois de editar %s: UNDO_CONFLICT sem gravar', async (_name, first, second) => {
    const done = await execute(first());
    await execute(second());
    const before = await state();
    await expect(done.undo()).rejects.toMatchObject({ code: 'UNDO_CONFLICT' });
    expect(await state()).toEqual(before);
  });

  it('itens e semanas criados depois sobrevivem; a semana nova acompanha o fixo devolvido', async () => {
    const removed = await execute(removeFixedUseCase(deps, 1));
    await training();
    const later = '2027-01-04';
    const store = createStore(await loadWeek(deps, later));
    await store.execute(buildSavedWeek(deps));
    const undone = await removed.undo();
    expect(undone.fixed).toHaveLength(1);
    expect(undone.activities).toHaveLength(2);
    expect((await stored(later))!.fixedCopy).toHaveLength(1);
  });

  it('o inverso não depende do estado que o chamador passou', async () => {
    const nothing = { fixed: [], activities: [], weeks: [] };
    const before = await state();
    const useCase = updateActivityUseCase(deps, 1, swim);
    const inverse = useCase.inverse(nothing);
    await useCase.run(nothing);
    await inverse.run(nothing);
    expect(await state()).toEqual(before);
  });
});
