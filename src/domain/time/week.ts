// Início da semana parametrizado (T-014; RN-08, RF-21).
// Regra do backlog (a confirmar com business-product): mudar o início só vale para semanas ainda não gravadas;
// a semana gravada guarda o `weekStartDay` com que nasceu e o mantém.
import { DEFAULT_WEEK_START, addDays, firstDayOfWeek } from './calendar';
import type { DateStr, DayOfWeek } from './calendar';

export interface WeekKey {
  /** Data do primeiro dia da semana (chave de `weeks`). */
  readonly weekStart: DateStr;
  readonly weekStartDay: DayOfWeek;
}

/**
 * Semana que contém `date`. Se já existe uma semana gravada que a contém, vale o início dela;
 * senão vale o `configured` (padrão segunda). `null` se o primeiro dia sair de 1970..2100.
 * `saved` é a semana gravada que contém a data (a busca pela chave é de quem chama).
 */
export function resolveWeek(
  date: DateStr,
  configured: DayOfWeek = DEFAULT_WEEK_START,
  saved: WeekKey | null = null,
): WeekKey | null {
  if (saved !== null) return { weekStart: saved.weekStart, weekStartDay: saved.weekStartDay };
  const first = firstDayOfWeek(date, configured);
  return first === null ? null : { weekStart: first, weekStartDay: configured };
}

/** Semana passada (congelada, RN-65): o 7º dia é anterior a `today`. A semana atual e as futuras não são. */
export function isPastWeek(weekStart: DateStr, today: DateStr): boolean {
  const last = addDays(weekStart, 6);
  return last !== null && last < today; // `AAAA-MM-DD` ordena como texto
}
