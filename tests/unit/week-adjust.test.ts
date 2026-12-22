// T-041: avaliação do lugar antes de salvar e horários livres (RF-10; RN-05a, RN-05b, RN-06, RN-07).
import { describe, expect, it } from 'vitest';
import { assessTarget, freeStarts, type AdjustData } from '../../src/app/week-adjust';

const h = (hh: number, mm = 0): number => hh * 60 + mm;
const data = (over: Partial<AdjustData['context']['week']> = {}): AdjustData => ({
  context: {
    week: { weekStartDay: 0, activeDays: [0, 1, 2, 3, 4, 5, 6], activeStart: h(6), activeEnd: h(22), minGap: 0, ...over },
    fixed: [{ id: 1, start: h(9), end: h(18), days: [0, 1, 2, 3, 4] }],
    activities: [],
  },
  sessions: [{ id: 1, activityId: 7, day: 2, start: h(19), minutes: 60, locked: false, manual: false, needsReadjust: false, reason: 'sem_janela' }],
  activities: [{ id: 7, title: 'Treino', sessionMinutes: 60 }],
});
const at = (start: number, day: 0 | 1 | 2 | 5 = 2, sessionId: number | null = null) => ({ sessionId, day, start, minutes: 60 });

describe('RF-10: avaliação do lugar na tela', () => {
  it('bloqueia sobre fixo e além da meia-noite', () => {
    expect(assessTarget(data(), at(h(10))).blocked).toBe('SESSION_OVER_FIXED');
    expect(assessTarget(data(), at(h(23, 30))).blocked).toBe('INVALID_PLACEMENT');
  });

  it('pede confirmação sobre sessão (com o nome) e fora do dia; a própria sessão não conta', () => {
    expect(assessTarget(data(), at(h(19, 30)))).toMatchObject({ confirm: ['overlap_session'], overlaps: [{ title: 'Treino', start: h(19) }] });
    expect(assessTarget(data(), at(h(22))).confirm).toEqual(['outside_day']);
    expect(assessTarget(data(), at(h(19, 30), 2, 1))).toMatchObject({ confirm: [], overlaps: [] });
  });

  it('avisa o intervalo mínimo sem bloquear', () => {
    expect(assessTarget(data({ minGap: 15 }), at(h(18)))).toEqual({ blocked: null, confirm: [], warnings: ['min_gap'], overlaps: [] });
  });
});

describe('horários livres do dia', () => {
  it('começo de cada lacuna e um a cada 2 h, sem confirmação nem aviso', () => {
    expect(freeStarts(data(), { sessionId: null, day: 2, minutes: 60 })).toEqual([h(6), h(8), h(18), h(20)]);
  });

  it('na semana atual não sugere o que já passou', () => {
    const now = data({ notBefore: { day: 1, minute: h(19, 5) } });
    expect(freeStarts(now, { sessionId: null, day: 0, minutes: 60 })).toEqual([]);
    expect(freeStarts(now, { sessionId: null, day: 1, minutes: 60 })).toEqual([h(19, 15)]);
  });
});
