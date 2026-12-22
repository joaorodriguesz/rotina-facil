import { describe, expect, it } from 'vitest';
import { crossesMidnight, draftErrors, type Draft } from '../../src/app/review';
import { timeMinutes, timeValue } from '../../src/ui/screens/format';

const fixed = (start: number | null, end: number | null) =>
  ({ kind: 'fixed', title: 'Curso', typeId: 1, days: [0], start, end }) as unknown as Draft;

describe('seletor de hora (T-093; RN-02, RF-06)', () => {
  it('RN-02: 09:07 vira erro no campo, sem arredondar', () => {
    const start = timeMinutes('09:07', 'start');
    expect(start).toBe(547);
    expect(draftErrors(fixed(start, 600))).toEqual(['start-grid']);
    expect(draftErrors(fixed(540, timeMinutes('10:07', 'end')))).toEqual(['end-grid']);
  });

  it('fim 00:00 significa 24:00 e volta ao campo como 00:00', () => {
    expect(timeMinutes('00:00', 'end')).toBe(1440);
    expect(timeMinutes('00:00', 'start')).toBe(0);
    expect(timeValue(1440)).toBe('00:00');
    expect(draftErrors(fixed(1320, 1440))).toEqual([]);
  });

  it('travessia da meia-noite continua valendo', () => {
    const [start, end] = [timeMinutes('22:00', 'start')!, timeMinutes('06:00', 'end')!];
    expect(crossesMidnight(start, end)).toBe(true);
    expect(draftErrors(fixed(start, end))).toEqual([]);
  });

  it('vazio ou incompleto é sem valor', () => {
    expect(timeMinutes('', 'end')).toBeNull();
    expect(timeValue(null)).toBe('');
    expect(timeValue(555)).toBe('09:15');
  });
});
