// Início da semana parametrizado (T-014; RN-08, RF-21).
// Regra do backlog (a confirmar com business-product): mudar o início só vale para semanas ainda não gravadas;
// a semana gravada guarda o `weekStartDay` com que nasceu e o mantém.
import { DEFAULT_WEEK_START, addDays, dayOfWeek, firstDayOfWeek } from './calendar';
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

/** O que decide de quem é um dia: o início da janela de 7 dias e quando a semana foi gravada. */
export interface SavedSpan {
  readonly weekStart: DateStr;
  readonly createdAt: number;
}

/**
 * Semana gravada a que `date` pertence (D-87). Depois de trocar o início da semana as janelas podem se cruzar: vale a
 * gravada há mais tempo (no empate, a de início anterior), para o que já foi planejado nunca sumir nem duplicar.
 */
export function ownerOf<T extends SavedSpan>(date: DateStr, saved: readonly T[]): T | null {
  let owner: T | null = null;
  for (const w of saved) {
    const end = addDays(w.weekStart, 6);
    if (w.weekStart > date || (end !== null && end < date)) continue;
    if (owner === null || w.createdAt < owner.createdAt || (w.createdAt === owner.createdAt && w.weekStart < owner.weekStart)) owner = w;
  }
  return owner;
}

/** Dias (0 segunda..6 domingo) da janela iniciada em `weekStart` que pertencem a OUTRA semana gravada. */
export function daysElsewhere(weekStart: DateStr, saved: readonly SavedSpan[]): DayOfWeek[] {
  const out: DayOfWeek[] = [];
  for (let i = 0; i < 7; i += 1) {
    const date = addDays(weekStart, i);
    if (date === null) continue;
    const owner = ownerOf(date, saved);
    if (owner !== null && owner.weekStart !== weekStart) out.push(dayOfWeek(date));
  }
  return out;
}
