import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayOfWeek,
  daysInMonth,
  diffDays,
  firstDayOfWeek,
  fromDayNumber,
  isLeapYear,
  isValidDate,
  makeDate,
  toDayNumber,
  weekDates,
} from '../../src/domain/time/calendar';

describe('RN-08: calendário próprio (datas como valor puro, hora de parede sem fuso)', () => {
  it('RN-08: bissextos 2000 (sim), 1900 (não), 2024 (sim), 2100 (não)', () => {
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2023)).toBe(false);
  });

  it('RN-08: 29 de fevereiro só existe em ano bissexto dentro de 1970..2100', () => {
    expect(isValidDate('2000-02-29')).toBe(true);
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2023-02-29')).toBe(false);
    expect(isValidDate('2100-02-29')).toBe(false);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
  });

  it('RN-08: rejeita data fora do formato ou do intervalo 1970..2100', () => {
    for (const bad of ['1969-12-31', '2101-01-01', '1900-01-01', '2024-13-01', '2024-00-10', '2024-04-31', '2024-1-01', '2024-01-1', ' 2024-01-01', '2024-01-01T00:00', '', '20240101']) {
      expect(isValidDate(bad), bad).toBe(false);
    }
    expect(isValidDate(20240101)).toBe(false);
    expect(isValidDate(null)).toBe(false);
    expect(isValidDate('1970-01-01')).toBe(true);
    expect(isValidDate('2100-12-31')).toBe(true);
    expect(makeDate(2024, 2, 30)).toBeNull();
    expect(makeDate(2024, 2, 29)).toBe('2024-02-29');
  });

  const WEEKDAYS: ReadonlyArray<readonly [string, number]> = [
    ['1970-01-01', 3], // quinta
    ['2000-01-01', 5], // sábado
    ['2000-02-29', 1], // terça
    ['2000-03-01', 2], // quarta
    ['2024-01-01', 0], // segunda
    ['2024-02-29', 3], // quinta
    ['2024-03-01', 4], // sexta
    ['2026-12-21', 0], // segunda
    ['2026-12-27', 6], // domingo
    ['2100-01-01', 4], // sexta
    ['2100-12-31', 4], // sexta
  ];

  it.each(WEEKDAYS)('RN-08: dia da semana de %s é %i (0 segunda .. 6 domingo)', (date, expected) => {
    expect(dayOfWeek(date)).toBe(expected);
  });

  const ADD: ReadonlyArray<readonly [string, number, string | null]> = [
    ['2024-02-28', 1, '2024-02-29'],
    ['2024-02-29', 1, '2024-03-01'],
    ['2023-02-28', 1, '2023-03-01'],
    ['2000-02-28', 2, '2000-03-01'],
    ['2026-12-31', 1, '2027-01-01'], // virada de ano
    ['2027-01-01', -1, '2026-12-31'],
    ['2023-12-31', 366, '2024-12-31'],
    ['2024-01-01', 366, '2025-01-01'],
    ['2026-12-21', 7, '2026-12-28'],
    ['2026-12-21', 0, '2026-12-21'],
    ['1970-01-01', -1, null],
    ['2100-12-31', 1, null],
    ['2100-12-30', 1, '2100-12-31'],
    ['1970-01-02', -1, '1970-01-01'],
  ];

  it.each(ADD)('RN-08: soma de dias %s + %i = %s', (date, n, expected) => {
    expect(addDays(date, n)).toBe(expected);
  });

  it('RN-08: soma de dias recusa entrada inválida e passo não inteiro', () => {
    expect(addDays('2023-02-29', 1)).toBeNull();
    expect(addDays('2024-01-01', 0.5)).toBeNull();
    expect(addDays('2024-01-01', Number.NaN)).toBeNull();
  });

  it('RN-08: número do dia e volta são exatos em todo o intervalo 1970..2100 (confere com o relógio do teste)', () => {
    const start = Date.UTC(1970, 0, 1);
    const end = Date.UTC(2100, 11, 31);
    const MS = 86_400_000;
    let n = 0;
    for (let t = start; t <= end; t += MS, n += 1) {
      const d = new Date(t);
      const text = `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
      if (toDayNumber(text) !== n) throw new Error(`toDayNumber(${text}) !== ${n}`);
      if (fromDayNumber(n) !== text) throw new Error(`fromDayNumber(${n}) !== ${text}`);
      if (dayOfWeek(text) !== (d.getUTCDay() + 6) % 7) throw new Error(`dayOfWeek(${text})`);
    }
    expect(n).toBe(47_847);
  });

  it('RN-08: diferença entre datas e dia fora do intervalo', () => {
    expect(diffDays('2024-01-01', '2025-01-01')).toBe(366);
    expect(diffDays('2025-01-01', '2024-01-01')).toBe(-366);
    expect(fromDayNumber(-1)).toBeNull();
    expect(fromDayNumber(toDayNumber('2100-12-31') + 1)).toBeNull();
    expect(() => toDayNumber('2023-02-30')).toThrow(RangeError);
  });
});

describe('RN-08 e RF-21: semana com início parametrizado (weekStart, padrão segunda)', () => {
  it('RN-08: o padrão é a segunda-feira', () => {
    expect(firstDayOfWeek('2026-12-23')).toBe('2026-12-21');
    expect(firstDayOfWeek('2026-12-21')).toBe('2026-12-21');
    expect(firstDayOfWeek('2026-12-27')).toBe('2026-12-21');
  });

  const STARTS: ReadonlyArray<readonly [number, string, string]> = [
    // início, data (quarta 2026-12-23), primeiro dia esperado
    [0, '2026-12-23', '2026-12-21'], // segunda
    [1, '2026-12-23', '2026-12-22'], // terça
    [2, '2026-12-23', '2026-12-23'], // quarta
    [3, '2026-12-23', '2026-12-17'], // quinta
    [5, '2026-12-23', '2026-12-19'], // sábado
    [6, '2026-12-23', '2026-12-20'], // domingo
    [6, '2026-12-20', '2026-12-20'],
    [6, '2026-12-19', '2026-12-13'],
  ];

  it.each(STARTS)('RF-21: weekStart %i, data %s, primeiro dia %s', (start, date, first) => {
    expect(firstDayOfWeek(date, start as 0 | 1 | 2 | 3 | 4 | 5 | 6)).toBe(first);
  });

  it('RN-08: a semana atravessa a virada de ano', () => {
    expect(firstDayOfWeek('2027-01-01')).toBe('2026-12-28');
    expect(weekDates('2026-12-28')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  });

  it('RN-08: primeiro dia que sairia de 1970 ou 2100 devolve null', () => {
    expect(firstDayOfWeek('1970-01-01')).toBeNull(); // quinta; segunda anterior é 1969-12-29
    expect(firstDayOfWeek('1970-01-01', 3)).toBe('1970-01-01');
    expect(weekDates('2100-12-27')).toBeNull(); // 7 dias passariam de 2100-12-31
    expect(weekDates('2100-12-25')?.length).toBe(7);
  });
});
