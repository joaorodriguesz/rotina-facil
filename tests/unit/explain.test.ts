import { describe, expect, it } from 'vitest';
import {
  describeNotFitReason,
  describePartial,
  describeReason,
  describeSuggestion,
  explainProposal,
  propose,
  type DayOfWeek,
  type ExplainOptions,
  type Explanation,
  type PlacementReason,
  type ProposalActivity,
  type ProposalFixed,
  type ProposalInput,
  type ProposalWeek,
  type Suggestion,
  type NotFitReason,
} from '../../src/domain';

/** Gerador de números para montar entradas de teste reproduzíveis (mulberry32); não faz parte do produto. */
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

const h = (hh: number, mm = 0): number => hh * 60 + mm;
const ALL: readonly DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];
const WEEK: ProposalWeek = { activeDays: ALL, activeStart: h(6), activeEnd: h(22), minGap: 0 };
const WORK: ProposalFixed = { id: 1, days: [0, 1, 2, 3, 4], start: h(9), end: h(18) };
const NIGHT = { start: h(18), end: h(22) };

function act(id: number, over: Partial<ProposalActivity> = {}): ProposalActivity {
  return { id, sessions: 1, minutes: 60, priority: 'media', windows: [], strict: false, ...over };
}
function explain(input: ProposalInput, seed = 0, options?: ExplainOptions): Explanation {
  const r = explainProposal(input, seed, options);
  if (!r.ok) throw new Error('entrada recusada');
  return r.value;
}

describe('RN-24a: motivo de uma linha por sessão colocada, a partir de código e números', () => {
  const CASES: ReadonlyArray<readonly [string, ProposalInput, PlacementReason, string]> = [
    [
      'janela atendida',
      { week: WEEK, fixed: [WORK], activities: [act(1, { windows: [NIGHT] })] },
      { code: 'window_met', windowStart: h(18), windowEnd: h(22) },
      'Janela atendida: 18:00 às 22:00.',
    ],
    [
      'fora da preferência (sem espaço na janela)',
      { week: { ...WEEK, activeDays: [0] }, fixed: [WORK], activities: [act(1, { windows: [{ start: h(9), end: h(12) }] })] },
      { code: 'outside_window' },
      'Fora da preferência: sem espaço na janela.',
    ],
    ['sem janela', { week: WEEK, fixed: [], activities: [act(1)] }, { code: 'free_choice' }, 'Sem janela definida: melhor horário livre.'],
  ];
  it.each(CASES)('RN-24a: %s', (_n, input, code, text) => {
    const out = explain(input);
    expect(out.sessions).toHaveLength(1);
    expect(out.sessions[0]!.reason).toEqual(code);
    expect(describeReason(out.sessions[0]!.reason)).toBe(text);
  });
  it('RN-24a: toda sessão colocada tem motivo, e o motivo concorda com `outsideWindow`', () => {
    const out = explain({ week: WEEK, fixed: [WORK], activities: [act(1, { sessions: 3, windows: [NIGHT] }), act(2, { sessions: 2 })] });
    expect(out.sessions.length).toBe(5);
    for (const s of out.sessions) expect(s.reason.code === 'outside_window').toBe(s.outsideWindow);
  });
  it('RN-24a: com duas janelas, cita a que contém a sessão', () => {
    const wins = [{ start: h(6), end: h(9) }, NIGHT];
    const out = explain({ week: WEEK, fixed: [{ id: 1, days: ALL, start: h(6), end: h(9) }], activities: [act(1, { windows: wins })] });
    expect(out.sessions[0]!.reason).toEqual({ code: 'window_met', windowStart: h(18), windowEnd: h(22) });
  });
});

describe('RN-22a, RN-13 e RN-23: "Não coube" com motivo por tabela', () => {
  const FULL_DAY = { id: 9, days: ALL, start: h(6), end: h(22) };
  const CASES: ReadonlyArray<readonly [string, ProposalInput, NotFitReason]> = [
    ['sem lacuna: semana inteira ocupada', { week: WEEK, fixed: [FULL_DAY], activities: [act(1)] }, 'no_gap'],
    [
      'janela restritiva: só à noite e a noite está ocupada',
      { week: WEEK, fixed: [{ id: 9, days: ALL, start: h(18), end: h(22) }], activities: [act(1, { windows: [NIGHT], strict: true })] },
      'strict_window',
    ],
    [
      'falta dia (exemplo central de RN-22): 3 treinos, 2 dias ativos, semana vazia',
      { week: { ...WEEK, activeDays: [0, 1] }, fixed: [], activities: [act(1, { sessions: 3 })] },
      'no_day',
    ],
    [
      'misto: 3 dias ativos, um deles sem lacuna (sobra dia, falta lacuna)',
      { week: { ...WEEK, activeDays: [0, 1, 2] }, fixed: [{ id: 9, days: [2], start: h(6), end: h(22) }], activities: [act(1, { sessions: 3 })] },
      'no_gap',
    ],
    [
      'misto: 2 dias ativos, um deles ocupado, pede 2 (um dia livre e outro sem lacuna)',
      { week: { ...WEEK, activeDays: [0, 1] }, fixed: [{ id: 9, days: [1], start: h(6), end: h(22) }], activities: [act(1, { sessions: 2 })] },
      'no_gap',
    ],
    ['limite: duração acima de 8 h', { week: WEEK, fixed: [], activities: [act(1, { minutes: 600 })] }, 'limit'],
    ['limite: 8 sessões pedidas (RN-11)', { week: WEEK, fixed: [], activities: [act(1, { sessions: 8, minutes: 15 })] }, 'limit'],
  ];
  it.each(CASES)('RN-22a: %s', (_n, input, reason) => {
    const out = explain(input);
    expect(out.notFit).toHaveLength(1);
    expect(out.notFit[0]!.reason).toBe(reason);
  });
  it('RN-22a: textos fixos de cada motivo', () => {
    expect(describeNotFitReason('no_gap')).toBe('Os dias disponíveis não têm uma lacuna livre do tamanho da sessão.');
    expect(describeNotFitReason('no_day')).toBe('Há mais sessões do que dias disponíveis (no máximo 1 sessão por dia).');
    expect(describeNotFitReason('strict_window')).toBe('Há lacuna, mas nenhuma dentro da janela escolhida.');
    expect(describeNotFitReason('limit')).toBe('Passa de um limite do app: até 8 h por sessão, 7 sessões por atividade e 100 sessões na semana.');
  });
  it('RN-13: "Treino só à noite" sem vaga vai a "Não coube", e "de manhã" sem vaga fica como sessão fora da preferência', () => {
    const busy: ProposalFixed = { id: 9, days: ALL, start: h(6), end: h(12) };
    const soft = explain({ week: WEEK, fixed: [busy], activities: [act(1, { windows: [{ start: h(6), end: h(12) }] })] });
    expect(soft.notFit).toEqual([]);
    expect(soft.sessions[0]!.reason.code).toBe('outside_window');
    const hard = explain({ week: WEEK, fixed: [busy], activities: [act(1, { windows: [{ start: h(6), end: h(12) }], strict: true })] });
    expect(hard.sessions).toEqual([]);
    expect(hard.notFit[0]!.reason).toBe('strict_window');
  });
  it('RN-23: a ordem de sacrifício vale para "Não coube": baixa e média saem, a alta fica', () => {
    const w: ProposalWeek = { ...WEEK, activeDays: [0], activeStart: h(9), activeEnd: h(10) };
    const out = explain({ week: w, fixed: [], activities: [act(1, { priority: 'baixa' }), act(2, { priority: 'alta' }), act(3, { priority: 'media' })] });
    expect(out.sessions.map((s) => s.activityId)).toEqual([2]);
    expect(out.notFit.map((n) => n.activityId)).toEqual([1, 3]);
  });
});

describe('RN-22a: parcial "2 de 3 couberam"', () => {
  const week: ProposalWeek = { ...WEEK, activeDays: [0, 1] };
  it('RN-22a: pediu 3 treinos e só há 2 dias: 2 de 3, texto e sugestão de reduzir para 2 vezes', () => {
    const out = explain({ week, fixed: [], activities: [act(1, { sessions: 3 })] });
    expect(out.sessions).toHaveLength(2);
    const item = out.notFit[0]!;
    expect([item.placed, item.requested, item.reason]).toEqual([2, 3, 'no_day']);
    expect(describePartial(item.placed, item.requested)).toBe('2 de 3 couberam.');
    expect(item.suggestions).toEqual([{ kind: 'reduce_sessions', sessions: 2 }]);
  });
  it('RN-22a: singular e zero', () => {
    expect(describePartial(0, 1)).toBe('0 de 1 coube.');
    expect(describePartial(0, 3)).toBe('0 de 3 couberam.');
  });
  it('RN-22a: sessões acima de 7 contam como pedidas: 7 colocadas de 9, motivo `limit`', () => {
    const out = explain({ week: WEEK, fixed: [], activities: [act(1, { sessions: 9, minutes: 15 })] });
    expect(out.notFit[0]).toMatchObject({ requested: 9, placed: 7, reason: 'limit' });
    expect(out.notFit[0]!.suggestions).toEqual([{ kind: 'reduce_sessions', sessions: 7 }]);
  });
});

describe('RN-22a: até 3 sugestões, só as que resolvem, em ordem fixa (duração, janela, frequência)', () => {
  it('RN-22a: reduzir duração: maior duração da grade que cabe (fixo deixa 06:00-07:30 livre)', () => {
    const fixed: ProposalFixed = { id: 9, days: ALL, start: h(7, 30), end: h(22) };
    const out = explain({ week: WEEK, fixed: [fixed], activities: [act(1, { minutes: 120 })] });
    expect(out.notFit[0]!.suggestions).toEqual([{ kind: 'reduce_minutes', minutes: 90 }]);
    expect(describeSuggestion({ kind: 'reduce_minutes', minutes: 90 })).toBe('Reduzir a duração para 1 h 30.');
  });
  it('RN-22a: duração acima de 8 h sugere 8 h', () => {
    const out = explain({ week: WEEK, fixed: [], activities: [act(1, { minutes: 600 })] });
    expect(out.notFit[0]!.suggestions[0]).toEqual({ kind: 'reduce_minutes', minutes: 480 });
  });
  it('RN-22a: ampliar janela: "só à noite" com a noite ocupada e o resto livre; também reduzir a duração não resolve', () => {
    const busy: ProposalFixed = { id: 9, days: ALL, start: h(18), end: h(22) };
    const out = explain({ week: WEEK, fixed: [busy], activities: [act(1, { windows: [NIGHT], strict: true })] });
    expect(out.notFit[0]!.suggestions).toEqual([{ kind: 'widen_window', start: h(6), end: h(22) }]);
    expect(describeSuggestion({ kind: 'widen_window', start: h(6), end: h(22) })).toBe('Ampliar a janela para o dia todo (06:00 às 22:00).');
  });
  it('RN-22a: três sugestões ao mesmo tempo, nessa ordem, e cada uma resolve ao refazer a proposta', () => {
    // 3 dias ativos; no dia 2 a noite só tem 18:00-20:00. "Só à noite", 3 sessões de 3 h: 2 couberam, a 3ª não.
    const week: ProposalWeek = { ...WEEK, activeDays: [0, 1, 2] };
    const fixed: ProposalFixed = { id: 9, days: [2], start: h(20), end: h(22) };
    const input: ProposalInput = { week, fixed: [fixed], activities: [act(1, { sessions: 3, minutes: 180, windows: [NIGHT], strict: true })] };
    const out = explain(input);
    expect([out.notFit[0]!.placed, out.notFit[0]!.requested]).toEqual([2, 3]);
    expect(out.notFit[0]!.suggestions).toEqual([
      { kind: 'reduce_minutes', minutes: 120 },
      { kind: 'widen_window', start: h(6), end: h(22) },
      { kind: 'reduce_sessions', sessions: 2 },
    ]);
  });
  it('RN-22a: sugestão que não resolve não aparece (dia ativo todo ocupado: nada resolve)', () => {
    const out = explain({ week: WEEK, fixed: [{ id: 9, days: ALL, start: h(6), end: h(22) }], activities: [act(1, { sessions: 3, windows: [NIGHT], strict: true })] });
    expect(out.notFit[0]!.suggestions).toEqual([]);
  });
  it('RN-22a: ampliar janela não é sugerido se a janela já cobre o dia ativo ou se não há janela', () => {
    const full = explain({ week: WEEK, fixed: [{ id: 9, days: ALL, start: h(6), end: h(22) }], activities: [act(1, { windows: [{ start: h(6), end: h(22) }], strict: true })] });
    expect(full.notFit[0]!.suggestions.some((s) => s.kind === 'widen_window')).toBe(false);
    const none = explain({ week: WEEK, fixed: [{ id: 9, days: ALL, start: h(6), end: h(22) }], activities: [act(1)] });
    expect(none.notFit[0]!.suggestions).toEqual([]);
  });
  it('RN-22a: a sugestão não vale se tirar o lugar de outra atividade já colocada', () => {
    // Dia 0 com 06:00-08:00 livre. A (alta, 60) cabe. B (baixa, 120) não cabe. Reduzir B para 60 não cabe também (A ocupa). Nada a sugerir de duração.
    const week: ProposalWeek = { ...WEEK, activeDays: [0], activeStart: h(6), activeEnd: h(8) };
    const out = explain({ week, fixed: [], activities: [act(1, { priority: 'alta', minutes: 60 }), act(2, { priority: 'baixa', minutes: 120 })] });
    expect(out.notFit.map((n) => n.activityId)).toEqual([2]);
    expect(out.notFit[0]!.suggestions.some((s) => s.kind === 'reduce_minutes' && s.minutes > 60)).toBe(false);
    expect(out.notFit[0]!.suggestions).toEqual([{ kind: 'reduce_minutes', minutes: 60 }]);
  });
  it('RN-22a: textos fixos de frequência', () => {
    expect(describeSuggestion({ kind: 'reduce_sessions', sessions: 1 })).toBe('Reduzir para 1 vez por semana.');
    expect(describeSuggestion({ kind: 'reduce_sessions', sessions: 4 })).toBe('Reduzir para 4 vezes por semana.');
    expect(describeSuggestion({ kind: 'reduce_minutes', minutes: 45 })).toBe('Reduzir a duração para 45 min.');
    expect(describeSuggestion({ kind: 'reduce_minutes', minutes: 120 })).toBe('Reduzir a duração para 2 h.');
  });
});

function randomInput(seed: number): ProposalInput {
  const r = createPrng(seed);
  const grid = (lo: number, hi: number): number => (lo + r(hi - lo + 1)) * 15;
  const days = ALL.filter(() => r(4) !== 0);
  const activeStart = grid(0, 40);
  const activeEnd = grid(activeStart / 15 + 8, 96);
  const fixed: ProposalFixed[] = Array.from({ length: r(20) }, (_v, i) => {
    const s = grid(0, 94);
    return { id: i + 1, days: ALL.filter(() => r(3) === 0), start: s, end: Math.min(1440, s + 15 * (1 + r(60))) };
  });
  const activities: ProposalActivity[] = Array.from({ length: 1 + r(14) }, (_v, i) => {
    const windows = r(2) === 0 ? [] : [{ start: grid(24, 60), end: grid(61, 92) }];
    return {
      id: i + 1,
      sessions: r(25) === 0 ? 8 + r(5) : 1 + r(7),
      minutes: r(30) === 0 ? 480 + 15 * (1 + r(10)) : 15 * (1 + r(24)),
      priority: (['alta', 'media', 'baixa'] as const)[r(3)]!,
      windows,
      strict: windows.length > 0 && r(2) === 0,
    };
  });
  const gaps = [0, 15, 30] as const;
  return { week: { activeDays: days, activeStart, activeEnd, minGap: gaps[r(3)]!, weekStartDay: r(7) as DayOfWeek }, fixed, activities };
}

describe('RN-22a e RN-23: nunca descarta em silêncio (propriedade, 600 entradas determinísticas)', () => {
  const SEEDS = Array.from({ length: 600 }, (_v, i) => i);
  it('RN-22a: toda atividade pedida está em `sessions` ou em `notFit`; colocadas + não colocadas = pedidas', { timeout: 60000 }, () => {
    let withNotFit = 0;
    for (const n of SEEDS) {
      const input = randomInput(n);
      const seed = n % 4;
      const out = explain(input, seed);
      const base = propose(input, seed);
      if (!base.ok) throw new Error('entrada de teste inválida');
      for (const a of input.activities) {
        const placed = out.sessions.filter((s) => s.activityId === a.id).length;
        const item = out.notFit.find((x) => x.activityId === a.id);
        expect(placed).toBeLessThanOrEqual(7);
        if (item === undefined) {
          expect(placed).toBe(a.sessions);
        } else {
          withNotFit += 1;
          expect(item.placed).toBe(placed);
          expect(item.requested).toBe(a.sessions);
          expect(item.placed).toBeLessThan(item.requested);
          // as não colocadas do `propose` (o item "acima de 7" vale por todas as que sobram)
          const unplaced = base.value.unplaced.filter((u) => u.activityId === a.id);
          const excess = unplaced.some((u) => u.index === 8) ? a.sessions - 7 : 0;
          expect(placed + (unplaced.filter((u) => u.index <= 7).length + excess)).toBe(a.sessions);
          expect(item.suggestions.length).toBeLessThanOrEqual(3);
        }
      }
      expect(out.notFit.map((x) => x.activityId)).toEqual([...out.notFit.map((x) => x.activityId)].sort((a, b) => a - b));
      for (const f of input.fixed) {
        for (const s of out.sessions) {
          if (f.days.includes(s.day)) expect(s.start < f.end && f.start < s.end).toBe(false);
        }
      }
    }
    expect(withNotFit).toBeGreaterThan(100); // o gerador exercita o caso de verdade
  });

  it('RN-22a: cada sugestão resolve ao refazer a proposta com a alteração e a mesma semente, sem tirar lugar de outras', { timeout: 60000 }, () => {
    let checked = 0;
    for (const n of SEEDS.slice(0, 250)) {
      const input = randomInput(n);
      const seed = n % 3;
      const out = explain(input, seed);
      const before = propose(input, seed);
      if (!before.ok) throw new Error('entrada de teste inválida');
      for (const item of out.notFit) {
        for (const s of item.suggestions) {
          const patch = patchOf(s);
          const activities = input.activities.map((a) => (a.id === item.activityId ? { ...a, ...patch } : a));
          const after = propose({ ...input, activities }, seed);
          if (!after.ok) throw new Error('alteração inválida');
          const target = activities.find((a) => a.id === item.activityId)!;
          expect(after.value.sessions.filter((x) => x.activityId === item.activityId)).toHaveLength(target.sessions);
          expect(after.value.unplaced.some((u) => u.activityId === item.activityId)).toBe(false);
          for (const a of input.activities) {
            if (a.id === item.activityId) continue;
            const was = before.value.sessions.filter((x) => x.activityId === a.id).length;
            expect(after.value.sessions.filter((x) => x.activityId === a.id).length).toBeGreaterThanOrEqual(was);
          }
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('RN-22a: é determinística, não muda a entrada e não depende da ordem dos itens', () => {
    for (const n of SEEDS.slice(0, 60)) {
      const input = randomInput(n);
      const copy = JSON.parse(JSON.stringify(input)) as ProposalInput;
      const a = explain(input, 1);
      expect(input).toEqual(copy);
      expect(explain(input, 1)).toEqual(a);
      const shuffled: ProposalInput = { ...input, fixed: [...input.fixed].reverse(), activities: [...input.activities].reverse() };
      expect(explain(shuffled, 1)).toEqual(a);
    }
  });
});

function patchOf(s: Suggestion): Partial<ProposalActivity> {
  if (s.kind === 'reduce_minutes') return { minutes: s.minutes };
  if (s.kind === 'reduce_sessions') return { sessions: s.sessions };
  return { windows: [{ start: s.start, end: s.end }] };
}

describe('RN-24a: nenhum texto do usuário entra nas mensagens', () => {
  const SAFE = /^[A-Za-zÀ-ÿ0-9 :.,()?-]+$/;
  it('RN-24a: título malicioso fora do contrato não aparece em nenhum texto; textos só têm caracteres fixos', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const poisoned = { ...act(1, { sessions: 3, windows: [NIGHT], strict: true }), title: evil, name: evil } as ProposalActivity;
    const input: ProposalInput = { week: { ...WEEK, activeDays: [0, 1] }, fixed: [{ id: 9, days: [0, 1], start: h(18), end: h(22) }, WORK], activities: [poisoned, act(2, { windows: [NIGHT] })] };
    const out = explain(input);
    const texts: string[] = [];
    for (const s of out.sessions) texts.push(describeReason(s.reason));
    for (const n of out.notFit) {
      texts.push(describeNotFitReason(n.reason), describePartial(n.placed, n.requested));
      for (const s of n.suggestions) texts.push(describeSuggestion(s));
    }
    expect(texts.length).toBeGreaterThan(2);
    for (const t of texts) {
      expect(t).not.toContain('<');
      expect(t).not.toContain('alert');
      expect(t).toMatch(SAFE);
    }
    expect(JSON.stringify(out)).not.toContain('alert');
  });
  it('RN-24a: textos com valores hostis nunca lançam e não vazam o valor', () => {
    const bad = [NaN, Infinity, -1, 1.5, '<b>x</b>', null, undefined, {}] as unknown[];
    for (const v of bad) {
      const reason = { code: 'window_met', windowStart: v, windowEnd: v } as unknown as PlacementReason;
      expect(describeReason(reason)).toBe('Janela atendida: --:-- às --:--.');
      expect(describePartial(v as number, v as number)).toBe('? de ? couberam.');
      expect(describeSuggestion({ kind: 'reduce_minutes', minutes: v as number })).toBe('Reduzir a duração para ? min.');
      expect(describeSuggestion({ kind: 'reduce_sessions', sessions: v as number })).toBe('Reduzir para ? vezes por semana.');
    }
    expect(describeReason({ code: 'x' } as unknown as PlacementReason)).toBe('Horário escolhido pela proposta.');
    expect(describeNotFitReason('x' as UnplacedReason)).toBe('Não coube.');
    expect(describeSuggestion({ kind: 'x' } as unknown as Suggestion)).toBe('Ajustar o pedido.');
  });
});

describe('RF-09: entrada inválida é recusada sem lançar', () => {
  const GOOD: ProposalInput = { week: WEEK, fixed: [], activities: [act(1)] };
  const HOSTILE: ReadonlyArray<readonly [string, unknown, unknown]> = [
    ['null', null, 0],
    ['texto', 'x', 0],
    ['semente negativa', GOOD, -1],
    ['semente NaN', GOOD, NaN],
    ['semana ausente', { fixed: [], activities: [] }, 0],
    ['IDs repetidos', { ...GOOD, activities: [act(1), act(1)] }, 0],
    ['atividades nulas', { ...GOOD, activities: null }, 0],
  ];
  it.each(HOSTILE)('RF-09: %s', (_n, input, seed) => {
    expect(explainProposal(input as ProposalInput, seed as number)).toEqual({ ok: false, error: 'INVALID_INPUT' });
  });
  it('RF-09: minutos fora da grade ou gigantes não travam as sugestões', () => {
    for (const minutes of [7, 100, 1e9, Number.MAX_VALUE, -5, 0, NaN, Infinity]) {
      const r = explainProposal({ week: WEEK, fixed: [], activities: [act(1, { minutes })] }, 0);
      expect(r.ok).toBe(true);
    }
    for (const sessions of [1e9, Number.MAX_SAFE_INTEGER]) {
      const r = explainProposal({ week: WEEK, fixed: [], activities: [act(1, { sessions, minutes: 15 })] }, 0);
      expect(r.ok).toBe(true);
    }
  });
});

describe('RF-09: desempenho com 60 fixos e 40 atividades', () => {
  const fixed: ProposalFixed[] = Array.from({ length: 60 }, (_v, i) => ({ id: i + 1, days: [(i % 7) as DayOfWeek, ((i + 3) % 7) as DayOfWeek], start: h(6 + (i % 12)), end: h(7 + (i % 12)) }));
  const build = (sessionsMod: number, minutesMod: number, strictEvery: number): ProposalInput => ({
    week: { ...WEEK, minGap: 15 },
    fixed,
    activities: Array.from({ length: 40 }, (_v, i) => ({
      id: i + 1,
      sessions: 1 + (i % sessionsMod),
      minutes: 15 * (1 + (i % minutesMod)),
      priority: (['alta', 'media', 'baixa'] as const)[i % 3]!,
      windows: i % 2 === 0 ? [NIGHT] : [],
      strict: i % strictEvery === 0,
    })),
  });
  const check = (input: ProposalInput, out: Explanation): void => {
    const total = input.activities.reduce((s, a) => s + a.sessions, 0);
    expect(out.sessions.length + out.notFit.reduce((s, n) => s + (n.requested - n.placed), 0)).toBe(total);
  };
  it('RF-09: carga comum (60 fixos, 40 atividades, poucas sem caber) leva bem menos de 1 s, mesmo com cobertura ligada', () => {
    const input = build(3, 3, 20);
    const t0 = performance.now();
    const out = explain(input, 3);
    const ms = performance.now() - t0;
    console.info(`RF-09: carga comum levou ${ms.toFixed(1)} ms, ${out.notFit.length} atividades em "Não coube"`);
    check(input, out);
    expect(ms).toBeLessThan(1000);
  });
  it('RF-09: sem sugestões (só motivos e parcial) a carga extrema é tão rápida quanto a proposta', () => {
    const input = build(7, 12, 10);
    const t0 = performance.now();
    const out = explain(input, 3, { suggestions: false });
    const ms = performance.now() - t0;
    console.info(`RF-09: carga extrema sem sugestões levou ${ms.toFixed(1)} ms, ${out.notFit.length} em "Não coube"`);
    check(input, out);
    expect(out.notFit.every((n) => n.suggestions.length === 0)).toBe(true);
    expect(ms).toBeLessThan(1000);
  });
  it('RF-09: carga extrema com sugestões (cada atividade sem caber refaz a proposta várias vezes) termina em poucos segundos', () => {
    const input = build(7, 12, 10);
    const t0 = performance.now();
    const out = explain(input, 3);
    const ms = performance.now() - t0;
    console.info(`RF-09: carga extrema com sugestões levou ${ms.toFixed(1)} ms, ${out.notFit.length} em "Não coube"`);
    check(input, out);
    expect(ms).toBeLessThan(6000);
  });
});
