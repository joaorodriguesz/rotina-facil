import { describe, expect, it } from 'vitest';
import { findFixedOverlaps, type DayOfWeek, type FixedLike } from '../../src/domain';

const h = (hh: number, mm = 0): number => hh * 60 + mm;
const fx = (id: number, days: DayOfWeek[], start: number, end: number, typeId = 1): FixedLike => ({ id, typeId, days, start, end });

describe('RN-05c: fixo sobre fixo é permitido, com aviso', () => {
  it('RN-05c: sem fixos ou com um só, nenhum aviso', () => {
    expect(findFixedOverlaps([])).toEqual([]);
    expect(findFixedOverlaps([fx(1, [0], h(9), h(10))])).toEqual([]);
  });

  it('RN-05c: encostando não gera aviso', () => {
    expect(findFixedOverlaps([fx(1, [0], h(9), h(10)), fx(2, [0], h(10), h(11))])).toEqual([]);
  });

  it('RN-05c: sobreposição parcial de tipos diferentes é conflito', () => {
    const r = findFixedOverlaps([fx(1, [0, 1], h(19), h(21), 1), fx(2, [1, 2], h(20), h(22), 2)]);
    expect(r).toEqual([{ firstId: 1, secondId: 2, kind: 'conflict', days: [1] }]);
  });

  it('RN-05d: mesmo tipo e horário idêntico com dias parcialmente em comum é duplicado só nos dias comuns', () => {
    expect(findFixedOverlaps([fx(1, [0, 1], h(19), h(20), 3), fx(2, [1, 2], h(19), h(20), 3)])).toEqual([
      { firstId: 1, secondId: 2, kind: 'duplicate', days: [1] },
    ]);
  });

  it('RN-05c: contido é conflito', () => {
    expect(findFixedOverlaps([fx(1, [3], h(9), h(18)), fx(2, [3], h(12), h(13), 2)])[0]?.kind).toBe('conflict');
  });

  it('RN-05d: mesmo tipo e horário idêntico é duplicado; tipo diferente e idêntico é conflito', () => {
    expect(findFixedOverlaps([fx(1, [0], h(19), h(20), 3), fx(2, [0], h(19), h(20), 3)])[0]?.kind).toBe('duplicate');
    expect(findFixedOverlaps([fx(1, [0], h(19), h(20), 3), fx(2, [0], h(19), h(20), 4)])[0]?.kind).toBe('conflict');
    expect(findFixedOverlaps([fx(1, [0], h(19), h(20), 3), fx(2, [0], h(19), h(21), 3)])[0]?.kind).toBe('conflict');
  });

  it('RN-05c: dias diferentes não geram aviso', () => {
    expect(findFixedOverlaps([fx(1, [0], h(9), h(10)), fx(2, [1], h(9), h(10))])).toEqual([]);
  });

  it('RN-05c: três encadeados avisam só os pares que realmente se sobrepõem, em ordem estável', () => {
    const items = [fx(3, [0], h(10, 30), h(12)), fx(1, [0], h(9), h(10, 45)), fx(2, [0], h(10), h(11))];
    expect(findFixedOverlaps(items).map((w) => [w.firstId, w.secondId])).toEqual([
      [1, 2],
      [1, 3],
      [2, 3],
    ]);
    const chain = [fx(1, [0], h(9), h(10)), fx(2, [0], h(10), h(11)), fx(3, [0], h(11), h(12))];
    expect(findFixedOverlaps(chain)).toEqual([]);
  });

  it('RN-05c: dia cheio sobre outro fixo é conflito; entrada não é alterada', () => {
    const items = [fx(1, [6], 0, 1440), fx(2, [6], h(1), h(2))];
    const copy = JSON.parse(JSON.stringify(items)) as FixedLike[];
    expect(findFixedOverlaps(items)).toEqual([{ firstId: 1, secondId: 2, kind: 'conflict', days: [6] }]);
    expect(items).toEqual(copy);
  });

  it('RN-05c: fixo de horário inválido ou id repetido não gera aviso nem lança', () => {
    expect(findFixedOverlaps([fx(1, [0], h(10), h(9)), fx(2, [0], h(9), h(11))])).toEqual([]);
    expect(findFixedOverlaps([fx(1, [0], h(9), h(10)), fx(1, [0], h(9), h(10))])).toEqual([]);
  });
});
