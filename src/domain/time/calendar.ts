// Calendário próprio do domínio (T-014; ARCHITECTURE seção 5 "Calendário (M8)", RN-08, RF-21).
// Datas são valor puro `AAAA-MM-DD` (hora local, sem fuso, D-17). Nada de `Date`: só aritmética de inteiros.
// Intervalo suportado: 1970-01-01 .. 2100-12-31. Fora dele, as funções que produzem data devolvem `null`.

/** Texto `AAAA-MM-DD` já validado pelo calendário (use `parseDate` para obter de texto livre). */
export type DateStr = string;

/** Dia da semana: 0 (segunda) a 6 (domingo), como no DATA_MODEL. */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const MIN_YEAR = 1970;
export const MAX_YEAR = 2100;
export const DAYS_IN_WEEK = 7;
/** Início de semana padrão: segunda-feira (RN-08). */
export const DEFAULT_WEEK_START: DayOfWeek = 0;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAYS_PER_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Dias do mês (`month` 1..12); `null` se o mês ou o ano estiver fora do intervalo. */
export function daysInMonth(year: number, month: number): number | null {
  if (!Number.isInteger(year) || !Number.isInteger(month)) return null;
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12) return null;
  return month === 2 && isLeapYear(year) ? 29 : DAYS_PER_MONTH[month - 1]!;
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

function format(year: number, month: number, day: number): DateStr {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

export interface DateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** Data real do calendário, no formato exato `AAAA-MM-DD` e dentro de 1970..2100; senão `null`. */
export function parseDate(text: unknown): DateParts | null {
  if (typeof text !== 'string') return null;
  const m = DATE_RE.exec(text);
  if (m === null) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const max = daysInMonth(year, month);
  if (max === null || day < 1 || day > max) return null;
  return { year, month, day };
}

export function isValidDate(text: unknown): text is DateStr {
  return parseDate(text) !== null;
}

/** Monta a data a partir das partes; `null` se não for uma data real no intervalo. */
export function makeDate(year: number, month: number, day: number): DateStr | null {
  const max = daysInMonth(year, month);
  if (max === null || !Number.isInteger(day) || day < 1 || day > max) return null;
  return format(year, month, day);
}

/** Dias desde 1970-01-01 (negativo não ocorre no intervalo). Algoritmo de dias civis (proléptico gregoriano). */
export function toDayNumber(date: DateStr): number {
  const p = parseDate(date);
  if (p === null) throw new RangeError(`Data inválida: ${String(date)}`);
  const y = p.month <= 2 ? p.year - 1 : p.year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (p.month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + p.day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Inverso de `toDayNumber`; `null` se o resultado sair de 1970..2100. */
export function fromDayNumber(days: number): DateStr | null {
  if (!Number.isInteger(days)) return null;
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  return makeDate(year, month, day);
}

/** Soma `n` dias (negativo subtrai). `null` se a data de entrada for inválida ou o resultado sair do intervalo. */
export function addDays(date: DateStr, n: number): DateStr | null {
  if (!Number.isInteger(n) || !isValidDate(date)) return null;
  return fromDayNumber(toDayNumber(date) + n);
}

/** Dia da semana da data: 0 segunda .. 6 domingo. */
export function dayOfWeek(date: DateStr): DayOfWeek {
  // 1970-01-01 foi quinta-feira (índice 3).
  return ((((toDayNumber(date) + 3) % 7) + 7) % 7) as DayOfWeek;
}

/** Diferença `b - a` em dias. */
export function diffDays(a: DateStr, b: DateStr): number {
  return toDayNumber(b) - toDayNumber(a);
}

/** Compara datas (negativo, 0 ou positivo). O texto `AAAA-MM-DD` ordena igual à ordem cronológica. */
export function compareDates(a: DateStr, b: DateStr): number {
  return toDayNumber(a) - toDayNumber(b);
}

export function isDayOfWeek(value: unknown): value is DayOfWeek {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 6;
}

/**
 * Primeiro dia da semana que contém `date`, para a semana começando em `weekStart` (padrão segunda, RN-08).
 * `null` se o primeiro dia sair do intervalo (ex.: 1970-01-01 com início na segunda).
 */
export function firstDayOfWeek(date: DateStr, weekStart: DayOfWeek = DEFAULT_WEEK_START): DateStr | null {
  const offset = (dayOfWeek(date) - weekStart + DAYS_IN_WEEK) % DAYS_IN_WEEK;
  return addDays(date, -offset);
}

/** Os 7 dias da semana a partir do primeiro dia; `null` se algum sair do intervalo. */
export function weekDates(firstDay: DateStr): readonly DateStr[] | null {
  const out: DateStr[] = [];
  for (let i = 0; i < DAYS_IN_WEEK; i += 1) {
    const d = addDays(firstDay, i);
    if (d === null) return null;
    out.push(d);
  }
  return out;
}
