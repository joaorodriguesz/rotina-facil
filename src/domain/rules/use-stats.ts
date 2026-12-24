// "Meu uso", parte 2 (T-049; RF-23, RN-26, RN-28, D-25). Cálculo puro sobre as semanas gravadas: quem chama dá a data de hoje.
// Sem a taxa H3 (suspensa por D-81).
import type { Week } from '../model/types';
import { addDays, firstDayOfWeek } from '../time/calendar';
import type { DateStr, DayOfWeek } from '../time/calendar';
import { ownerOf } from '../time/week';

/** H2 (D-09, RN-28): uma semana aceita está na meta com até este número de ajustes na aceitação. */
export const H2_MAX_ADJUSTMENTS = 3;
/** D-08, D-25: janela deslizante de 4 semanas, com ao menos 3 aceitas. */
export const WINDOW_WEEKS = 4;
export const WINDOW_MIN_ACCEPTED = 3;

export interface AcceptedWeek {
  readonly weekStart: DateStr;
  /** Valor congelado na aceitação (RN-26). */
  readonly adjustments: number;
  readonly withinGoal: boolean;
}

export interface UseStats {
  readonly maxAdjustments: number;
  /** Semanas aceitas, da mais recente para a mais antiga. */
  readonly accepted: readonly AcceptedWeek[];
  readonly withinGoal: number;
  /** D-25: a meta geral é a maioria das semanas aceitas dentro da meta. */
  readonly majorityWithinGoal: boolean;
  readonly window: {
    readonly from: DateStr;
    readonly to: DateStr;
    readonly accepted: number;
    readonly met: boolean;
    /** Ainda não há nada aceito tão antigo quanto a janela: não dá para dizer que a meta falhou. */
    readonly short: boolean;
  };
}

type WeekFacts = Pick<Week, 'weekStart' | 'createdAt' | 'accepted' | 'adjustmentsAtAcceptance'>;

/**
 * A janela termina na semana atual se ela já foi aceita; senão, na anterior (a semana em andamento não conta contra).
 * `null` só se as datas saírem de 1970..2100.
 */
export function useStats(weeks: readonly WeekFacts[], today: DateStr, weekStartDay: DayOfWeek): UseStats | null {
  const accepted = weeks
    .filter((w) => w.accepted !== null && w.adjustmentsAtAcceptance !== null)
    .map((w) => {
      const adjustments = w.adjustmentsAtAcceptance as number;
      return { weekStart: w.weekStart, adjustments, withinGoal: adjustments <= H2_MAX_ADJUSTMENTS };
    })
    .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1));
  const current = ownerOf(today, weeks)?.weekStart ?? firstDayOfWeek(today, weekStartDay);
  if (current === null) return null;
  const startsIn = (start: DateStr): boolean => {
    const end = addDays(start, 6);
    return end !== null && accepted.some((w) => w.weekStart >= start && w.weekStart <= end);
  };
  const last = startsIn(current) ? current : addDays(current, -7);
  const from = last === null ? null : addDays(last, -7 * (WINDOW_WEEKS - 1));
  const to = last === null ? null : addDays(last, 6);
  const oldestEnd = from === null ? null : addDays(from, 6);
  if (from === null || to === null || oldestEnd === null) return null;
  let inWindow = 0;
  for (let i = 0; i < WINDOW_WEEKS; i += 1) {
    const start = addDays(from, 7 * i);
    if (start !== null && startsIn(start)) inWindow += 1;
  }
  const withinGoal = accepted.filter((w) => w.withinGoal).length;
  const met = inWindow >= WINDOW_MIN_ACCEPTED;
  return {
    maxAdjustments: H2_MAX_ADJUSTMENTS,
    accepted,
    withinGoal,
    majorityWithinGoal: withinGoal * 2 > accepted.length,
    window: { from, to, accepted: inWindow, met, short: !met && !accepted.some((w) => w.weekStart <= oldestEnd) },
  };
}
