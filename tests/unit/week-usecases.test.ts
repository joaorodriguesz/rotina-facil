// Casos de uso da semana: travar, propor de novo e ajustes manuais com contagem (T-027; RF-10, RF-11, RN-25, RN-27, RN-28, D-25, RF-17).
// Sem persistência (semana e sessões gravadas vêm em T-029/T-030): o estado é `WeekPlan` em memória e o contexto vem por porta.
// Citam `RN-25a`, `RN-27a` e `RN-28a` (parciais): aceitar e congelar o contador (RN-26), gravar a semana e a tela são de outras tarefas.
import { describe, expect, it } from 'vitest';
import {
  addSessionUseCase,
  changeDurationUseCase,
  createStore,
  emptyWeekPlan,
  moveSessionUseCase,
  removeSessionUseCase,
  reproposeUseCase,
  setSessionLocked,
  WeekUseCaseError,
} from '../../src/app';
import type { Store, UseCase, WeekDeps, WeekErrorCode, WeekPlan } from '../../src/app';
import { propose, type DayOfWeek, type ProposalActivity, type ProposalInput, type Session } from '../../src/domain';

const h = (hh: number, mm = 0): number => hh * 60 + mm;
const ALL: readonly DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];
const act = (id: number, over: Partial<ProposalActivity> = {}): ProposalActivity => ({
  id,
  sessions: 1,
  minutes: 60,
  priority: 'media',
  windows: [],
  strict: false,
  ...over,
});
const CONTEXT: ProposalInput = {
  week: { activeDays: ALL, activeStart: h(6), activeEnd: h(22), minGap: 0 },
  fixed: [{ id: 1, days: [0, 1, 2, 3, 4], start: h(9), end: h(18) }],
  activities: [act(1, { sessions: 3 }), act(2, { minutes: 45 })],
};

/** Monta o `WeekPlan` da primeira proposta (semente 0) com IDs 1..n, como a "primeira Montar semana" (T-029) fará. */
function planOf(context: ProposalInput, seed = 0): WeekPlan {
  const r = propose(context, seed);
  if (!r.ok) throw new Error('entrada recusada');
  const sessions: Session[] = r.value.sessions.map((p, i) => ({
    id: i + 1,
    activityId: p.activityId,
    day: p.day,
    start: p.start,
    minutes: p.end - p.start,
    locked: false,
    manual: false,
    needsReadjust: false,
    reason: p.outsideWindow ? 'fora_da_janela' : 'sem_janela',
  }));
  return { seed, adjustments: 0, sessions, unplaced: r.value.unplaced, nextSessionId: sessions.length + 1 };
}
const deps = (context: ProposalInput = CONTEXT): WeekDeps => ({ context: () => context });
const sessionById = (plan: WeekPlan, id: number): Session => {
  const s = plan.sessions.find((x) => x.id === id);
  if (!s) throw new Error('sessão ausente');
  return s;
};
async function codeOf(p: Promise<unknown>): Promise<WeekErrorCode | 'sem erro'> {
  try {
    await p;
    return 'sem erro';
  } catch (e) {
    return e instanceof WeekUseCaseError ? e.code : 'sem erro';
  }
}
function createPrng(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n: number): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}
/** Executa, confere o `adjustDelta` e devolve o inverso para o teste desfazer. */
async function exec(store: Store<WeekPlan>, uc: UseCase<WeekPlan>): Promise<{ inverse: UseCase<WeekPlan>; delta: number }> {
  const before = store.getState();
  const r = await store.execute(uc);
  expect(Object.is(r.adjustDelta, -0)).toBe(false);
  expect(store.getState().adjustments - before.adjustments).toBe(r.adjustDelta);
  return { inverse: r.inverse, delta: r.adjustDelta };
}

describe('RN-28a: contagem de ajustes por operação (D-25) e inverso exato (RF-17)', () => {
  // Sessão 1 = atividade 1 (seg 06:00), 2 = atividade 1 (qua), 3 = atividade 1 (sex), 4 = atividade 2.
  const table: ReadonlyArray<{ name: string; delta: number; make: () => UseCase<WeekPlan> }> = [
    { name: 'mover = 1', delta: 1, make: () => moveSessionUseCase(deps(), 1, 0, h(19)) },
    { name: 'mover para outro dia = 1', delta: 1, make: () => moveSessionUseCase(deps(), 1, 5, h(10)) },
    { name: 'duração = 1', delta: 1, make: () => changeDurationUseCase(deps(), 1, 90, { confirmed: ['overlap_session'] }) },
    { name: 'remover = 1', delta: 1, make: () => removeSessionUseCase(1) },
    { name: 'adicionar = 1', delta: 1, make: () => addSessionUseCase(deps(), 2, 6, h(10), 30) },
    { name: 'travar = 0', delta: 0, make: () => setSessionLocked(1, true) },
    { name: 'destravar = 0', delta: 0, make: () => setSessionLocked(1, false) },
    { name: 'propor de novo = 0', delta: 0, make: () => reproposeUseCase(deps()) },
  ];
  for (const row of table) {
    it(`RN-28a: ${row.name}; o inverso restaura o estado exato e devolve a contagem`, async () => {
      const initial = planOf(CONTEXT);
      const store = createStore(initial);
      const { inverse, delta } = await exec(store, row.make());
      expect(delta).toBe(row.delta);
      const after = store.getState();
      expect(inverse.adjustDelta).toBe(0 - row.delta);
      const undone = await exec(store, inverse);
      expect(undone.delta).toBe(0 - row.delta);
      expect(store.getState()).toEqual(initial);
      // refazer pelo inverso do inverso volta ao estado depois da operação (inclusive a contagem)
      await exec(store, undone.inverse);
      expect(store.getState()).toEqual(after);
    });
  }

  it('RN-28a: mover a mesma sessão duas vezes seguidas = 2 ajustes, sem destravar', async () => {
    const store = createStore(planOf(CONTEXT));
    await exec(store, moveSessionUseCase(deps(), 1, 0, h(19)));
    await exec(store, moveSessionUseCase(deps(), 1, 0, h(20)));
    expect(store.getState().adjustments).toBe(2);
    expect(sessionById(store.getState(), 1)).toMatchObject({ start: h(20), locked: true });
  });

  it('RN-28a: mover a mesma sessão duas vezes conta 2 (e destravar entre elas não conta)', async () => {
    const store = createStore(planOf(CONTEXT));
    await exec(store, moveSessionUseCase(deps(), 1, 0, h(19)));
    expect(store.getState().adjustments).toBe(1);
    await exec(store, setSessionLocked(1, false));
    await exec(store, moveSessionUseCase(deps(), 1, 0, h(20)));
    expect(store.getState().adjustments).toBe(2);
  });

  it('RN-28a: 3 operações contadas = 3 ajustes (meta H2) e desfazer as 3 volta a 0', async () => {
    const store = createStore(planOf(CONTEXT));
    const undo: UseCase<WeekPlan>[] = [];
    undo.push((await exec(store, moveSessionUseCase(deps(), 1, 0, h(19)))).inverse);
    undo.push((await exec(store, changeDurationUseCase(deps(), 2, 30))).inverse);
    undo.push((await exec(store, removeSessionUseCase(4))).inverse);
    expect(store.getState().adjustments).toBe(3);
    for (const u of undo.reverse()) await exec(store, u);
    expect(store.getState().adjustments).toBe(0);
  });

  it('RN-28a: travar e destravar não mudam a contagem nem a posição; só a marca', async () => {
    const store = createStore(planOf(CONTEXT));
    const before = sessionById(store.getState(), 2);
    await exec(store, setSessionLocked(2, true));
    expect(sessionById(store.getState(), 2)).toEqual({ ...before, locked: true });
    expect(store.getState().adjustments).toBe(0);
    await exec(store, setSessionLocked(2, false));
    expect(sessionById(store.getState(), 2)).toEqual(before);
  });

  it('RN-28a: contagem passa de 10.000 = LIMIT_REACHED (limite do DATA_MODEL) e nada muda', async () => {
    const initial = { ...planOf(CONTEXT), adjustments: 10000 };
    const store = createStore(initial);
    expect(await codeOf(store.execute(removeSessionUseCase(1)))).toBe('LIMIT_REACHED');
    expect(store.getState()).toEqual(initial);
  });
});

describe('RN-25a: ajuste manual trava a sessão; só o recálculo respeita a trava', () => {
  it('RN-25a: mover, mudar duração e "fixar aqui" travam; a sessão fica manual com motivo "ajuste_manual"', async () => {
    const store = createStore(planOf(CONTEXT));
    await exec(store, moveSessionUseCase(deps(), 1, 0, h(19)));
    expect(sessionById(store.getState(), 1)).toMatchObject({ day: 0, start: h(19), minutes: 60, locked: true, manual: true, reason: 'ajuste_manual' });
    await exec(store, changeDurationUseCase(deps(), 2, 90));
    expect(sessionById(store.getState(), 2)).toMatchObject({ minutes: 90, locked: true, manual: true });
  });

  it('mudar só a duração mantém "fora da preferência" enquanto a sessão não couber na janela', async () => {
    const context: ProposalInput = { ...CONTEXT, activities: [act(1, { windows: [{ start: h(18), end: h(22) }] })] };
    const plan = planOf(context);
    const outside = { ...plan.sessions[0]!, start: h(21, 30), minutes: 60, reason: 'fora_da_janela' as const };
    const store = createStore({ ...plan, sessions: [outside] });
    await exec(store, changeDurationUseCase(deps(context), outside.id, 45, { confirmed: ['outside_day'] }));
    expect(sessionById(store.getState(), outside.id).reason).toBe('fora_da_janela');
    await exec(store, changeDurationUseCase(deps(context), outside.id, 30));
    expect(sessionById(store.getState(), outside.id).reason).toBe('ajuste_manual');
  });

  it('RN-25a: sessão travada pode ser movida, redimensionada e removida pela pessoa (G1); mover e duração a mantêm travada', async () => {
    const store = createStore(planOf(CONTEXT));
    await exec(store, setSessionLocked(1, true));
    await exec(store, moveSessionUseCase(deps(), 1, 1, h(19)));
    expect(sessionById(store.getState(), 1)).toMatchObject({ day: 1, start: h(19), locked: true });
    await exec(store, changeDurationUseCase(deps(), 1, 30));
    expect(sessionById(store.getState(), 1)).toMatchObject({ minutes: 30, locked: true });
    expect(store.getState().adjustments).toBe(2);
  });

  it('RN-25a: remover sessão travada funciona e o inverso a restaura travada', async () => {
    const store = createStore(planOf(CONTEXT));
    await exec(store, setSessionLocked(1, true));
    const before = store.getState();
    const { inverse } = await exec(store, removeSessionUseCase(1));
    expect(store.getState().sessions.some((x) => x.id === 1)).toBe(false);
    await exec(store, inverse);
    expect(store.getState()).toEqual(before);
    expect(sessionById(store.getState(), 1).locked).toBe(true);
  });

  it('RN-25a: setSessionLocked recusa valor não booleano (INVALID_INPUT) e nada muda', async () => {
    const initial = planOf(CONTEXT);
    const store = createStore(initial);
    expect(await codeOf(store.execute(setSessionLocked(1, 'x' as unknown as boolean)))).toBe('INVALID_INPUT');
    expect(store.getState()).toEqual(initial);
  });

  it('RN-25a: propor de novo mantém as travadas exatamente onde estão e só recalcula as outras (sementes 1..15)', async () => {
    const context: ProposalInput = { ...CONTEXT, activities: [act(1, { sessions: 3 }), act(2, { minutes: 45 }), act(3, { minutes: 30 })] };
    const store = createStore(planOf(context));
    await exec(store, moveSessionUseCase(deps(context), 1, 0, h(19)));
    await exec(store, setSessionLocked(2, true));
    const lockedBefore = store.getState().sessions.filter((s) => s.locked);
    expect(lockedBefore.map((s) => s.id)).toEqual([1, 2]);
    const movableBefore = store.getState().sessions.filter((s) => !s.locked);
    for (let i = 0; i < 15; i += 1) {
      const r = await store.execute(reproposeUseCase(deps(context))).then(
        () => 'ok',
        (e: unknown) => (e instanceof WeekUseCaseError ? e.code : 'erro'),
      );
      expect(['ok', 'ONLY_ARRANGEMENT']).toContain(r);
      const now = store.getState();
      for (const l of lockedBefore) expect(sessionById(now, l.id)).toEqual(l);
      expect(now.sessions.length).toBe(lockedBefore.length + movableBefore.length); // conservação
      expect(now.adjustments).toBe(1); // propor não conta
    }
    expect(store.getState().seed).toBeGreaterThan(0);
  });

  it('RN-25a: mudança manual nunca recalcula as outras sessões sozinha', async () => {
    const store = createStore(planOf(CONTEXT));
    const others = store.getState().sessions.filter((s) => s.id !== 1);
    await exec(store, moveSessionUseCase(deps(), 1, 0, h(19)));
    await exec(store, removeSessionUseCase(4));
    expect(store.getState().sessions.filter((s) => s.id !== 1)).toEqual(others.filter((s) => s.id !== 4));
    expect(store.getState().seed).toBe(0);
  });
});

describe('RN-27a: propor de novo no caso de uso', () => {
  it('RN-27a: semente sobe, disposição muda, IDs das sessões são reaproveitados e o inverso restaura a proposta e a semente', async () => {
    const initial = planOf(CONTEXT);
    const store = createStore(initial);
    const { inverse } = await exec(store, reproposeUseCase(deps()));
    const after = store.getState();
    expect(after.seed).toBeGreaterThan(0);
    expect(after.seed).toBeLessThanOrEqual(10);
    expect(after.sessions.map((s) => s.id)).toEqual(initial.sessions.map((s) => s.id));
    expect(after.sessions.map((s) => `${s.day}:${s.start}`)).not.toEqual(initial.sessions.map((s) => `${s.day}:${s.start}`));
    await exec(store, inverse);
    expect(store.getState()).toEqual(initial);
  });

  it('RN-27a: única disposição possível = ONLY_ARRANGEMENT, o estado não muda e nada é notificado', async () => {
    const context: ProposalInput = { ...CONTEXT, activities: [act(1, { windows: [{ start: h(18), end: h(19) }], strict: true })] };
    const initial = planOf(context);
    const store = createStore(initial);
    let notified = 0;
    store.subscribe(() => (notified += 1));
    expect(await codeOf(store.execute(reproposeUseCase(deps(context))))).toBe('ONLY_ARRANGEMENT');
    expect(store.getState()).toEqual(initial);
    expect(notified).toBe(0);
  });

  it('RN-27a: o resultado é função de (entradas, semente): dois caminhos até a mesma semente dão as mesmas sessões', async () => {
    const a = createStore(planOf(CONTEXT));
    const b = createStore(planOf(CONTEXT));
    await a.execute(reproposeUseCase(deps()));
    await b.execute(reproposeUseCase(deps()));
    expect(a.getState()).toEqual(b.getState());
  });

  it('RN-27a: sessão de atividade removida do contexto = INVALID_INPUT (nada é descartado em silêncio)', async () => {
    const initial = planOf(CONTEXT);
    const store = createStore(initial);
    const sem2: ProposalInput = { ...CONTEXT, activities: [act(1, { sessions: 3 })] };
    expect(await codeOf(store.execute(reproposeUseCase(deps(sem2))))).toBe('INVALID_INPUT');
    expect(store.getState()).toEqual(initial);
  });

  it('RN-27a: sessão destravada a mais (sobra de adicionar manual) fica onde está, não é descartada', async () => {
    const store = createStore(planOf(CONTEXT));
    await exec(store, addSessionUseCase(deps(), 2, 6, h(10), 30)); // atividade 2 pede 1 e passa a ter 2
    await exec(store, setSessionLocked(5, false));
    const extra = sessionById(store.getState(), 5);
    const count = store.getState().sessions.length;
    await store.execute(reproposeUseCase(deps())).catch(() => undefined);
    expect(store.getState().sessions).toHaveLength(count);
    expect(store.getState().sessions.some((s) => s.activityId === 2 && s.day === extra.day && s.start === extra.start)).toBe(true);
  });
});

describe('RN-28a: validação mínima dos ajustes (grade, 24 h, sessão sobre fixo, RN-05a)', () => {
  const rejects: ReadonlyArray<{ name: string; code: WeekErrorCode; make: () => UseCase<WeekPlan> }> = [
    { name: 'mover sobre o trabalho', code: 'SESSION_OVER_FIXED', make: () => moveSessionUseCase(deps(), 1, 0, h(10)) },
    { name: 'mover encostando no início do trabalho dentro dele', code: 'SESSION_OVER_FIXED', make: () => moveSessionUseCase(deps(), 1, 0, h(8, 30)) },
    { name: 'mover fora da grade de 15 min', code: 'INVALID_PLACEMENT', make: () => moveSessionUseCase(deps(), 1, 0, h(19, 7)) },
    { name: 'mover para dia inválido', code: 'INVALID_PLACEMENT', make: () => moveSessionUseCase(deps(), 1, 7 as DayOfWeek, h(19)) },
    { name: 'mover passando da meia-noite', code: 'INVALID_PLACEMENT', make: () => moveSessionUseCase(deps(), 1, 5, h(23, 30)) },
    { name: 'mover para o mesmo lugar', code: 'NO_CHANGE', make: () => moveSessionUseCase(deps(), 1, 0, h(6)) },
    { name: 'duração igual', code: 'NO_CHANGE', make: () => changeDurationUseCase(deps(), 1, 60) },
    { name: 'duração de 10 min', code: 'INVALID_PLACEMENT', make: () => changeDurationUseCase(deps(), 1, 10) },
    { name: 'duração acima de 8 h', code: 'INVALID_PLACEMENT', make: () => changeDurationUseCase(deps(), 1, 495) },
    { name: 'duração que invade o trabalho', code: 'SESSION_OVER_FIXED', make: () => changeDurationUseCase(deps(), 1, 240) },
    { name: 'duração NaN', code: 'INVALID_PLACEMENT', make: () => changeDurationUseCase(deps(), 1, Number.NaN) },
    { name: 'sessão inexistente', code: 'SESSION_NOT_FOUND', make: () => moveSessionUseCase(deps(), 99, 0, h(19)) },
    { name: 'remover inexistente', code: 'SESSION_NOT_FOUND', make: () => removeSessionUseCase(99) },
    { name: 'travar inexistente', code: 'SESSION_NOT_FOUND', make: () => setSessionLocked(99, true) },
    { name: 'adicionar atividade inexistente', code: 'ACTIVITY_NOT_FOUND', make: () => addSessionUseCase(deps(), 99, 6, h(10), 30) },
    { name: 'adicionar sobre o trabalho', code: 'SESSION_OVER_FIXED', make: () => addSessionUseCase(deps(), 2, 0, h(10), 30) },
    { name: 'adicionar com duração fora da grade', code: 'INVALID_PLACEMENT', make: () => addSessionUseCase(deps(), 2, 6, h(10), 20) },
  ];
  for (const row of rejects) {
    it(`RN-28a: ${row.name} = ${row.code}, sem mudar o estado nem a contagem`, async () => {
      const initial = planOf(CONTEXT);
      const store = createStore(initial);
      expect(await codeOf(store.execute(row.make()))).toBe(row.code);
      expect(store.getState()).toEqual(initial);
    });
  }

  it('RN-28a: sessão sobre sessão é permitida com confirmação e mais de uma por dia só manual (regra de uma por dia)', async () => {
    const store = createStore(planOf(CONTEXT));
    const s1 = sessionById(store.getState(), 1);
    await exec(store, addSessionUseCase(deps(), 1, s1.day, s1.start, 60, { confirmed: ['overlap_session'] }));
    const added = sessionById(store.getState(), 5);
    expect(added).toMatchObject({ activityId: 1, day: s1.day, start: s1.start, locked: true, manual: true });
    expect(store.getState().nextSessionId).toBe(6);
  });

  it('RN-28a: adicionar com a contagem em 9.999 vai a 10.000 e em 10.000 = LIMIT_REACHED', async () => {
    const at = { ...planOf(CONTEXT), adjustments: 9999 };
    const store = createStore(at);
    await exec(store, addSessionUseCase(deps(), 1, 6, h(10), 30));
    expect(store.getState().adjustments).toBe(10000);
    const full = store.getState();
    expect(await codeOf(store.execute(addSessionUseCase(deps(), 1, 6, h(12), 30)))).toBe('LIMIT_REACHED');
    expect(store.getState()).toEqual(full);
  });

  it('RN-28a: adicionar passa de 100 sessões = LIMIT_REACHED (limite da semana)', async () => {
    const full: WeekPlan = {
      ...emptyWeekPlan(101),
      sessions: Array.from({ length: 100 }, (_, i) => ({
        id: i + 1,
        activityId: 1,
        day: (i % 7) as DayOfWeek,
        start: h(19),
        minutes: 15,
        locked: true,
        manual: true,
        needsReadjust: false,
        reason: 'ajuste_manual' as const,
      })),
    };
    const store = createStore(full);
    expect(await codeOf(store.execute(addSessionUseCase(deps(), 1, 6, h(10), 30)))).toBe('LIMIT_REACHED');
    expect(store.getState()).toEqual(full);
  });
});

describe('RN-25a e RN-28a: propriedades sobre sequências de operações', () => {
  it('RN-28a: 200 sequências aleatórias; desfazer todas na ordem inversa restaura o estado exato, e a contagem = operações que contam', async () => {
    const rnd = createPrng(2703);
    for (let n = 0; n < 200; n += 1) {
      const initial = planOf(CONTEXT, rnd(5));
      const store = createStore(initial);
      const undo: UseCase<WeekPlan>[] = [];
      let counted = 0;
      for (let step = 0; step < 8; step += 1) {
        const state = store.getState();
        const ids = state.sessions.map((s) => s.id);
        const id = ids[rnd(ids.length)] ?? 1;
        const day = rnd(7) as DayOfWeek;
        const pick = rnd(6);
        const uc: UseCase<WeekPlan> =
          pick === 0
            ? moveSessionUseCase(deps(), id, day, h(18) + 15 * rnd(12))
            : pick === 1
              ? changeDurationUseCase(deps(), id, 15 * (1 + rnd(12)))
              : pick === 2
                ? removeSessionUseCase(id)
                : pick === 3
                  ? addSessionUseCase(deps(), 1 + rnd(2), day, h(18) + 15 * rnd(12), 15 * (1 + rnd(4)))
                  : pick === 4
                    ? setSessionLocked(id, rnd(2) === 0)
                    : reproposeUseCase(deps());
        try {
          const r = await store.execute(uc);
          undo.push(r.inverse);
          counted += r.adjustDelta;
        } catch (e) {
          expect(e).toBeInstanceOf(WeekUseCaseError);
        }
        expect(store.getState().adjustments).toBe(counted);
        expect(store.getState().adjustments).toBeGreaterThanOrEqual(0);
      }
      for (const u of undo.reverse()) await store.execute(u);
      expect(store.getState()).toEqual(initial);
    }
  });

  it('RN-25a: propriedade: sessão travada nunca muda de posição por propor de novo, em 100 semanas', async () => {
    const rnd = createPrng(2704);
    for (let n = 0; n < 100; n += 1) {
      const store = createStore(planOf(CONTEXT, rnd(4)));
      for (const s of store.getState().sessions) if (rnd(2) === 0) await store.execute(setSessionLocked(s.id, true));
      const locked = store.getState().sessions.filter((s) => s.locked);
      for (let k = 0; k < 4; k += 1) await store.execute(reproposeUseCase(deps())).catch(() => undefined);
      for (const l of locked) expect(sessionById(store.getState(), l.id)).toEqual(l);
    }
  });
});
