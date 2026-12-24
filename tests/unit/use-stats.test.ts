// T-049 (RF-23 parte 2, RN-26, RN-28, D-25): semanas aceitas, ajustes e janela deslizante, com relógio simulado.
import { describe, expect, it } from 'vitest';
import { useStats } from '../../src/domain/rules/use-stats';
import { addDays } from '../../src/domain/time/calendar';
import { createFakeClock } from '../../src/platform/clock';

// 2026-12-23 é quarta-feira; a semana (início na segunda) começa em 2026-12-21
const clock = () => createFakeClock(Date.UTC(2026, 11, 23, 12) / 1000);
const week = (weeksAgo: number, adjustments: number | null) => ({
  weekStart: addDays('2026-12-21', -7 * weeksAgo)!,
  createdAt: 1,
  accepted: adjustments === null ? null : 1,
  adjustmentsAtAcceptance: adjustments,
});
const stats = (weeks: ReturnType<typeof week>[], c = clock()) => useStats(weeks, c.localNow().date, 0)!;

describe('RN-26, RN-28: ajustes na aceitação', () => {
  it('só conta aceitas; 3 ajustes está na meta, 4 não; mais recente primeiro', () => {
    const s = stats([week(2, 4), week(0, null), week(1, 3)]);
    expect(s.accepted.map((w) => [w.weekStart, w.adjustments, w.withinGoal])).toEqual([
      ['2026-12-14', 3, true],
      ['2026-12-07', 4, false],
    ]);
    expect([s.withinGoal, s.majorityWithinGoal]).toEqual([1, false]);
    expect(stats([week(1, 0), week(2, 0), week(3, 9)]).majorityWithinGoal).toBe(true);
  });

  it('sem nada aceito: lista vazia e janela ainda cedo', () => {
    const s = stats([week(0, null)]);
    expect(s.accepted).toEqual([]);
    expect(s.window).toMatchObject({ accepted: 0, met: false, short: true });
  });
});

describe('D-25: janela deslizante de 3 de 4 semanas', () => {
  it('a semana atual sem aceite não conta contra; aceita, entra na janela', () => {
    const before = [week(1, 0), week(2, 0), week(4, 0)];
    expect(stats([...before, week(0, null)]).window).toEqual({ from: '2026-11-23', to: '2026-12-20', accepted: 3, met: true, short: false });
    expect(stats([...before, week(0, 0)]).window).toEqual({ from: '2026-11-30', to: '2026-12-27', accepted: 3, met: true, short: false });
  });

  it('desliza quando o relógio avança', () => {
    const weeks = [week(1, 0), week(2, 0), week(3, 0)];
    const c = clock();
    expect(stats(weeks, c).window.met).toBe(true);
    c.advance(14 * 86_400);
    expect(stats(weeks, c).window).toMatchObject({ from: '2026-12-07', accepted: 2, met: false, short: false });
  });

  it('pouco histórico não é "abaixo da meta"; histórico antigo com buracos é', () => {
    expect(stats([week(1, 0)]).window).toMatchObject({ met: false, short: true });
    expect(stats([week(1, 0), week(9, 0)]).window).toMatchObject({ accepted: 1, met: false, short: false });
  });

  it('usa o início da semana gravada quando ele difere do configurado', () => {
    const saved = { weekStart: '2026-12-20', createdAt: 1, accepted: 1, adjustmentsAtAcceptance: 0 };
    expect(stats([saved]).window).toMatchObject({ to: '2026-12-26', accepted: 1 });
  });
});
