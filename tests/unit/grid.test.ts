import { describe, expect, it } from 'vitest';
import { checkGridTime, formatMinutes, isOnGrid, roundDurationUp, roundTimeToGrid } from '../../src/domain/time/grid';

const h = (hh: number, mm: number): number => hh * 60 + mm;

describe('RN-02: grade de 15 min e arredondamento com aviso', () => {
  // Tabela de decisão de RN-02: 00-07 desce, 08-22 vai a :15, 23-37 a :30, 38-52 a :45, 53-59 sobe.
  const ROUND: ReadonlyArray<readonly [string, number, number]> = [
    ['9h07', h(9, 7), h(9, 0)],
    ['9h08', h(9, 8), h(9, 15)],
    ['9h10', h(9, 10), h(9, 15)],
    ['8h01', h(8, 1), h(8, 0)],
    ['9h53', h(9, 53), h(10, 0)],
    ['9h22', h(9, 22), h(9, 15)],
    ['9h23', h(9, 23), h(9, 30)],
    ['9h37', h(9, 37), h(9, 30)],
    ['9h38', h(9, 38), h(9, 45)],
    ['9h52', h(9, 52), h(9, 45)],
    ['9h05', h(9, 5), h(9, 0)],
  ];

  it.each(ROUND)('RN-02: %s arredonda para o múltiplo de 15 da tabela, com aviso do valor original', (_label, input, expected) => {
    expect(roundTimeToGrid(input)).toEqual({ value: expected, adjustedFrom: input });
  });

  it('RN-02: valor já na grade não gera aviso', () => {
    expect(roundTimeToGrid(h(9, 0))).toEqual({ value: 540, adjustedFrom: null });
    expect(roundTimeToGrid(0)).toEqual({ value: 0, adjustedFrom: null });
    expect(roundTimeToGrid(1440)).toEqual({ value: 1440, adjustedFrom: null });
  });

  it('RN-02: 23h53 sobe para 24:00 (cabe só como fim) e nada passa de 24:00', () => {
    expect(roundTimeToGrid(h(23, 53))).toEqual({ value: 1440, adjustedFrom: h(23, 53) });
    expect(roundTimeToGrid(1441)).toBeNull();
    expect(roundTimeToGrid(-1)).toBeNull();
    expect(roundTimeToGrid(9.5)).toBeNull();
  });

  it('RN-02: início = fim após arredondar é detectável (9h00 às 9h05 colapsa em 09:00-09:00)', () => {
    const a = roundTimeToGrid(h(9, 0));
    const b = roundTimeToGrid(h(9, 5));
    expect(a?.value).toBe(b?.value);
  });

  it('RN-02: duração sempre sobe ao próximo múltiplo de 15', () => {
    expect(roundDurationUp(5)).toEqual({ value: 15, adjustedFrom: 5 });
    expect(roundDurationUp(15)).toEqual({ value: 15, adjustedFrom: null });
    expect(roundDurationUp(16)).toEqual({ value: 30, adjustedFrom: 16 });
    expect(roundDurationUp(0)).toBeNull();
    expect(roundDurationUp(-15)).toBeNull();
  });

  it('RN-02: fora da grade é rejeitado (formulário e importação), sem arredondar', () => {
    expect(checkGridTime(h(9, 7), 'start')).toEqual({ ok: false, error: 'NOT_IN_GRID' });
    expect(checkGridTime(h(9, 7), 'end')).toEqual({ ok: false, error: 'NOT_IN_GRID' });
    expect(checkGridTime(1.5, 'start')).toEqual({ ok: false, error: 'NOT_INTEGER' });
    expect(checkGridTime(540, 'start')).toEqual({ ok: true, value: 540 });
    expect(isOnGrid(540)).toBe(true);
    expect(isOnGrid(541)).toBe(false);
  });
});

describe('RN-01: 24:00 só como fim de bloco, início 24:00 não existe', () => {
  it('RN-01: 24:00 vale como fim e não vale como início', () => {
    expect(checkGridTime(1440, 'end')).toEqual({ ok: true, value: 1440 });
    expect(checkGridTime(1440, 'start')).toEqual({ ok: false, error: 'OUT_OF_RANGE' });
    expect(checkGridTime(1425, 'start')).toEqual({ ok: true, value: 1425 });
  });

  it('RN-01: 00:00 vale como início e não como fim; 1455 passa do dia', () => {
    expect(checkGridTime(0, 'start')).toEqual({ ok: true, value: 0 });
    expect(checkGridTime(0, 'end')).toEqual({ ok: false, error: 'OUT_OF_RANGE' });
    expect(checkGridTime(1455, 'end')).toEqual({ ok: false, error: 'OUT_OF_RANGE' });
    expect(checkGridTime(-15, 'start')).toEqual({ ok: false, error: 'OUT_OF_RANGE' });
  });

  it('RN-01 e RN-08: "das 22h à meia-noite" é 22:00-24:00 em formato 24 h', () => {
    expect(formatMinutes(22 * 60)).toBe('22:00');
    expect(formatMinutes(1440)).toBe('24:00');
    expect(formatMinutes(h(9, 5))).toBe('09:05');
    expect(formatMinutes(1441)).toBeNull();
    expect(formatMinutes(-1)).toBeNull();
  });
});
