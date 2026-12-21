import { describe, expect, it } from 'vitest';
import {
  createPrng,
  intervalsOverlap,
  propose,
  type DayOfWeek,
  type Priority,
  type ProposalActivity,
  type ProposalFixed,
  type ProposalInput,
  type ProposalWeek,
} from '../../src/domain';

const h = (hh: number, mm = 0): number => hh * 60 + mm;
const ALL: readonly DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];
const WEEK: ProposalWeek = { activeDays: ALL, activeStart: h(6), activeEnd: h(22), minGap: 0 };
const WORK: ProposalFixed = { id: 1, days: [0, 1, 2, 3, 4], start: h(9), end: h(18) };

function act(id: number, over: Partial<ProposalActivity> = {}): ProposalActivity {
  return { id, sessions: 1, minutes: 60, priority: 'media', windows: [], strict: false, ...over };
}
function run(input: ProposalInput, seed = 0) {
  const r = propose(input, seed);
  if (!r.ok) throw new Error('entrada recusada');
  return r.value;
}
const slots = (input: ProposalInput, seed = 0): string[] =>
  run(input, seed).sessions.map((s) => `${s.activityId}:${s.day}:${s.start}-${s.end}`);

describe('RF-08 e RN-21: oráculo do PRD (Trabalho seg-sex 09-18, Academia 1h 3 vezes à noite)', () => {
  it('RN-21: resulta em seg, qua e sex 18:00-19:00, sem sobras', () => {
    const out = run({ week: WEEK, fixed: [WORK], activities: [act(7, { sessions: 3, windows: [{ start: h(18), end: h(22) }] })] });
    expect(out.sessions.map((s) => [s.day, s.start, s.end, s.outsideWindow])).toEqual([
      [0, h(18), h(19), false],
      [2, h(18), h(19), false],
      [4, h(18), h(19), false],
    ]);
    expect(out.unplaced).toEqual([]);
  });
});

describe('RN-21: dias-alvo por quantidade de sessões (semana livre, 7 dias ativos)', () => {
  const CASES: ReadonlyArray<readonly [number, number[]]> = [
    [1, [0]], [2, [0, 3]], [3, [0, 2, 4]], [4, [0, 1, 3, 4]], [5, [0, 1, 2, 3, 4]], [6, [0, 1, 2, 3, 4, 5]], [7, [0, 1, 2, 3, 4, 5, 6]],
  ];
  it.each(CASES)('RN-21: k=%i vai aos dias-alvo %j', (k, days) => {
    const out = run({ week: WEEK, fixed: [], activities: [act(1, { sessions: k })] });
    expect(out.sessions.map((s) => s.day)).toEqual(days);
    expect(out.sessions.every((s) => s.start === h(6))).toBe(true);
  });

  it('RN-21: empate de distância ao dia-alvo vai ao dia mais cedo, não ao menos carregado (D-44)', () => {
    // k=2, dias ativos ter, qua, sex, sab: alvo da 2ª é qui (3); qua (2) e sex (4) empatam a 1 dia. Qua carregada, sex vazia.
    const week: ProposalWeek = { ...WEEK, activeDays: [1, 2, 4, 5] };
    const fixed: ProposalFixed = { id: 2, days: [2], start: h(6), end: h(20) };
    const out = run({ week, fixed: [fixed], activities: [act(1, { sessions: 2, minutes: 60 })] });
    expect(out.sessions.map((s) => `${s.day}:${s.start}`)).toEqual([`1:${h(6)}`, `2:${h(20)}`]);
  });

  it('RN-21: sessões seguintes preferem o início da primeira (hábito)', () => {
    // Quarta tem fixo 18:00-19:00; primeira sessão seg 18:00; a de qua não pode 18:00 e vai a 19:00; a de sex volta a 18:00.
    const fixed: ProposalFixed = { id: 2, days: [2], start: h(18), end: h(19) };
    const out = run({ week: WEEK, fixed: [WORK, fixed], activities: [act(1, { sessions: 3, windows: [{ start: h(18), end: h(22) }] })] });
    expect(out.sessions.map((s) => `${s.day}:${s.start}`)).toEqual([`0:${h(18)}`, `2:${h(19)}`, `4:${h(18)}`]);
  });

  it('RN-21: a ordem de cadastro ao entrar não muda a saída e a semente 0 é a mesma sempre', () => {
    const acts = [act(3, { priority: 'baixa', sessions: 2 }), act(1, { priority: 'alta', sessions: 3 }), act(2, { sessions: 2 })];
    const a = run({ week: WEEK, fixed: [WORK], activities: acts });
    const b = run({ week: WEEK, fixed: [WORK], activities: [...acts].reverse() });
    expect(b).toEqual(a);
    expect(run({ week: WEEK, fixed: [WORK], activities: acts })).toEqual(a);
  });
});

describe('RN-21, RN-27a e D-44: desempate por semente (s mod m, em ordem de início, mesmo dia)', () => {
  // Janela 18-22, 1 h, seg livre depois das 18: 13 inícios empatados (18:00..21:00 de 15 em 15).
  const input: ProposalInput = { week: WEEK, fixed: [WORK], activities: [act(1, { windows: [{ start: h(18), end: h(22) }] })] };
  const CASES: ReadonlyArray<readonly [number, number]> = [
    [0, h(18)], [1, h(18, 15)], [2, h(18, 30)], [4, h(19)], [12, h(21)], [13, h(18)], [14, h(18, 15)], [27, h(18, 15)],
  ];
  it.each(CASES)('RN-27a: semente %i começa às %i', (seed, start) => {
    const out = run(input, seed);
    expect(out.sessions).toHaveLength(1);
    expect(out.sessions[0]!.day).toBe(0);
    expect(out.sessions[0]!.start).toBe(start);
  });

  it('RN-27a: sem empate (um só horário possível) toda semente dá a mesma proposta', () => {
    const tight: ProposalInput = { week: { ...WEEK, activeStart: h(18), activeEnd: h(19) }, fixed: [], activities: [act(1)] };
    for (const s of [0, 1, 5, 99]) expect(slots(tight, s)).toEqual(slots(tight, 0));
  });

  it('RN-21: mesmas entradas e mesma semente repetem a mesma proposta', () => {
    for (const s of [0, 3, 8]) expect(run(input, s)).toEqual(run(input, s));
  });

  it('D-44: a semente nunca troca o dia, só o horário', () => {
    const acts = [act(1, { sessions: 3, windows: [{ start: h(18), end: h(22) }] })];
    const days = (s: number): DayOfWeek[] => run({ week: WEEK, fixed: [WORK], activities: acts }, s).sessions.map((x) => x.day);
    for (const s of [1, 2, 7, 11]) expect(days(s)).toEqual(days(0));
  });

  it('D-44: o PRNG de semente é reproduzível e não usa aleatório do sistema', () => {
    const a = createPrng(42);
    const b = createPrng(42);
    const seq = (g: (n: number) => number): number[] => Array.from({ length: 20 }, () => g(1000));
    expect(seq(a)).toEqual(seq(b));
    expect(seq(createPrng(43))).not.toEqual(seq(createPrng(42)));
    expect(seq(createPrng(1)).every((x) => x >= 0 && x < 1000)).toBe(true);
  });
});

describe('RN-03, RN-04 e RN-05a: nenhuma sessão sobre fixo (nem sobre outra sessão, nem fora do dia ativo)', () => {
  const CASES: ReadonlyArray<readonly [string, ProposalFixed[], number]> = [
    ['trabalho 9-18', [WORK], 60],
    ['dois fixos sobrepostos entre si', [{ id: 1, days: [0], start: h(6), end: h(14) }, { id: 2, days: [0], start: h(12), end: h(21) }], 60],
    ['fixo encostando no início do dia', [{ id: 1, days: [0], start: h(6), end: h(10) }], 60],
  ];
  it.each(CASES)('RN-05a: %s', (_n, fixed, minutes) => {
    const out = run({ week: WEEK, fixed, activities: [act(1, { sessions: 7, minutes }), act(2, { sessions: 7, minutes: 120 })] });
    for (const s of out.sessions) {
      for (const f of fixed.filter((x) => x.days.includes(s.day))) expect(intervalsOverlap(s, f)).toBe(false);
    }
    for (const a of out.sessions) for (const b of out.sessions) if (a !== b && a.day === b.day) expect(intervalsOverlap(a, b)).toBe(false);
  });

  it('RN-03 e RN-04: o fixo não aparece na saída, não é movido e o dia inteiro ocupado não recebe sessão', () => {
    const full: ProposalFixed = { id: 9, days: [0], start: 0, end: 1440 };
    const input: ProposalInput = { week: WEEK, fixed: [full], activities: [act(1, { sessions: 7 })] };
    const out = run(input);
    expect(out.sessions.some((s) => s.day === 0)).toBe(false);
    expect(out.sessions).toHaveLength(6);
    expect(out.unplaced).toEqual([{ activityId: 1, index: 7, reason: 'no_gap' }]);
    expect(input.fixed[0]).toEqual({ id: 9, days: [0], start: 0, end: 1440 });
  });
});

describe('RN-06: limites do dia ativo e horário já passado', () => {
  it('RN-06: estudar 2 h não é proposto às 23h (nem termina depois do fim do dia)', () => {
    const week: ProposalWeek = { ...WEEK, activeStart: h(20), activeEnd: h(22), activeDays: [0] };
    expect(slots({ week, fixed: [], activities: [act(1, { minutes: 120 })] })).toEqual([`1:0:${h(20)}-${h(22)}`]);
    const late: ProposalWeek = { ...week, activeStart: h(21) };
    const out = run({ week: late, fixed: [], activities: [act(1, { minutes: 120 })] });
    expect(out.sessions).toEqual([]);
    expect(out.unplaced).toEqual([{ activityId: 1, index: 1, reason: 'no_gap' }]);
  });

  const BOUNDS: ReadonlyArray<readonly [string, number, number]> = [
    ['padrão 06-22', h(6), h(22)],
    ['estreito 08-12', h(8), h(12)],
    ['noite 18-24', h(18), 1440],
  ];
  it.each(BOUNDS)('RN-06: toda sessão fica dentro de %s', (_n, s, e) => {
    const out = run({ week: { ...WEEK, activeStart: s, activeEnd: e }, fixed: [], activities: [act(1, { sessions: 7, minutes: 90 }), act(2, { sessions: 7, minutes: 30 })] });
    expect(out.sessions.length).toBeGreaterThan(0);
    expect(out.sessions.every((x) => x.start >= s && x.end <= e)).toBe(true);
  });

  it('RN-06: fixo fora do dia ativo (turno da noite) segue bloqueando e não se perde', () => {
    const night: ProposalFixed[] = [{ id: 1, days: [0], start: h(22), end: 1440 }, { id: 2, days: [0], start: 0, end: h(8) }];
    const out = run({ week: { ...WEEK, activeDays: [0] }, fixed: night, activities: [act(1, { minutes: 60 })] });
    expect(out.sessions.map((s) => [s.start, s.end])).toEqual([[h(8), h(9)]]);
  });

  it('RN-06: horários de hoje já passados não recebem sessões novas, nem dias anteriores', () => {
    const week: ProposalWeek = { ...WEEK, notBefore: { day: 2, minute: h(10, 7) } };
    const out = run({ week, fixed: [], activities: [act(1, { sessions: 7 })] });
    expect(out.sessions.map((s) => `${s.day}:${s.start}`)).toEqual([2, 3, 4, 5, 6].map((d) => `${d}:${h(10, 15)}`));
    expect(out.unplaced.map((u) => u.index)).toEqual([6, 7]);
  });

  it('RN-06: dia ativo parcial: só os dias listados recebem sessão', () => {
    const out = run({ week: { ...WEEK, activeDays: [1, 3] }, fixed: [], activities: [act(1, { sessions: 3 })] });
    expect(out.sessions.map((s) => s.day)).toEqual([1, 3]);
    expect(out.unplaced).toEqual([{ activityId: 1, index: 3, reason: 'no_gap' }]);
  });

  it('RN-08: início de semana na quarta conta posição e "dia mais cedo" a partir dele', () => {
    const out = run({ week: { ...WEEK, weekStartDay: 2 }, fixed: [], activities: [act(1, { sessions: 3 })] });
    expect(out.sessions.map((s) => s.day)).toEqual([2, 4, 6]);
  });
});

describe('RN-07a: intervalo mínimo entre sessão e bloco vizinho (fixo ou sessão)', () => {
  const fixedMorning: ProposalFixed = { id: 1, days: [0], start: h(6), end: h(18) };
  const CASES: ReadonlyArray<readonly [0 | 15 | 30, number]> = [[0, h(18)], [15, h(18, 15)], [30, h(18, 30)]];
  it.each(CASES)('RN-07a: intervalo %i min depois do fixo que termina 18:00 começa às %i', (gap, start) => {
    const week: ProposalWeek = { ...WEEK, activeDays: [0], minGap: gap };
    expect(run({ week, fixed: [fixedMorning], activities: [act(1)] }).sessions[0]!.start).toBe(start);
  });

  it('RN-07a: vale antes do fixo e entre sessões da mesma semana', () => {
    const week: ProposalWeek = { ...WEEK, activeDays: [0], activeStart: h(8), activeEnd: h(12), minGap: 30 };
    const fixed: ProposalFixed = { id: 1, days: [0], start: h(11), end: h(12) };
    const out = run({ week, fixed: [fixed], activities: [act(1, { minutes: 60 }), act(2, { minutes: 60 })] });
    // 1ª: 08:00-09:00; 2ª precisa de 30 min depois (09:30) e deve terminar até 10:30 (30 min antes do fixo): 09:30-10:30.
    expect(out.sessions.map((s) => [s.activityId, s.start, s.end])).toEqual([[1, h(8), h(9)], [2, h(9, 30), h(10, 30)]]);
  });

  it('RN-07a: o intervalo não encolhe o dia nas bordas dele', () => {
    const week: ProposalWeek = { ...WEEK, activeDays: [0], activeStart: h(8), activeEnd: h(9), minGap: 30 };
    expect(slots({ week, fixed: [], activities: [act(1)] })).toEqual([`1:0:${h(8)}-${h(9)}`]);
  });
});

describe('RN-09: lacunas livres sobre a união dos fixos e das sessões já alocadas', () => {
  it('RN-09: fixos 19-21 e 20-22 bloqueiam 19-22; a sessão cabe antes ou depois, nunca dentro', () => {
    const fixed: ProposalFixed[] = [{ id: 1, days: [0], start: h(19), end: h(21) }, { id: 2, days: [0], start: h(20), end: h(22) }];
    const week: ProposalWeek = { ...WEEK, activeDays: [0], activeStart: h(17), activeEnd: h(22) };
    expect(slots({ week, fixed, activities: [act(1, { minutes: 120 })] })).toEqual([`1:0:${h(17)}-${h(19)}`]);
    expect(run({ week, fixed, activities: [act(1, { minutes: 180 })] }).unplaced).toEqual([{ activityId: 1, index: 1, reason: 'no_gap' }]);
  });

  it('RN-09: sessão já alocada bloqueia o mesmo horário para a atividade seguinte', () => {
    const week: ProposalWeek = { ...WEEK, activeDays: [0], activeStart: h(8), activeEnd: h(10) };
    expect(slots({ week, fixed: [], activities: [act(1), act(2)] })).toEqual([`1:0:${h(8)}-${h(9)}`, `2:0:${h(9)}-${h(10)}`]);
  });
});

describe('RN-10a: duração da sessão de 15 min a 8 h, múltiplo de 15', () => {
  const OK: ReadonlyArray<number> = [15, 30, 60, 120, 480];
  it.each(OK)('RN-10a: %i min é proposto com a duração pedida', (m) => {
    const out = run({ week: WEEK, fixed: [], activities: [act(1, { minutes: m })] });
    expect(out.sessions.map((s) => s.end - s.start)).toEqual([m]);
  });
  const BAD: ReadonlyArray<number> = [0, 10, 14, 20, 495, 960, -15, 7.5];
  it.each(BAD)('RN-10a: %f min não é proposto e vai a limite, sem lançar', (m) => {
    const out = run({ week: WEEK, fixed: [], activities: [act(1, { minutes: m })] });
    expect(out.sessions).toEqual([]);
    expect(out.unplaced).toEqual([{ activityId: 1, index: 1, reason: 'limit' }]);
  });
  it('RN-10a: 8 h caem num dia livre de 06-22 e 8 h + 15 min não', () => {
    expect(run({ week: WEEK, fixed: [], activities: [act(1, { minutes: 480, sessions: 2 })] }).sessions).toHaveLength(2);
  });
});

describe('RN-11a: no máximo uma sessão por dia por atividade; 1 a 7 sessões', () => {
  it('RN-11a: 3 sessões com só 2 dias livres: 2 alocadas em dias distintos, 1 sem lacuna', () => {
    const week: ProposalWeek = { ...WEEK, activeDays: [1, 4] };
    const out = run({ week, fixed: [], activities: [act(1, { sessions: 3, minutes: 30 })] });
    expect(new Set(out.sessions.map((s) => s.day)).size).toBe(2);
    expect(out.unplaced).toEqual([{ activityId: 1, index: 3, reason: 'no_gap' }]);
  });
  const COUNTS: ReadonlyArray<readonly [number, number, number]> = [[1, 1, 0], [7, 7, 0], [8, 7, 1], [0, 0, 1], [-1, 0, 1]];
  it.each(COUNTS)('RN-11a: pedido de %i sessões = %i alocadas, %i em limite', (req, placed, limit) => {
    const out = run({ week: WEEK, fixed: [], activities: [act(1, { sessions: req, minutes: 15 })] });
    expect(out.sessions).toHaveLength(placed);
    expect(out.unplaced.filter((u) => u.reason === 'limit')).toHaveLength(limit);
  });
  it('RN-73: a 101ª sessão da semana não é proposta e vai a limite (nunca em silêncio)', () => {
    const acts = Array.from({ length: 15 }, (_v, i) => act(i + 1, { sessions: 7, minutes: 15 }));
    const out = run({ week: WEEK, fixed: [], activities: acts });
    expect(out.sessions).toHaveLength(100);
    expect(out.unplaced).toHaveLength(5);
    expect(out.unplaced.every((u) => u.reason === 'limit')).toBe(true);
  });
});

describe('RN-12a: janela preferida pontua mas não proíbe', () => {
  const week: ProposalWeek = { ...WEEK, activeDays: [0] };
  it('RN-12a: usa a janela quando há espaço, mesmo havendo horário mais cedo', () => {
    const out = run({ week, fixed: [], activities: [act(1, { windows: [{ start: h(17), end: h(21) }] })] });
    expect(out.sessions[0]).toMatchObject({ start: h(17), outsideWindow: false });
  });
  it('RN-12a: com várias janelas, vale a primeira com espaço e dentro dela o início mais cedo', () => {
    const fixed: ProposalFixed = { id: 1, days: [0], start: h(6), end: h(9) };
    const out = run({ week, fixed: [fixed], activities: [act(1, { windows: [{ start: h(6), end: h(9) }, { start: h(17), end: h(21) }] })] });
    expect(out.sessions[0]).toMatchObject({ start: h(17), outsideWindow: false });
  });
  it('RN-12a: sessão só parcialmente dentro da janela conta como fora', () => {
    const fixed: ProposalFixed = { id: 1, days: [0], start: h(6), end: h(20) };
    const out = run({ week, fixed: [fixed], activities: [act(1, { windows: [{ start: h(19), end: h(21) }] })] });
    expect(out.sessions[0]).toMatchObject({ start: h(20), outsideWindow: false });
    const tight = run({ week, fixed: [{ id: 1, days: [0], start: h(6), end: h(20, 30) }], activities: [act(1, { windows: [{ start: h(19), end: h(21) }] })] });
    expect(tight.sessions[0]).toMatchObject({ start: h(20, 30), outsideWindow: true });
  });
  it('RN-12a: janela da preferência sobrepõe a distância ao dia-alvo (a vem antes de b)', () => {
    // 2 sessões, alvos seg e qui; seg sem espaço na janela, mas ter tem: ter (a=0) vence seg (a=1).
    const w: ProposalWeek = { ...WEEK, activeDays: [0, 1] };
    const fixed: ProposalFixed = { id: 1, days: [0], start: h(17), end: h(22) };
    const out = run({ week: w, fixed: [fixed], activities: [act(1, { windows: [{ start: h(17), end: h(21) }] })] });
    expect(out.sessions[0]).toMatchObject({ day: 1, outsideWindow: false });
  });
});

describe('RN-13: preferência × restrição "só"', () => {
  const week: ProposalWeek = { ...WEEK, activeDays: [0] };
  const evening = [{ start: h(18), end: h(22) }];
  const busy: ProposalFixed = { id: 1, days: [0], start: h(6), end: h(22) };
  it('RN-13: preferência sem vaga na janela usa o dia ativo e marca fora da preferência', () => {
    const fixed: ProposalFixed = { id: 1, days: [0], start: h(18), end: h(22) };
    const out = run({ week, fixed: [fixed], activities: [act(1, { windows: evening })] });
    expect(out.sessions[0]).toMatchObject({ start: h(6), end: h(7), outsideWindow: true });
    expect(out.unplaced).toEqual([]);
  });
  it('RN-13: restrição sem vaga na janela vai a "Não coube" por janela restritiva, nunca fora dela', () => {
    const fixed: ProposalFixed = { id: 1, days: [0], start: h(18), end: h(22) };
    const out = run({ week, fixed: [fixed], activities: [act(1, { windows: evening, strict: true })] });
    expect(out.sessions).toEqual([]);
    expect(out.unplaced).toEqual([{ activityId: 1, index: 1, reason: 'strict_window' }]);
  });
  it('RN-13: restrição com vaga na janela é atendida', () => {
    const out = run({ week, fixed: [], activities: [act(1, { windows: evening, strict: true })] });
    expect(out.sessions[0]).toMatchObject({ start: h(18), outsideWindow: false });
  });
  it('RN-13: dia sem nenhuma lacuna dá sem lacuna, não janela restritiva', () => {
    const out = run({ week, fixed: [busy], activities: [act(1, { windows: evening, strict: true })] });
    expect(out.unplaced).toEqual([{ activityId: 1, index: 1, reason: 'no_gap' }]);
  });
  it('RN-13: parcial: 2 de 3 sessões "só à noite" couberam; a 3ª vai a janela restritiva', () => {
    const w: ProposalWeek = { ...WEEK, activeDays: [0, 1, 2] };
    const fixed: ProposalFixed = { id: 1, days: [2], start: h(18), end: h(22) };
    const out = run({ week: w, fixed: [fixed], activities: [act(1, { sessions: 3, windows: evening, strict: true })] });
    expect(out.sessions).toHaveLength(2);
    expect(out.unplaced).toEqual([{ activityId: 1, index: 3, reason: 'strict_window' }]);
  });
  it('RN-13: restrição sem janela é entrada inválida (nunca suposta)', () => {
    expect(propose({ week, fixed: [], activities: [act(1, { strict: true })] }, 0)).toEqual({ ok: false, error: 'INVALID_INPUT' });
  });
});

describe('RN-20a: ordem de alocação (prioridade, restrição mais estreita, maior duração, ID)', () => {
  // Só cabe uma sessão: seg 09:00-10:00. Quem é alocado primeiro leva a vaga.
  const week: ProposalWeek = { ...WEEK, activeDays: [0], activeStart: h(9), activeEnd: h(10) };
  const win = (s: number, e: number) => [{ start: s, end: e }];
  const prio = (p: Priority) => ({ priority: p });
  const CASES: ReadonlyArray<readonly [string, ProposalActivity, ProposalActivity]> = [
    ['alta antes de média', act(1, prio('media')), act(2, prio('alta'))],
    ['média antes de baixa', act(1, prio('baixa')), act(2, prio('media'))],
    ['alta antes de baixa', act(1, prio('baixa')), act(2, prio('alta'))],
    ['"só" antes de preferência', act(1, { windows: win(h(9), h(10)) }), act(2, { windows: win(h(9), h(10)), strict: true })],
    ['janela menor antes da maior', act(1, { windows: win(h(8), h(12)) }), act(2, { windows: win(h(9), h(10)) })],
    ['maior duração antes', act(1, { minutes: 30 }), act(2, { minutes: 60 })],
    ['menor ID antes (cadastro)', act(2), act(1)],
  ];
  it.each(CASES)('RN-20a: %s', (_n, loser, winner) => {
    const out = run({ week, fixed: [], activities: [loser, winner] });
    expect(out.sessions.map((s) => s.activityId)).toEqual([winner.id]);
  });
});

describe('RN-22a e RN-23: o que não cabe fica registrado; sacrifica baixa, depois média, depois alta', () => {
  const week: ProposalWeek = { ...WEEK, activeDays: [0, 1] };
  it('RN-22a: pediu 3 treinos e só há 2 dias: 2 alocados e 1 não encaixado; fixos intactos, nada sobreposto', () => {
    const out = run({ week, fixed: [WORK], activities: [act(1, { sessions: 3 })] });
    expect(out.sessions).toHaveLength(2);
    expect(out.unplaced).toEqual([{ activityId: 1, index: 3, reason: 'no_gap' }]);
  });
  it('RN-23: sem espaço, "ler" (baixa) perde para "treino" (alta) e média perde para alta', () => {
    const w: ProposalWeek = { ...WEEK, activeDays: [0], activeStart: h(9), activeEnd: h(10) };
    const out = run({ week: w, fixed: [], activities: [act(1, prio('baixa')), act(2, prio('alta')), act(3, prio('media'))] });
    expect(out.sessions.map((s) => s.activityId)).toEqual([2]);
    expect(out.unplaced.map((u) => u.activityId)).toEqual([1, 3]);
  });
  it('RN-23: semana sem nenhum espaço: tudo vai a não encaixado e a função não falha', () => {
    const full: ProposalFixed = { id: 1, days: ALL, start: 0, end: 1440 };
    const out = run({ week: WEEK, fixed: [full], activities: [act(1, { sessions: 2 }), act(2)] });
    expect(out.sessions).toEqual([]);
    expect(out.unplaced).toHaveLength(3);
  });
  function prio(p: Priority) {
    return { priority: p };
  }
});

describe('RF-08: entrada inválida é recusada sem lançar', () => {
  const base: ProposalInput = { week: WEEK, fixed: [], activities: [act(1)] };
  const CASES: ReadonlyArray<readonly [string, ProposalInput, number]> = [
    ['semente negativa', base, -1],
    ['semente fracionária', base, 1.5],
    ['dia ativo repetido', { ...base, week: { ...WEEK, activeDays: [1, 1] } }, 0],
    ['dia inválido', { ...base, week: { ...WEEK, activeDays: [7 as DayOfWeek] } }, 0],
    ['limites invertidos', { ...base, week: { ...WEEK, activeStart: h(22), activeEnd: h(6) } }, 0],
    ['limite fora da grade', { ...base, week: { ...WEEK, activeStart: h(6, 7) } }, 0],
    ['intervalo 10', { ...base, week: { ...WEEK, minGap: 10 as 0 } }, 0],
    ['fixo invertido', { ...base, fixed: [{ id: 1, days: [0], start: h(10), end: h(9) }] }, 0],
    ['ID de atividade repetido', { ...base, activities: [act(1), act(1)] }, 0],
    ['prioridade desconhecida', { ...base, activities: [act(1, { priority: 'x' as Priority })] }, 0],
    ['"agora" inválido', { ...base, week: { ...WEEK, notBefore: { day: 0, minute: -1 } } }, 0],
  ];
  it.each(CASES)('RF-08: %s', (_n, input, seed) => {
    expect(propose(input, seed)).toEqual({ ok: false, error: 'INVALID_INPUT' });
  });
});

function randomInput(seed: number): ProposalInput {
  const r = createPrng(seed);
  const pick = (n: number): number => r(n);
  const grid = (lo: number, hi: number): number => (lo + pick(hi - lo + 1)) * 15;
  const days = ALL.filter(() => pick(4) !== 0);
  const activeStart = grid(0, 40);
  const activeEnd = grid(activeStart / 15 + 8, 96);
  const fixed: ProposalFixed[] = Array.from({ length: pick(15) }, (_v, i) => {
    const s = grid(0, 94);
    return { id: i + 1, days: ALL.filter(() => pick(3) === 0), start: s, end: Math.min(1440, s + 15 * (1 + pick(40))) };
  });
  const windowsFor = (): ProposalActivity['windows'] => (pick(2) === 0 ? [] : [{ start: grid(24, 60), end: grid(61, 92) }]);
  const activities: ProposalActivity[] = Array.from({ length: 1 + pick(12) }, (_v, i) => {
    const windows = windowsFor();
    return {
      id: i + 1,
      sessions: 1 + pick(7),
      minutes: 15 * (1 + pick(24)),
      priority: (['alta', 'media', 'baixa'] as const)[pick(3)]!,
      windows,
      strict: windows.length > 0 && pick(3) === 0,
    };
  });
  const gaps = [0, 15, 30] as const;
  return { week: { activeDays: days, activeStart, activeEnd, minGap: gaps[pick(3)]!, weekStartDay: pick(7) as DayOfWeek }, fixed, activities };
}

describe('RN-03, RN-05a, RN-06 e RN-21: propriedades sobre entradas aleatórias determinísticas', () => {
  const SEEDS = Array.from({ length: 120 }, (_v, i) => i);
  it('RN-05a: nunca sobrepõe fixo nem sessão, nunca sai do dia ativo, nunca repete dia por atividade, respeita intervalo e quantidade', () => {
    for (const n of SEEDS) {
      const input = randomInput(n);
      for (const seed of [0, 1, 2, 5, 17]) {
        const out = run(input, seed);
        const { week } = input;
        const total = input.activities.reduce((sum, a) => sum + a.sessions, 0);
        expect(out.sessions.length + out.unplaced.length).toBe(total);
        expect(out.sessions.length).toBeLessThanOrEqual(100);
        const perActivityDay = new Set<string>();
        for (const s of out.sessions) {
          const a = input.activities.find((x) => x.id === s.activityId)!;
          expect(week.activeDays).toContain(s.day);
          expect(s.start).toBeGreaterThanOrEqual(week.activeStart);
          expect(s.end).toBeLessThanOrEqual(week.activeEnd);
          expect(s.end - s.start).toBe(a.minutes);
          expect(s.start % 15).toBe(0);
          const key = `${s.activityId}:${s.day}`;
          expect(perActivityDay.has(key)).toBe(false);
          perActivityDay.add(key);
          for (const f of input.fixed.filter((x) => x.days.includes(s.day))) {
            expect(intervalsOverlap({ start: s.start - week.minGap, end: s.end + week.minGap }, f)).toBe(false);
          }
          if (a.strict) expect(s.outsideWindow).toBe(false);
        }
        for (const x of out.sessions) {
          for (const y of out.sessions) {
            if (x !== y && x.day === y.day) {
              expect(intervalsOverlap({ start: x.start - week.minGap, end: x.end + week.minGap }, y)).toBe(false);
            }
          }
        }
      }
    }
  });

  it('RN-21: mesmas entradas e mesma semente = mesma proposta, mesmo com atividades e fixos em outra ordem', () => {
    for (const n of SEEDS) {
      const input = randomInput(n);
      const shuffled: ProposalInput = { ...input, fixed: [...input.fixed].reverse(), activities: [...input.activities].reverse() };
      for (const seed of [0, 3, 9]) {
        const a = run(input, seed);
        expect(run(input, seed)).toEqual(a);
        expect(run(shuffled, seed)).toEqual(a);
      }
    }
  });

  it('RN-27a: a semente só muda o horário, não o dia, da primeira sessão de cada atividade em semana sem conflito', () => {
    const input: ProposalInput = { week: WEEK, fixed: [], activities: [act(1, { windows: [{ start: h(8), end: h(12) }] }), act(2, { minutes: 30 })] };
    const days = (s: number) => run(input, s).sessions.map((x) => `${x.activityId}:${x.day}`);
    for (const s of [1, 2, 3, 10]) expect(days(s)).toEqual(days(0));
  });

  it('RF-08: desempenho com 60 fixos e 40 atividades em 7 dias abaixo de 200 ms (medido nesta máquina)', () => {
    const fixed: ProposalFixed[] = Array.from({ length: 60 }, (_v, i) => ({ id: i + 1, days: [(i % 7) as DayOfWeek, ((i + 3) % 7) as DayOfWeek], start: h(6 + (i % 12)), end: h(7 + (i % 12)) }));
    const activities: ProposalActivity[] = Array.from({ length: 40 }, (_v, i) => ({
      id: i + 1,
      sessions: 1 + (i % 7),
      minutes: 15 * (1 + (i % 6)),
      priority: (['alta', 'media', 'baixa'] as const)[i % 3]!,
      windows: i % 2 === 0 ? [{ start: h(18), end: h(22) }] : [],
      strict: i % 10 === 0,
    }));
    const input: ProposalInput = { week: { ...WEEK, minGap: 15 }, fixed, activities };
    const t0 = performance.now();
    const out = run(input, 3);
    const ms = performance.now() - t0;
    expect(out.sessions.length + out.unplaced.length).toBe(activities.reduce((s, a) => s + a.sessions, 0));
    expect(ms).toBeLessThan(200);
  });
});
