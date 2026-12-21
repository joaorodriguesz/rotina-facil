// "Propor de novo" por semente e sessões travadas no domínio (T-027; RF-11, RN-25, RN-27, D-44, D-75).
// Citam `RN-25a` e `RN-27a` (parciais): "Montar semana" gravada e o aviso em tela são de T-029 e da interface.
import { describe, expect, it } from 'vitest';
import {
  MAX_RESEED_ATTEMPTS,
  MAX_SEED,
  propose,
  reproposeWeek,
  type DayOfWeek,
  type LockedSession,
  type ProposalActivity,
  type ProposalFixed,
  type ProposalInput,
  type ProposalWeek,
  type ProposedSession,
} from '../../src/domain';

const h = (hh: number, mm = 0): number => hh * 60 + mm;
const ALL: readonly DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];
const WEEK: ProposalWeek = { activeDays: ALL, activeStart: h(6), activeEnd: h(22), minGap: 0 };
const WORK: ProposalFixed = { id: 1, days: [0, 1, 2, 3, 4], start: h(9), end: h(18) };
const act = (id: number, over: Partial<ProposalActivity> = {}): ProposalActivity => ({
  id,
  sessions: 1,
  minutes: 60,
  priority: 'media',
  windows: [],
  strict: false,
  ...over,
});
const base = (activities: ProposalActivity[], locked?: LockedSession[]): ProposalInput => ({
  week: WEEK,
  fixed: [WORK],
  activities,
  ...(locked ? { locked } : {}),
});
function run(input: ProposalInput, seed = 0) {
  const r = propose(input, seed);
  if (!r.ok) throw new Error('entrada recusada');
  return r.value;
}
const keyOf = (s: { activityId: number; day: number; start: number; end: number }): string => `${s.activityId}:${s.day}:${s.start}:${s.end}`;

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

describe('RN-25a: sessões travadas são bloqueio imóvel na proposta', () => {
  it('RN-25a: a travada fica exatamente onde está e as outras fogem dela (tabela)', () => {
    // Academia 1 h, 3 vezes, sem janela, semana livre de fixos aos fins de semana e à noite.
    const input = base([act(1, { sessions: 3 })]);
    const first = run(input, 0).sessions;
    expect(first.map(keyOf)).toEqual(['1:0:360:420', '1:2:360:420', '1:4:360:420']);
    const locked: LockedSession[] = [{ activityId: 1, day: 2, start: h(18), end: h(19) }];
    for (const seed of [0, 1, 2, 5, 11]) {
      const out = run(base([act(1, { sessions: 3 })], locked), seed).sessions;
      expect(out.map(keyOf)).toContain('1:2:1080:1140');
      expect(out).toHaveLength(3);
      // um dia por atividade (RN-11): as outras duas não caem na quarta
      expect(out.filter((s) => s.day === 2)).toHaveLength(1);
    }
  });

  it('RN-25a: sessão de outra atividade não ocupa o horário da travada (bloqueio, RN-09)', () => {
    const locked: LockedSession[] = [{ activityId: 2, day: 5, start: h(10), end: h(12) }];
    const input = base([act(1, { minutes: 120, windows: [{ start: h(10), end: h(12) }], strict: true }), act(2, { minutes: 120 })], locked);
    const out = run(input).sessions;
    const mine = out.find((s) => s.activityId === 1);
    // a janela "só" 10-12 existe em sáb e dom (seg-sex tem trabalho); sáb está travado, então cai no domingo
    expect(mine && keyOf(mine)).toBe('1:6:600:720');
  });

  it('RN-25a: travada não é descartada nem pelo limite: atividade só com travadas segue com elas e sem "não coube"', () => {
    const locked: LockedSession[] = [
      { activityId: 1, day: 0, start: h(19), end: h(20) },
      { activityId: 1, day: 1, start: h(19), end: h(20) },
    ];
    const out = run(base([act(1, { sessions: 2 })], locked));
    expect(out.sessions.map(keyOf)).toEqual(['1:0:1140:1200', '1:1:1140:1200']);
    expect(out.unplaced).toEqual([]);
  });

  it('RN-25a: travada manual além do pedido é mantida (nada some em silêncio)', () => {
    const locked: LockedSession[] = [
      { activityId: 1, day: 0, start: h(19), end: h(20) },
      { activityId: 1, day: 0, start: h(20), end: h(21) },
    ];
    const out = run(base([act(1, { sessions: 1 })], locked));
    expect(out.sessions).toHaveLength(2);
    expect(new Set(out.sessions.map((s) => s.index)).size).toBe(2);
  });

  it('RN-25a: travada de atividade desconhecida, intervalo inválido ou lista gigante = INVALID_INPUT, nunca exceção', () => {
    const bad: unknown[] = [
      [{ activityId: 9, day: 0, start: 600, end: 660 }],
      [{ activityId: 1, day: 7, start: 600, end: 660 }],
      [{ activityId: 1, day: 0, start: 660, end: 600 }],
      [{ activityId: 1, day: 0, start: Number.NaN, end: 600 }],
      [null],
      'x',
      Array.from({ length: 101 }, () => ({ activityId: 1, day: 0, start: 600, end: 660 })),
    ];
    for (const locked of bad) {
      const input = { ...base([act(1)]), locked } as unknown as ProposalInput;
      expect(propose(input, 0)).toEqual({ ok: false, error: 'INVALID_INPUT' });
    }
  });

  it('RN-25a: sem travadas o resultado é o mesmo de antes (campo opcional)', () => {
    const a = run(base([act(1, { sessions: 3 }), act(2)]), 3);
    const b = run(base([act(1, { sessions: 3 }), act(2)], []), 3);
    expect(b).toEqual(a);
  });

  it('RN-25a: propriedade (400 semanas): travada nunca muda, determinismo e conservação de sessões', () => {
    const rnd = createPrng(2701);
    for (let n = 0; n < 400; n += 1) {
      const activities: ProposalActivity[] = [];
      const count = 1 + rnd(5);
      for (let i = 1; i <= count; i += 1) {
        activities.push(act(i, { sessions: 1 + rnd(4), minutes: 15 * (1 + rnd(12)), priority: (['alta', 'media', 'baixa'] as const)[rnd(3)]! }));
      }
      const input = base(activities);
      const seed = rnd(20);
      const first = run(input, seed).sessions;
      const locked: LockedSession[] = first.filter(() => rnd(2) === 0).map((s) => ({ activityId: s.activityId, day: s.day, start: s.start, end: s.end }));
      const s2 = rnd(40);
      const withLocks = base(activities, locked);
      const out = run(withLocks, s2);
      expect(run(withLocks, s2)).toEqual(out); // determinismo
      const keys = out.sessions.map(keyOf);
      for (const l of locked) expect(keys).toContain(keyOf(l)); // travada nunca muda de posição
      for (const a of activities) {
        const placed = out.sessions.filter((s) => s.activityId === a.id).length;
        const lost = out.unplaced.filter((u) => u.activityId === a.id).length;
        expect(placed + lost).toBe(a.sessions); // conservação: nada some em silêncio
      }
      // as não travadas não sobrepõem as travadas
      const free = out.sessions.filter((s) => !locked.some((l) => keyOf(l) === keyOf(s) && l.activityId === s.activityId));
      for (const s of free) {
        for (const l of locked) {
          if (s.day === l.day) expect(s.end <= l.start || s.start >= l.end).toBe(true);
        }
      }
    }
  });
});

describe('RN-27a: propor de novo por semente (até 10 tentativas, "única disposição possível")', () => {
  const current = (input: ProposalInput, seed: number): ProposedSession[] => [...run(input, seed).sessions];

  it('RN-27a: semente 0 e depois 1 trocam o horário dentro do mesmo dia (D-44)', () => {
    const input = base([act(1)]);
    const r = reproposeWeek(input, current(input, 0), 0);
    expect(r.ok && r.value.kind === 'changed' ? [r.value.seed, r.value.proposal.sessions.map(keyOf)] : null).toEqual([1, ['1:0:375:435']]);
  });

  it('RN-27a: a disposição devolvida difere da atual em ao menos uma sessão e a semente fica em s+1..s+10 (tabela)', () => {
    for (const seed of [0, 1, 7, 100]) {
      const input = base([act(1, { sessions: 3 }), act(2, { minutes: 45 })]);
      const cur = current(input, seed);
      const r = reproposeWeek(input, cur, seed);
      if (!r.ok || r.value.kind !== 'changed') throw new Error('esperava disposição diferente');
      expect(r.value.seed).toBeGreaterThan(seed);
      expect(r.value.seed).toBeLessThanOrEqual(seed + MAX_RESEED_ATTEMPTS);
      expect(r.value.proposal.sessions.map(keyOf)).not.toEqual(cur.map(keyOf));
      // a semente devolvida reproduz exatamente a proposta devolvida (determinismo)
      expect(run(input, r.value.seed)).toEqual(r.value.proposal);
    }
  });

  it('RN-27a: pula sementes que dão o mesmo resultado, até 10 tentativas', () => {
    // Só 2 inícios empatados (18:00 e 18:15): semente 0 = 18:00, 1 = 18:15, 2 = 18:00, 3 = 18:15...
    const input = base([act(1, { windows: [{ start: h(18), end: h(19, 15) }], strict: true })]);
    const cur = current(input, 1); // 18:15, mas a semente gravada é 0: a semente 1 dá o mesmo resultado e é pulada
    const r = reproposeWeek(input, cur, 0);
    expect(r.ok && r.value.kind === 'changed' ? [r.value.seed, r.value.proposal.sessions.map(keyOf)] : null).toEqual([2, ['1:0:1080:1140']]);
    const next = reproposeWeek(input, current(input, 0), 0);
    expect(next.ok && next.value.kind === 'changed' ? next.value.seed : null).toBe(1);
  });

  it('RN-27a: só uma disposição possível = onlyArrangement, sem alterar nada', () => {
    const input = base([act(1, { windows: [{ start: h(18), end: h(19) }], strict: true })]);
    const before = JSON.stringify(input);
    const cur = current(input, 0);
    expect(reproposeWeek(input, cur, 0)).toEqual({ ok: true, value: { kind: 'onlyArrangement', skippedWorse: false } });
    expect(JSON.stringify(input)).toBe(before);
  });

  it('RN-27a: tudo travado = onlyArrangement; travadas ficam e só o resto se mexe', () => {
    const all = current(base([act(1, { sessions: 2 })]), 0);
    const lockAll: LockedSession[] = all.map((s) => ({ activityId: s.activityId, day: s.day, start: s.start, end: s.end }));
    expect(reproposeWeek(base([act(1, { sessions: 2 })], lockAll), all, 0)).toEqual({ ok: true, value: { kind: 'onlyArrangement', skippedWorse: false } });

    const input = base([act(1), act(2)], [{ activityId: 1, day: 0, start: h(19), end: h(20) }]);
    const cur = current(input, 0);
    const r = reproposeWeek(input, cur, 0);
    if (!r.ok || r.value.kind !== 'changed') throw new Error('esperava mudança');
    expect(r.value.proposal.sessions.map(keyOf)).toContain('1:0:1140:1200');
    expect(r.value.proposal.sessions.find((s) => s.activityId === 2)).not.toEqual(cur.find((s) => s.activityId === 2));
  });

  it('RN-27a: no limite da semente (2.147.483.647) não passa do máximo gravável', () => {
    const input = base([act(1)]);
    expect(reproposeWeek(input, current(input, MAX_SEED), MAX_SEED)).toEqual({ ok: true, value: { kind: 'onlyArrangement', skippedWorse: false } });
  });

  it('RN-27a: nunca troca por uma disposição que deixa mais atividades sem lugar', () => {
    // 15 h livres entre 06:00 e 22:00 com um fixo em 14:00-14:30 só no dia; várias atividades de 8 h disputam o dia
    const input: ProposalInput = {
      week: { ...WEEK, activeDays: [0] },
      fixed: [{ id: 1, days: [0], start: h(14), end: h(14, 30) }],
      activities: [act(1, { minutes: 480 }), act(2, { minutes: 60 })],
    };
    const cur = current(input, 0);
    const baseline = run(input, 0).unplaced.length;
    const r = reproposeWeek(input, cur, 0);
    if (r.ok && r.value.kind === 'changed') expect(r.value.proposal.unplaced.length).toBeLessThanOrEqual(baseline);
  });

  it('RN-27a: entrada inválida (semente, atual, entrada) = INVALID_INPUT, nunca exceção', () => {
    const input = base([act(1)]);
    const cur = current(input, 0);
    const bad = { ok: false, error: 'INVALID_INPUT' };
    expect(reproposeWeek(input, cur, -1)).toEqual(bad);
    expect(reproposeWeek(input, cur, 1.5)).toEqual(bad);
    expect(reproposeWeek(input, cur, Number.NaN)).toEqual(bad);
    expect(reproposeWeek(input, cur, MAX_SEED + 1)).toEqual(bad);
    expect(reproposeWeek(input, 'x' as unknown as ProposedSession[], 0)).toEqual(bad);
    expect(reproposeWeek(input, [null] as unknown as ProposedSession[], 0)).toEqual(bad);
    expect(reproposeWeek(null as unknown as ProposalInput, cur, 0)).toEqual(bad);
    expect(reproposeWeek({ ...input, locked: [{ activityId: 9, day: 0, start: 0, end: 60 }] }, cur, 0)).toEqual(bad);
  });

  it('RN-27a: propriedade (300 entradas): resultado determinístico, travadas intactas, sempre diferente da atual', () => {
    const rnd = createPrng(2702);
    for (let n = 0; n < 300; n += 1) {
      const activities: ProposalActivity[] = [];
      for (let i = 1; i <= 1 + rnd(4); i += 1) activities.push(act(i, { sessions: 1 + rnd(3), minutes: 15 * (1 + rnd(8)) }));
      const seed = rnd(30);
      const plain = base(activities);
      const cur = current(plain, seed);
      const locked: LockedSession[] = cur.filter(() => rnd(3) === 0).map((s) => ({ activityId: s.activityId, day: s.day, start: s.start, end: s.end }));
      const input = base(activities, locked);
      const a = reproposeWeek(input, cur, seed);
      expect(reproposeWeek(input, cur, seed)).toEqual(a);
      if (!a.ok || a.value.kind !== 'changed') continue;
      const keys = a.value.proposal.sessions.map(keyOf);
      for (const l of locked) expect(keys).toContain(keyOf(l));
      expect([...keys].sort()).not.toEqual(cur.map(keyOf).sort());
    }
  });
});
