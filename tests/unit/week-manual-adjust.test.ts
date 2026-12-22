// Ajuste por toque, domínio e app (T-040; RF-10, RF-17, RN-04, RN-05b, RN-06, RN-07, RN-10, RN-28, D-25). Tabelas por operação.
// Dados fictícios (D-24). Segunda 2026-12-21; relógio falso em UTC.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addSavedSession,
  addSessionUseCase,
  assessSessionPlacement,
  changeDurationUseCase,
  changeSavedDuration,
  createStore,
  emptyWeekPlan,
  lockSavedSession,
  moveSavedSession,
  moveSessionUseCase,
  removeActivityUseCase,
  removeSavedSession,
  removeSessionUseCase,
  buildSavedWeek,
  loadManageState,
  loadWeek,
  WeekUseCaseError,
} from '../../src/app';
import type { ManualOptions, SavedWeekDeps, Store, UseCase, WeekDeps, WeekErrorCode, WeekPlan, WeekState } from '../../src/app';
import { assessPlacement, type DayOfWeek, type PlacementConfirmation, type ProposalInput, type Session, type Week } from '../../src/domain';
import { openDb } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import {
  createActivity,
  createFixed,
  getWeek,
  removeWeek,
  seedInitialTypes,
  updateFixed,
} from '../../src/persistence/repositories';
import { createFakeClock } from '../../src/platform/clock';

const h = (hh: number, mm = 0): number => hh * 60 + mm;

async function errorOf(p: Promise<unknown>): Promise<WeekUseCaseError | null> {
  try {
    await p;
    return null;
  } catch (e) {
    if (e instanceof WeekUseCaseError) return e;
    throw e;
  }
}
const codeOf = async (p: Promise<unknown>): Promise<WeekErrorCode | 'sem erro'> => (await errorOf(p))?.code ?? 'sem erro';

describe('assessPlacement: confirmações e aviso (RN-07a)', () => {
  const around = { activeStart: h(6), activeEnd: h(22), fixed: [{ start: h(9), end: h(12) }], sessions: [{ start: h(14), end: h(15) }] };
  const table: ReadonlyArray<[string, number, number, 0 | 15 | 30, PlacementConfirmation[], boolean]> = [
    ['livre', h(16), h(17), 30, [], false],
    ['sobre outra sessão', h(14, 30), h(15, 30), 0, ['overlap_session'], false],
    ['encostada sem intervalo', h(15), h(16), 0, [], false],
    ['encostada com intervalo 15 = aviso', h(15), h(16), 15, [], true],
    ['folga igual ao intervalo', h(15, 15), h(16), 15, [], false],
    ['folga menor que o intervalo antes de um fixo', h(8), h(8, 45), 30, [], true],
    ['antes do dia ativo', h(5, 45), h(6, 45), 0, ['outside_day'], false],
    ['depois do dia ativo', h(21, 30), h(22, 15), 0, ['outside_day'], false],
    ['nas bordas do dia ativo', h(6), h(7), 0, [], false],
  ];
  for (const [name, start, end, minGap, confirm, gap] of table) {
    it(`RN-07a: ${name}`, () => {
      expect(assessPlacement({ start, end }, { ...around, minGap })).toEqual({ confirm, warnings: gap ? ['min_gap'] : [] });
    });
  }
});

// Fixo seg 09-18. Sessão 1: seg 19:00-20:00; sessão 2: ter 10:00-11:00.
const CONTEXT: ProposalInput = {
  week: { activeDays: [0, 1, 2, 3, 4, 5, 6], activeStart: h(6), activeEnd: h(22), minGap: 15 },
  fixed: [{ id: 1, days: [0], start: h(9), end: h(18) }],
  activities: [{ id: 1, sessions: 2, minutes: 60, priority: 'media', windows: [], strict: false }],
};
const session = (id: number, day: DayOfWeek, start: number): Session => ({
  id, activityId: 1, day, start, minutes: 60, locked: false, manual: false, needsReadjust: false, reason: 'sem_janela',
});
const PLAN: WeekPlan = { ...emptyWeekPlan(3), sessions: [session(1, 0, h(19)), session(2, 1, h(10))] };
const deps: WeekDeps = { context: () => CONTEXT };

describe('operações: bloqueio, confirmação e entradas hostis (RF-10)', () => {
  type Make = (o?: ManualOptions) => UseCase<WeekPlan>;
  const blocked: ReadonlyArray<[string, Make, WeekErrorCode]> = [
    ['mover sobre fixo', (o) => moveSessionUseCase(deps, 2, 0, h(10), o), 'SESSION_OVER_FIXED'],
    ['mover para o dia 7', (o) => moveSessionUseCase(deps, 1, 7 as DayOfWeek, h(10), o), 'INVALID_PLACEMENT'],
    ['mover para dia em texto', (o) => moveSessionUseCase(deps, 1, '2' as unknown as DayOfWeek, h(10), o), 'INVALID_PLACEMENT'],
    ['mover fora da grade', (o) => moveSessionUseCase(deps, 1, 2, 601, o), 'INVALID_PLACEMENT'],
    ['mover para NaN', (o) => moveSessionUseCase(deps, 1, 2, Number.NaN, o), 'INVALID_PLACEMENT'],
    ['mover para antes de 00:00', (o) => moveSessionUseCase(deps, 1, 2, -15, o), 'INVALID_PLACEMENT'],
    ['mover passando de 24:00', (o) => moveSessionUseCase(deps, 1, 2, h(23, 30), o), 'INVALID_PLACEMENT'],
    ['mover para o mesmo lugar', (o) => moveSessionUseCase(deps, 1, 0, h(19), o), 'NO_CHANGE'],
    ['mover sessão que não existe', (o) => moveSessionUseCase(deps, 99, 2, h(10), o), 'SESSION_NOT_FOUND'],
    ['mover id em texto', (o) => moveSessionUseCase(deps, '1' as unknown as number, 2, h(10), o), 'SESSION_NOT_FOUND'],
    ['duração 0', (o) => changeDurationUseCase(deps, 1, 0, o), 'INVALID_PLACEMENT'],
    ['duração fora do passo de 15', (o) => changeDurationUseCase(deps, 1, 50, o), 'INVALID_PLACEMENT'],
    ['duração acima de 8 h', (o) => changeDurationUseCase(deps, 1, 495, o), 'INVALID_PLACEMENT'],
    ['duração infinita', (o) => changeDurationUseCase(deps, 1, Infinity, o), 'INVALID_PLACEMENT'],
    ['duração em texto', (o) => changeDurationUseCase(deps, 1, '90' as unknown as number, o), 'INVALID_PLACEMENT'],
    ['duração igual', (o) => changeDurationUseCase(deps, 1, 60, o), 'NO_CHANGE'],
    ['duração até cobrir o fixo', (o) => moveThenGrow(o), 'SESSION_OVER_FIXED'],
    ['remover id que não existe', () => removeSessionUseCase(99), 'SESSION_NOT_FOUND'],
    ['remover __proto__', () => removeSessionUseCase('__proto__' as unknown as number), 'SESSION_NOT_FOUND'],
    ['adicionar atividade que não existe', (o) => addSessionUseCase(deps, 9, 2, h(10), 60, o), 'ACTIVITY_NOT_FOUND'],
    ['adicionar sobre fixo', (o) => addSessionUseCase(deps, 1, 0, h(17, 30), 60, o), 'SESSION_OVER_FIXED'],
    ['adicionar com dia nulo', (o) => addSessionUseCase(deps, 1, null as unknown as DayOfWeek, h(10), 60, o), 'INVALID_PLACEMENT'],
  ];
  // sessão que termina encostada no fixo: crescer passa por cima dele
  function moveThenGrow(o?: ManualOptions): UseCase<WeekPlan> {
    const inner = changeDurationUseCase(deps, 1, 75, o);
    return { ...inner, run: (s) => inner.run({ ...s, sessions: [session(1, 0, h(8))] }) };
  }
  const everything: ManualOptions = { confirmed: ['overlap_session', 'outside_day'] };
  for (const [name, make, code] of blocked) {
    it(`RN-05a: ${name} = ${code}, mesmo "confirmando tudo", e o estado não muda`, async () => {
      const store = createStore(PLAN);
      expect(await codeOf(store.execute(make(everything)))).toBe(code);
      expect(store.getState()).toBe(PLAN);
    });
  }

  const asks: ReadonlyArray<[string, Make, PlacementConfirmation[]]> = [
    ['mover sobre outra sessão', (o) => moveSessionUseCase(deps, 1, 1, h(10, 30), o), ['overlap_session']],
    ['mover para fora do dia', (o) => moveSessionUseCase(deps, 1, 2, h(22), o), ['outside_day']],
    ['aumentar a duração para fora do dia', (o) => changeDurationUseCase(deps, 1, 195, o), ['outside_day']],
    ['adicionar sobre sessão', (o) => addSessionUseCase(deps, 1, 1, h(10), 30, o), ['overlap_session']],
    ['adicionar sobre sessão antes do dia', (o) => addSessionUseCase(deps, 1, 1, h(5), 360, o), ['overlap_session', 'outside_day']],
  ];
  for (const [name, make, confirm] of asks) {
    it(`RN-05b: ${name} pede ${confirm.join(' e ')}; confirmado conta 1 e o inverso desfaz`, async () => {
      const store = createStore(PLAN);
      const bad = [undefined, {}, { confirmed: [] }, { confirmed: true }, { confirmed: 'overlap_session outside_day' }] as ManualOptions[];
      if (confirm.length > 1) bad.push({ confirmed: [confirm[0]!] });
      for (const o of bad) {
        const e = await errorOf(store.execute(make(o)));
        expect(e?.code).toBe('NEEDS_CONFIRMATION');
        expect(e?.confirm).toEqual(confirm);
        expect(store.getState()).toBe(PLAN);
      }
      const done = await store.execute(make({ confirmed: confirm }));
      expect(store.getState().adjustments).toBe(1);
      await store.execute(done.inverse);
      expect(store.getState()).toEqual(PLAN);
    });
  }

  it('RN-07a: intervalo mínimo é aviso, não bloqueio; a própria sessão não conta como vizinha', async () => {
    const target = { sessionId: 1, day: 0 as DayOfWeek, start: h(18), minutes: 60 };
    expect(assessSessionPlacement(CONTEXT, PLAN.sessions, target)).toEqual({ confirm: [], warnings: ['min_gap'] });
    expect(assessSessionPlacement(CONTEXT, PLAN.sessions, { ...target, start: h(19, 15) })).toEqual({ confirm: [], warnings: [] });
    const store = createStore(PLAN);
    await store.execute(moveSessionUseCase(deps, 1, 0, h(18)));
    expect(store.getState().sessions[0]!.start).toBe(h(18));
  });
});

describe('inverso fora de ordem é recusado (RF-17)', () => {
  const makers: ReadonlyArray<[string, () => UseCase<WeekPlan>]> = [
    ['mover', () => moveSessionUseCase(deps, 1, 2, h(10))],
    ['duração', () => changeDurationUseCase(deps, 1, 90)],
    ['remover', () => removeSessionUseCase(1)],
    ['adicionar', () => addSessionUseCase(deps, 1, 3, h(10), 30)],
  ];
  for (const [name, make] of makers) {
    it(`RN-64a: ${name}, depois outra operação: UNDO_CONFLICT; em ordem de pilha os dois voltam`, async () => {
      const store = createStore(PLAN);
      const first = await store.execute(make());
      const second = await store.execute(moveSessionUseCase(deps, 2, 4, h(7)));
      const now = store.getState();
      expect(await codeOf(store.execute(first.inverse))).toBe('UNDO_CONFLICT');
      expect(store.getState()).toBe(now);
      await store.execute(second.inverse);
      await store.execute(first.inverse);
      expect(store.getState()).toEqual(PLAN);
    });
  }
});

describe('inverso da semana gravada (RF-17)', () => {
  const MONDAY = '2026-12-21';
  let db: DataDb;
  let saved: SavedWeekDeps;
  let store: Store<WeekState>;

  const stored = async (): Promise<Week | null> => {
    const r = await getWeek(db, MONDAY);
    if (!r.ok) throw new Error('leitura');
    return r.value;
  };

  beforeEach(async () => {
    const opened = await openDb(new IDBFactory());
    if (!opened.ok) throw new Error('banco');
    db = opened.value;
    const clock = createFakeClock(Date.parse(`${MONDAY}T00:00:00Z`) / 1000);
    saved = { db, clock };
    await seedInitialTypes(db, clock.nowSeconds());
    await createActivity(db, { title: 'Treino', typeId: 3, sessions: 2, sessionMinutes: 60, priority: 'media', window: null, windowStrict: false }, clock.nowSeconds());
    store = createStore(await loadWeek(saved, MONDAY));
    await store.execute(buildSavedWeek(saved));
  });

  const ops: ReadonlyArray<[string, () => UseCase<WeekState>]> = [
    ['mover', () => moveSavedSession(saved, 1, 5, h(20))],
    ['duração', () => changeSavedDuration(saved, 1, 90)],
    ['remover', () => removeSavedSession(saved, 1)],
    ['adicionar', () => addSavedSession(saved, 1, 6, h(20), 30)],
  ];
  for (const [name, make] of ops) {
    it(`RN-64a: ${name}: outra operação depois = UNDO_CONFLICT sem gravar; em ordem de pilha volta tudo`, async () => {
      const before = await stored();
      const first = await store.execute(make());
      const second = await store.execute(lockSavedSession(saved, 2, true));
      const now = await stored();
      expect(await codeOf(store.execute(first.inverse))).toBe('UNDO_CONFLICT');
      expect(await stored()).toEqual(now);
      await store.execute(second.inverse);
      await store.execute(first.inverse);
      expect(await stored()).toEqual(before);
    });

    it(`RN-64a: ${name}: atividade removida depois: o desfazer é recusado e não recria a sessão`, async () => {
      const first = await store.execute(make());
      const loaded = await loadManageState(db);
      if (!loaded.ok) throw new Error('estado');
      await createStore(loaded.value).execute(removeActivityUseCase(saved, 1));
      const now = await stored();
      expect(await codeOf(store.execute(first.inverse))).toBe('UNDO_CONFLICT');
      expect(await stored()).toEqual(now);
    });
  }

  it('RN-64a: atividade removida sem tocar a semana (a sessão já tinha saído) = ACTIVITY_NOT_FOUND', async () => {
    await store.execute(removeSavedSession(saved, 2));
    const removed = await store.execute(removeSavedSession(saved, 1));
    const loaded = await loadManageState(db);
    if (!loaded.ok) throw new Error('estado');
    await createStore(loaded.value).execute(removeActivityUseCase(saved, 1));
    expect(await codeOf(store.execute(removed.inverse))).toBe('ACTIVITY_NOT_FOUND');
    expect((await stored())!.sessions).toEqual([]);
  });

  it('RN-04a: fixo criado ou mudado depois no lugar antigo: o desfazer não põe a sessão sobre ele', async () => {
    const old = (await stored())!.sessions[0]!;
    const moved = await store.execute(moveSavedSession(saved, old.id, 5, h(20)));
    const now = await stored();
    const fixed = await createFixed(db, { title: 'Curso', typeId: 2, days: [old.day], start: old.start, end: old.start + 60 }, saved.clock.nowSeconds());
    if (!fixed.ok) throw new Error('fixo');
    expect(await codeOf(store.execute(moved.inverse))).toBe('SESSION_OVER_FIXED');
    expect(await stored()).toEqual(now);
    // o fixo sai do lugar: o mesmo inverso volta a valer
    const gone = await updateFixed(db, fixed.value[0]!.id, { days: [((old.day + 1) % 7) as DayOfWeek] }, saved.clock.nowSeconds());
    expect(gone.ok).toBe(true);
    await store.execute(moved.inverse);
    expect((await stored())!.sessions[0]).toEqual(old);
  });

  it('RN-64a: semana apagada depois do passo não é recriada pelo desfazer', async () => {
    const moved = await store.execute(moveSavedSession(saved, 1, 5, h(20)));
    await removeWeek(db, MONDAY);
    expect(await codeOf(store.execute(moved.inverse))).toBe('UNDO_CONFLICT');
    expect(await stored()).toBeNull();
  });

  it('RN-64a: passo que não gravou nada: desfazer não apaga a semana montada depois', async () => {
    const empty = createStore(await loadWeek(saved, '2026-12-28'));
    const loaded = await loadManageState(db);
    if (!loaded.ok) throw new Error('estado');
    await createStore(loaded.value).execute(removeActivityUseCase(saved, 1));
    const nothing = await empty.execute(buildSavedWeek(saved));
    await createActivity(db, { title: 'Leitura', typeId: 4, sessions: 1, sessionMinutes: 30, priority: 'media', window: null, windowStrict: false }, saved.clock.nowSeconds());
    await empty.execute(buildSavedWeek(saved));
    const built = await getWeek(db, '2026-12-28');
    expect(built).toMatchObject({ ok: true, value: { weekStart: '2026-12-28' } });
    await empty.execute(nothing.inverse);
    expect(await getWeek(db, '2026-12-28')).toEqual(built);
  });

  it('RN-05b: sobreposição na semana gravada pede confirmação, grava com ela e nada muda sem ela', async () => {
    const [a, b] = (await stored())!.sessions;
    const before = await stored();
    expect(await codeOf(store.execute(moveSavedSession(saved, b!.id, a!.day, a!.start)))).toBe('NEEDS_CONFIRMATION');
    expect(await stored()).toEqual(before);
    await store.execute(moveSavedSession(saved, b!.id, a!.day, a!.start, { confirmed: ['overlap_session'] }));
    expect((await stored())!.adjustments).toBe(1);
  });
});
