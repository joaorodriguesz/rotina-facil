// Semana gravada: repositório e casos de uso com fake-indexeddb (T-029; RF-11, RF-17, RN-26, RN-28, RN-64, RN-65, RN-73, RN-75, D-28, D-49, D-66).
// Dados fictícios (D-24). Relógio falso: a hora local dele é a UTC.
import { IDBFactory, IDBObjectStore as FDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  acceptWeek,
  addSavedSession,
  buildSavedWeek,
  changeSavedDuration,
  createStore,
  loadWeek,
  lockSavedSession,
  moveSavedSession,
  removeSavedSession,
  removeTypeUseCase,
  reproposeSavedWeek,
  WeekUseCaseError,
} from '../../src/app';
import type { SavedWeekDeps, Store, UseCase, WeekErrorCode, WeekState } from '../../src/app';
import type { Week } from '../../src/domain';
import { openDb, runTransaction } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import {
  createActivity,
  createFixed,
  getWeek,
  listWeeks,
  loadTypesState,
  removeWeek,
  saveWeek,
  seedInitialTypes,
  updateFixed,
  updateSettings,
} from '../../src/persistence/repositories';
import { createFakeClock } from '../../src/platform/clock';
import type { FakeClock } from '../../src/platform/clock';
import { aWeek } from './data-fixtures';

const MONDAY = '2026-12-21';
const h = (hh: number, mm = 0): number => hh * 60 + mm;
const at = (date: string, hour = 0): number => Date.parse(`${date}T00:00:00Z`) / 1000 + hour * 3600;

let factory: IDBFactory;
let db: DataDb;
let clock: FakeClock;
let deps: SavedWeekDeps;

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}
async function open(): Promise<DataDb> {
  return must(openDb(factory));
}
async function codeOf(p: Promise<unknown>): Promise<WeekErrorCode | 'sem erro'> {
  try {
    await p;
    return 'sem erro';
  } catch (e) {
    if (e instanceof WeekUseCaseError) return e.code;
    throw e;
  }
}
const stored = (weekStart = MONDAY): Promise<Week | null> => must(getWeek(db, weekStart));
const counters = () => must(runTransaction(db, [], 'readonly', (tx) => tx.counters()));
const boot = async (date = MONDAY): Promise<Store<WeekState>> => createStore(await loadWeek(deps, date));

/** Trabalho seg-sex 09-18 (fixo 1); Treino 1 h x 3 (atividade 1) e Leitura 30 min x 1 (atividade 2). */
async function seedRoutine(): Promise<void> {
  await must(createFixed(db, { title: 'Expediente', typeId: 1, days: [0, 1, 2, 3, 4], start: h(9), end: h(18) }, clock.nowSeconds()));
  const base = { priority: 'media' as const, window: null, windowStrict: false };
  await must(createActivity(db, { ...base, title: 'Treino', typeId: 3, sessions: 3, sessionMinutes: 60 }, clock.nowSeconds()));
  await must(createActivity(db, { ...base, title: 'Leitura', typeId: 4, sessions: 1, sessionMinutes: 30 }, clock.nowSeconds()));
}

beforeEach(async () => {
  factory = new IDBFactory();
  db = await open();
  clock = createFakeClock(at(MONDAY));
  deps = { db, clock };
  await must(seedInitialTypes(db, clock.nowSeconds()));
});
afterEach(() => vi.restoreAllMocks());

describe('gravar a semana (RN-65, D-28, D-66)', () => {
  it('RN-65a: semana não gravada é derivada do modelo atual e nada é escrito ao carregar', async () => {
    await seedRoutine();
    const state = await loadWeek(deps, '2026-12-24');
    expect(state).toMatchObject({ weekStart: MONDAY, weekStartDay: 0, record: null, frozen: false });
    expect(state.fixed.map((f) => f.title)).toEqual(['Expediente']);
    expect(await must(listWeeks(db))).toEqual([]);
  });

  it('RN-65a: montar grava a semana com a cópia dos fixos, sessões e contador de IDs; reabrir o banco lê idêntico', async () => {
    await seedRoutine();
    const store = await boot();
    const done = await store.execute(buildSavedWeek(deps));
    expect(done.adjustDelta).toBe(0);
    const record = (await stored())!;
    expect(record).toMatchObject({ weekStart: MONDAY, weekStartDay: 0, seed: 0, accepted: null, adjustments: 0, adjustmentsAtAcceptance: null, suppressed: [] });
    expect(record.fixedCopy).toEqual([{ id: 1, title: 'Expediente', typeId: 1, days: [0, 1, 2, 3, 4], start: h(9), end: h(18), pairId: null }]);
    expect(record.sessions.map((s) => s.id)).toEqual([1, 2, 3, 4]);
    expect((await counters()).session).toBe(4);
    expect(store.getState().record).toEqual(record);

    db.close();
    db = await open();
    deps = { db, clock };
    expect(await stored()).toEqual(record);
    const again = await loadWeek(deps, MONDAY);
    expect(again.record).toEqual(record);
    expect(again.plan).toEqual({ ...store.getState().plan, unplaced: [] }); // "Não coube" não é persistido
  });

  it('RN-65a: montar sem nada a alocar não materializa a semana', async () => {
    const store = await boot();
    await store.execute(buildSavedWeek(deps));
    expect(await must(listWeeks(db))).toEqual([]);
  });

  it('RN-65a: montar duas vezes sem mudança não regrava (mesmos carimbos)', async () => {
    await seedRoutine();
    const store = await boot();
    await store.execute(buildSavedWeek(deps));
    const first = await stored();
    clock.advance(600);
    await store.execute(buildSavedWeek(deps));
    expect(await stored()).toEqual(first);
  });

  it('RN-08a: a semana é gravada com o início configurado e o mantém depois que a configuração muda (D-66)', async () => {
    await seedRoutine();
    await must(updateSettings(db, { weekStartDay: 6 }));
    const store = await boot();
    expect(store.getState()).toMatchObject({ weekStart: '2026-12-20', weekStartDay: 6 });
    await store.execute(buildSavedWeek(deps));
    await must(updateSettings(db, { weekStartDay: 0 }));
    const again = await loadWeek(deps, '2026-12-22');
    expect(again).toMatchObject({ weekStart: '2026-12-20', weekStartDay: 6 });
    expect(again.record).toEqual(await stored('2026-12-20'));
  });

  it('RN-08a: semana não gravada carregada com outro início = STALE_WEEK', async () => {
    await seedRoutine();
    const store = await boot();
    await must(updateSettings(db, { weekStartDay: 6 }));
    expect(await codeOf(store.execute(buildSavedWeek(deps)))).toBe('STALE_WEEK');
    expect(await must(listWeeks(db))).toEqual([]);
  });

  it('RN-65a: enquanto não passa, cada gravação renova a cópia dos fixos e a proposta respeita o fixo novo', async () => {
    await seedRoutine();
    const store = await boot();
    await store.execute(buildSavedWeek(deps));
    await must(createFixed(db, { title: 'Curso', typeId: 2, days: [0, 2, 4], start: h(6), end: h(9) }, clock.nowSeconds()));
    await store.execute(buildSavedWeek(deps));
    const record = (await stored())!;
    expect(record.fixedCopy.map((f) => f.title)).toEqual(['Expediente', 'Curso']);
    for (const s of record.sessions) {
      for (const f of record.fixedCopy) {
        if (f.days.includes(s.day)) expect(s.start < f.end && f.start < s.start + s.minutes).toBe(false);
      }
    }
  });

  it('RN-06a: sessões já começadas da semana atual ficam onde estão e o passado não recebe sessões novas', async () => {
    await seedRoutine();
    const store = await boot();
    await store.execute(buildSavedWeek(deps));
    const monday = store.getState().plan.sessions.filter((s) => s.day === 0);
    expect(monday.length).toBeGreaterThan(0);
    clock.set(at('2026-12-23', 12)); // quarta 12:00
    await store.execute(reproposeSavedWeek(deps)).catch((e: unknown) => expect((e as WeekUseCaseError).code).toBe('ONLY_ARRANGEMENT'));
    await store.execute(buildSavedWeek(deps));
    for (const s of monday) expect(store.getState().plan.sessions).toContainEqual(s);
    const fresh = store.getState().plan.sessions.filter((s) => s.day < 2 && !monday.some((m) => m.id === s.id));
    expect(fresh.every((s) => s.day === 1)).toBe(true);
  });

  it('propor de novo numa semana não gravada = NO_PROPOSAL e nada é escrito', async () => {
    await seedRoutine();
    const store = await boot();
    expect(await codeOf(store.execute(reproposeSavedWeek(deps)))).toBe('NO_PROPOSAL');
    expect(await must(listWeeks(db))).toEqual([]);
  });

  it('erro da regra (sessão sobre fixo) aborta a transação e mantém o código', async () => {
    await seedRoutine();
    const store = await boot();
    await store.execute(buildSavedWeek(deps));
    const before = await stored();
    expect(await codeOf(store.execute(moveSavedSession(deps, 1, 0, h(10))))).toBe('SESSION_OVER_FIXED');
    expect(await stored()).toEqual(before);
  });
});

describe('aceitar e contar ajustes (RN-26, RN-28)', () => {
  it('RN-28a: antes da primeira proposta o ajuste manual grava a semana mas não conta', async () => {
    await seedRoutine();
    const store = await boot();
    const added = await store.execute(addSavedSession(deps, 2, 5, h(10), 30));
    expect(added.adjustDelta).toBe(0);
    expect((await stored())!.adjustments).toBe(0);
  });

  it('RN-26: aceitar guarda a data, congela os ajustes e a edição posterior não muda o valor congelado', async () => {
    await seedRoutine();
    const store = await boot();
    await store.execute(buildSavedWeek(deps));
    expect((await store.execute(moveSavedSession(deps, 1, 5, h(10)))).adjustDelta).toBe(1);
    expect((await store.execute(changeSavedDuration(deps, 1, 90))).adjustDelta).toBe(1);
    clock.advance(3600);
    await store.execute(acceptWeek(deps));
    expect(await stored()).toMatchObject({ accepted: at(MONDAY, 1), adjustments: 2, adjustmentsAtAcceptance: 2 });
    await store.execute(removeSavedSession(deps, 1));
    expect(await stored()).toMatchObject({ accepted: at(MONDAY, 1), adjustments: 3, adjustmentsAtAcceptance: 2 });
    clock.advance(3600);
    expect(await codeOf(store.execute(acceptWeek(deps)))).toBe('NO_CHANGE');
    expect(await stored()).toMatchObject({ accepted: at(MONDAY, 1), adjustmentsAtAcceptance: 2 });
  });

  it('RN-26: aceitar uma semana ainda não gravada a materializa (RN-65)', async () => {
    await seedRoutine();
    const store = await boot();
    await store.execute(acceptWeek(deps));
    expect(await stored()).toMatchObject({ accepted: at(MONDAY), adjustments: 0, adjustmentsAtAcceptance: 0, sessions: [] });
  });
});

describe('semanas passadas congeladas (RN-65)', () => {
  const edits: ReadonlyArray<[string, () => UseCase<WeekState>]> = [
    ['montar', () => buildSavedWeek(deps)],
    ['propor de novo', () => reproposeSavedWeek(deps)],
    ['travar', () => lockSavedSession(deps, 1, true)],
    ['mover', () => moveSavedSession(deps, 1, 5, h(10))],
    ['duração', () => changeSavedDuration(deps, 1, 90)],
    ['remover', () => removeSavedSession(deps, 1)],
    ['adicionar', () => addSavedSession(deps, 2, 5, h(10), 30)],
    ['aceitar', () => acceptWeek(deps)],
  ];
  for (const [name, make] of edits) {
    it(`RN-65a: semana passada recusa ${name} (WEEK_FROZEN) e nada muda`, async () => {
      await seedRoutine();
      const store = await boot();
      await store.execute(buildSavedWeek(deps));
      const before = await stored();
      clock.set(at('2026-12-28'));
      expect(await codeOf(store.execute(make()))).toBe('WEEK_FROZEN');
      expect(await stored()).toEqual(before);
    });
  }

  it('RN-65a: domingo à noite ainda é a semana atual; na segunda ela está congelada e mostra a cópia gravada', async () => {
    await seedRoutine();
    const store = await boot();
    await store.execute(buildSavedWeek(deps));
    clock.set(at('2026-12-27', 23));
    expect((await loadWeek(deps, MONDAY)).frozen).toBe(false);
    clock.set(at('2026-12-28'));
    await must(updateFixed(db, 1, { title: 'Novo nome' }, clock.nowSeconds()));
    const past = await loadWeek(deps, MONDAY);
    expect(past.frozen).toBe(true);
    expect(past.fixed[0]!.title).toBe('Expediente');
    expect((await loadWeek(deps, '2026-12-28')).fixed[0]!.title).toBe('Novo nome');
  });

  it('RN-65a: semana passada nunca gravada não é materializada; desfazer depois que a semana passou é recusado', async () => {
    await seedRoutine();
    const store = await boot();
    const done = await store.execute(buildSavedWeek(deps));
    const past = await boot('2026-12-16');
    expect(past.getState()).toMatchObject({ weekStart: '2026-12-14', record: null, frozen: true });
    expect(await codeOf(past.execute(buildSavedWeek(deps)))).toBe('WEEK_FROZEN');
    clock.set(at('2026-12-28'));
    expect(await codeOf(store.execute(done.inverse))).toBe('WEEK_FROZEN');
    expect((await must(listWeeks(db))).map((w) => w.weekStart)).toEqual([MONDAY]);
  });
});

describe('inverso exato (RF-17, RN-64a)', () => {
  const table: ReadonlyArray<[string, number, () => UseCase<WeekState>]> = [
    ['propor de novo', 0, () => reproposeSavedWeek(deps)],
    ['travar', 0, () => lockSavedSession(deps, 2, true)],
    ['mover', 1, () => moveSavedSession(deps, 1, 5, h(10))],
    ['duração', 1, () => changeSavedDuration(deps, 1, 90)],
    ['remover', 1, () => removeSavedSession(deps, 1)],
    ['adicionar', 1, () => addSavedSession(deps, 2, 6, h(10), 30)],
    ['aceitar', 0, () => acceptWeek(deps)],
  ];
  for (const [name, delta, make] of table) {
    it(`RN-64a: ${name}: o inverso devolve o registro idêntico e o inverso do inverso refaz`, async () => {
      await seedRoutine();
      const store = await boot();
      await store.execute(buildSavedWeek(deps));
      const before = await stored();
      clock.advance(60);
      const done = await store.execute(make());
      expect(done.adjustDelta).toBe(delta);
      const after = await stored();
      expect(after).not.toEqual(before);
      clock.advance(60);
      const undone = await store.execute(done.inverse);
      expect(undone.adjustDelta).toBe(0 - delta);
      expect(Object.is(undone.adjustDelta, -0)).toBe(false);
      expect(await stored()).toEqual(before);
      expect(store.getState().record).toEqual(before);
      await store.execute(undone.inverse);
      expect(await stored()).toEqual(after);
    });
  }

  it('RN-64a: desfazer a primeira proposta apaga a semana criada; o contador de IDs não volta (I-09)', async () => {
    await seedRoutine();
    const store = await boot();
    const done = await store.execute(buildSavedWeek(deps));
    await store.execute(done.inverse);
    expect(await must(listWeeks(db))).toEqual([]);
    expect(store.getState().record).toBeNull();
    expect((await counters()).session).toBe(4);
    await store.execute(buildSavedWeek(deps));
    expect((await stored())!.sessions.map((s) => s.id)).toEqual([5, 6, 7, 8]);
  });

  it('RN-64a: repetir o mesmo caso de uso não altera o inverso já entregue', async () => {
    await seedRoutine();
    const store = await boot();
    await store.execute(buildSavedWeek(deps));
    const before = await stored();
    const remove = removeSavedSession(deps, 1);
    const first = await store.execute(remove);
    await expect(store.execute(remove)).rejects.toThrow('SESSION_NOT_FOUND');
    await store.execute(first.inverse);
    expect(await stored()).toEqual(before);
  });

  it('RN-64a: o inverso usa o que havia no banco na hora do passo, mesmo com a store desatualizada', async () => {
    await seedRoutine();
    const stale = await loadWeek(deps, MONDAY);
    const store = await boot();
    await store.execute(buildSavedWeek(deps));
    const before = await stored();
    const other = createStore(stale);
    const done = await other.execute(removeSavedSession(deps, 1));
    await other.execute(done.inverse);
    expect(await stored()).toEqual(before);
  });
});

describe('inverso age só na semana afetada (RF-17, RN-65a)', () => {
  const NEXT = '2026-12-28';
  type Step = (sessionId: number) => UseCase<WeekState>;
  // [nome, precisa de proposta antes, passo sobre a semana do estado]
  const steps: ReadonlyArray<[string, boolean, Step]> = [
    ['montar', false, () => buildSavedWeek(deps)],
    ['propor de novo', true, () => reproposeSavedWeek(deps)],
    ['travar', true, (id) => lockSavedSession(deps, id, true)],
    ['mover', true, (id) => moveSavedSession(deps, id, 5, h(10))],
    ['duração', true, (id) => changeSavedDuration(deps, id, 90)],
    ['remover', true, (id) => removeSavedSession(deps, id)],
    ['adicionar', true, () => addSavedSession(deps, 2, 6, h(10), 30)],
    ['aceitar', true, () => acceptWeek(deps)],
  ];
  const prepare = async (date: string, built: boolean): Promise<Store<WeekState>> => {
    const store = await boot(date);
    if (built) await store.execute(buildSavedWeek(deps));
    return store;
  };
  const run = (store: Store<WeekState>, make: Step) => store.execute(make(store.getState().plan.sessions[0]?.id ?? 0));
  /** A semana B, montada e aceita, numa store própria (a pessoa olhando outra semana). */
  const acceptedNext = async (): Promise<Store<WeekState>> => {
    const store = await prepare(NEXT, true);
    await store.execute(acceptWeek(deps));
    return store;
  };

  for (const [name, built, make] of steps) {
    it(`RN-65a: ${name} em A, desfazer e refazer com o estado em B já aceita só mexe em A`, async () => {
      await seedRoutine();
      const a = await prepare(MONDAY, built);
      const before = await stored();
      clock.advance(60);
      const done = await run(a, make);
      const after = await stored();
      const b = await acceptedNext();
      const other = await stored(NEXT);
      const shown = b.getState();

      const undone = await b.execute(done.inverse);
      expect(undone.adjustDelta).toBe(0 - done.adjustDelta);
      expect(await stored()).toEqual(before);
      expect(await stored(NEXT)).toEqual(other);
      expect(b.getState()).toEqual(shown);

      await b.execute(undone.inverse);
      expect(await stored()).toEqual(after);
      expect(await stored(NEXT)).toEqual(other);
      expect(b.getState()).toEqual(shown);
    });

    it(`RN-65a: ${name} em A já passada, desfazer com o estado em B = WEEK_FROZEN e nada muda`, async () => {
      await seedRoutine();
      const a = await prepare(MONDAY, built);
      const done = await run(a, make);
      const b = await acceptedNext();
      const weeks = await must(listWeeks(db));
      clock.set(at(NEXT));
      expect(await codeOf(b.execute(done.inverse))).toBe('WEEK_FROZEN');
      expect(await must(listWeeks(db))).toEqual(weeks);
    });

    it(`RN-64a: ${name} alternado em A e B, cada inverso volta só a sua semana`, async () => {
      await seedRoutine();
      const a = await prepare(MONDAY, built);
      const b = await prepare(NEXT, built);
      const [beforeA, beforeB] = [await stored(), await stored(NEXT)];
      clock.advance(60);
      const doneA = await run(a, make);
      const doneB = await run(b, make);
      const [afterA, afterB] = [await stored(), await stored(NEXT)];

      const undoneA = await b.execute(doneA.inverse);
      expect(await stored()).toEqual(beforeA);
      expect(await stored(NEXT)).toEqual(afterB);
      const undoneB = await a.execute(doneB.inverse);
      expect(await stored()).toEqual(beforeA);
      expect(await stored(NEXT)).toEqual(beforeB);

      await a.execute(undoneB.inverse);
      expect(await stored()).toEqual(beforeA);
      expect(await stored(NEXT)).toEqual(afterB);
      await b.execute(undoneA.inverse);
      expect(await stored()).toEqual(afterA);
      expect(await stored(NEXT)).toEqual(afterB);
    });
  }

  it('RN-64a: inverso pedido depois do passo (caixa vazia) é recusado e não apaga a semana', async () => {
    await seedRoutine();
    const store = await prepare(MONDAY, true);
    const remove = removeSavedSession(deps, 1);
    await store.execute(remove);
    const after = await stored();
    expect(await codeOf(store.execute(remove.inverse(store.getState())))).toBe('INVALID_INPUT');
    expect(await stored()).toEqual(after);
  });
});

describe('remover tipo reatribui as cópias das semanas (RN-42a, D-49)', () => {
  it('RN-42a: cópias de semanas passadas e atuais trocam só o typeId; o inverso devolve tudo e o refazer repete', async () => {
    await seedRoutine();
    await must(createFixed(db, { title: 'Curso', typeId: 2, days: [5], start: h(8), end: h(10) }, clock.nowSeconds()));
    const first = await boot();
    await first.execute(buildSavedWeek(deps));
    await first.execute(acceptWeek(deps));
    clock.set(at('2026-12-28'));
    const second = await boot('2026-12-28');
    await second.execute(buildSavedWeek(deps));
    const before = await must(listWeeks(db));
    const types = createStore(await must(loadTypesState(db)));

    clock.advance(500);
    const done = await types.execute(removeTypeUseCase(deps, 2, 5));
    const after = await must(listWeeks(db));
    expect(after).toEqual(before.map((w) => ({ ...w, fixedCopy: w.fixedCopy.map((c) => (c.typeId === 2 ? { ...c, typeId: 5 } : c)) })));
    expect(after[0]!.fixedCopy.map((c) => c.typeId)).toEqual([1, 5]);

    const undone = await types.execute(done.inverse);
    expect(await must(listWeeks(db))).toEqual(before);
    await types.execute(undone.inverse);
    expect(await must(listWeeks(db))).toEqual(after);
  });

  it('RN-75a: falha ao gravar a segunda semana desfaz tipos, fixos e a primeira semana', async () => {
    await seedRoutine();
    const first = await boot();
    await first.execute(buildSavedWeek(deps));
    const second = await boot('2026-12-28');
    await second.execute(buildSavedWeek(deps));
    const weeks = await must(listWeeks(db));
    const state = await must(loadTypesState(db));
    const types = createStore(state);
    const real = FDBObjectStore.prototype.put;
    let writes = 0;
    vi.spyOn(FDBObjectStore.prototype, 'put').mockImplementation(function (this: FDBObjectStore, ...args: Parameters<typeof real>) {
      if (this.name === 'weeks' && (writes += 1) === 2) throw new Error('falha injetada');
      return real.apply(this, args);
    });
    await expect(types.execute(removeTypeUseCase(deps, 1, 5))).rejects.toThrow('TRANSACTION_FAILED');
    vi.restoreAllMocks();
    expect(writes).toBe(2);
    expect(await must(listWeeks(db))).toEqual(weeks);
    expect(await must(loadTypesState(db))).toEqual(state);
  });
});

describe('atomicidade e limite (RN-73, RN-75a)', () => {
  it('RN-75a: falha ao gravar a semana não deixa semana nem avança o contador de sessões', async () => {
    await seedRoutine();
    const store = await boot();
    const real = FDBObjectStore.prototype.put;
    vi.spyOn(FDBObjectStore.prototype, 'put').mockImplementation(function (this: FDBObjectStore, ...args: Parameters<typeof real>) {
      if (this.name === 'weeks') throw new Error('falha injetada');
      return real.apply(this, args);
    });
    expect(await codeOf(store.execute(buildSavedWeek(deps)))).toBe('DATA_ERROR');
    vi.restoreAllMocks();
    expect(await must(listWeeks(db))).toEqual([]);
    expect((await counters()).session).toBe(0);
    expect(store.getState().record).toBeNull();
  });

  it('RN-73: a 157ª semana é recusada com LIMIT_REACHED; regravar uma existente e gravar após remover funcionam', async () => {
    await seedRoutine();
    const past = (i: number): string => new Date((at('2020-01-06') + i * 7 * 86400) * 1000).toISOString().slice(0, 10);
    for (let i = 0; i < 156; i += 1) await must(saveWeek(db, aWeek({ weekStart: past(i), fixedCopy: [], suppressed: [], sessions: [] })));
    const store = await boot();
    const before = await counters();
    const failure = await store.execute(buildSavedWeek(deps)).catch((e: unknown) => e as WeekUseCaseError);
    expect(failure).toMatchObject({ code: 'LIMIT_REACHED', error: { store: 'weeks', details: { count: 156, max: 156 } } });
    expect(await must(listWeeks(db))).toHaveLength(156);
    expect(await counters()).toEqual(before);
    expect((await saveWeek(db, aWeek({ weekStart: past(0), fixedCopy: [], suppressed: [], sessions: [] }))).ok).toBe(true);
    await must(removeWeek(db, past(0)));
    await store.execute(buildSavedWeek(deps));
    expect(await must(listWeeks(db))).toHaveLength(156);
  });

  it('repositório: referência inexistente é recusada, remover o que não existe é NOT_FOUND e a lista sai por data', async () => {
    await seedRoutine();
    expect(await saveWeek(db, aWeek({ sessions: [{ ...aWeek().sessions[0]!, activityId: 99 }] }))).toMatchObject({
      ok: false,
      error: { code: 'INVALID_RECORD', store: 'weeks', issues: [{ code: 'DANGLING_REF', path: 'sessions' }] },
    });
    expect(await removeWeek(db, MONDAY)).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    await must(saveWeek(db, aWeek({ weekStart: '2026-12-28', sessions: [] })));
    await must(saveWeek(db, aWeek()));
    expect((await must(listWeeks(db))).map((w) => w.weekStart)).toEqual([MONDAY, '2026-12-28']);
  });

  it('a supressão gravada tira o fixo da proposta só no dia suprimido e permanece na regravação', async () => {
    await seedRoutine();
    await must(saveWeek(db, aWeek({ sessions: [], suppressed: [{ fixedId: 1, day: 2 }], adjustments: 0 })));
    const store = await boot();
    await store.execute(addSavedSession(deps, 2, 2, h(10), 30));
    expect((await stored())!.suppressed).toEqual([{ fixedId: 1, day: 2 }]);
    expect(await codeOf(store.execute(addSavedSession(deps, 2, 1, h(10), 30)))).toBe('SESSION_OVER_FIXED');
  });
});
