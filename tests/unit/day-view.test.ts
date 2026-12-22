import { describe, expect, it } from 'vitest';
import { dayEntries, focusDay, gapPrefill, nowMark, shiftDay, takeFocusedDay } from '../../src/app/day-view';
import type { WeekBlock } from '../../src/app/week-view';

const block = (column: number, start: number, end: number) => ({ key: `${column}-${start}`, column, start, end }) as WeekBlock;
const shape = (blocks: readonly WeekBlock[], from = 360, to = 1320) =>
  dayEntries(blocks, 1, from, to).map((e) => [e.kind, e.start, e.end]);

describe('RF-14: linha do tempo do dia', () => {
  it('dia vazio é uma lacuna única do dia ativo', () => {
    expect(shape([block(0, 540, 600)])).toEqual([['gap', 360, 1320]]);
  });

  it('intercala blocos e lacunas, sem lacuna onde encostam', () => {
    expect(shape([block(1, 600, 660), block(1, 540, 600)])).toEqual([
      ['gap', 360, 540],
      ['block', 540, 600],
      ['block', 600, 660],
      ['gap', 660, 1320],
    ]);
  });

  it('sobrepostos não abrem lacuna falsa', () => {
    expect(shape([block(1, 540, 1080), block(1, 600, 660)])).toEqual([
      ['gap', 360, 540],
      ['block', 540, 1080],
      ['block', 600, 660],
      ['gap', 1080, 1320],
    ]);
  });

  it('bloco fora do dia ativo aparece e a lacuna não passa do dia ativo', () => {
    expect(shape([block(1, 0, 360), block(1, 1380, 1440)])).toEqual([
      ['block', 0, 360],
      ['gap', 360, 1320],
      ['block', 1380, 1440],
    ]);
  });
});

describe('RF-14: hora atual', () => {
  const entries = dayEntries([block(1, 540, 600), block(1, 1380, 1440)], 1, 360, 1320);

  it('dentro de uma entrada, com a fração já passada', () => {
    expect(nowMark(entries, 450)).toEqual({ at: 'entry', index: 0, fraction: 0.5 });
    expect(nowMark(entries, 540)).toEqual({ at: 'entry', index: 1, fraction: 0 });
  });

  it('antes, no meio de um vão e depois de tudo', () => {
    expect(nowMark(entries, 60)).toEqual({ at: 'between', index: 0 });
    expect(nowMark(entries, 1340)).toEqual({ at: 'between', index: 3 });
    expect(nowMark(entries, 1439)).toEqual({ at: 'entry', index: 3, fraction: 59 / 60 });
    expect(nowMark(dayEntries([], 1, 360, 1320), 1380)).toEqual({ at: 'between', index: 1 });
  });
});

describe('RF-14: dia anterior e seguinte', () => {
  it('volta a ser "hoje" ao passar por ele e cruza o ano', () => {
    expect(shiftDay(null, 1, '2026-12-31')).toBe('2027-01-01');
    expect(shiftDay('2027-01-01', -1, '2026-12-31')).toBeNull();
  });
});

describe('E-04: "Adicionar aqui"', () => {
  it('preenche o dia e até 1 h da lacuna', () => {
    expect(gapPrefill(1, { start: 1080, end: 1320 })).toEqual({ days: [1], start: 1080, end: 1140 });
    expect(gapPrefill(5, { start: 1080, end: 1110 })).toEqual({ days: [5], start: 1080, end: 1110 });
  });

  it('o dia para voltar vale uma vez', () => {
    focusDay('2026-12-23');
    expect([takeFocusedDay(), takeFocusedDay()]).toEqual(['2026-12-23', null]);
  });
});
