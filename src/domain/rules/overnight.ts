// Fixo que cruza a meia-noite vira par de dois blocos ligados (T-015; RN-66, RN-01, RF-03e).
// Ex.: domingo 22:00-06:00 = domingo 22:00-24:00 + segunda 00:00-06:00.
import { addDays, type DateStr, type DayOfWeek, isDayOfWeek } from '../time/calendar';
import { checkGridTime, MINUTES_PER_DAY } from '../time/grid';
import type { Result } from './intervals';

export interface DayBlock {
  readonly days: readonly DayOfWeek[];
  readonly start: number;
  readonly end: number;
}

export type OvernightSplit =
  | { readonly kind: 'single'; readonly block: DayBlock }
  | { readonly kind: 'pair'; readonly first: DayBlock; readonly second: DayBlock };

export type OvernightError = 'NO_DAYS' | 'INVALID_DAY' | 'INVALID_TIME' | 'ZERO_LENGTH';

/**
 * Divide um fixo informado como início/fim. `end` menor que `start` cruza a meia-noite e vira par (a segunda metade
 * cai no dia seguinte; domingo vira segunda). `end` 0 ("à meia-noite") é 24:00 do mesmo dia: bloco único, sem par (RN-01).
 * Início = fim não é aceito (nem 0 h nem 24 h). Os dias de `first` saem ordenados e sem repetição; `second.days[i]` é sempre `(first.days[i] + 1) % 7` (pareamento
 * posicional, sem reordenar; domingo 6 -> segunda 0).
 */
export function splitOvernight(days: readonly number[], start: number, end: number): Result<OvernightSplit, OvernightError> {
  if (days.length === 0) return { ok: false, error: 'NO_DAYS' };
  if (!days.every(isDayOfWeek)) return { ok: false, error: 'INVALID_DAY' };
  if (!checkGridTime(start, 'start').ok) return { ok: false, error: 'INVALID_TIME' };
  const rawEnd = end === 0 && start > 0 ? MINUTES_PER_DAY : end;
  if (rawEnd !== 0 && !checkGridTime(rawEnd, 'end').ok) return { ok: false, error: 'INVALID_TIME' };
  if (rawEnd === start) return { ok: false, error: 'ZERO_LENGTH' };
  const sorted = [...new Set(days as readonly DayOfWeek[])].sort((a, b) => a - b);
  if (rawEnd > start) return { ok: true, value: { kind: 'single', block: { days: sorted, start, end: rawEnd } } };
  const next = sorted.map((d) => ((d + 1) % 7) as DayOfWeek);
  return {
    ok: true,
    value: {
      kind: 'pair',
      first: { days: sorted, start, end: MINUTES_PER_DAY },
      second: { days: next, start: 0, end: rawEnd },
    },
  };
}

/** Identificador do par: o menor `id` das duas metades (DATA_MODEL I-13). */
export function pairIdOf(idA: number, idB: number): number {
  return Math.min(idA, idB);
}

/**
 * Data da segunda metade de uma noite que começa em `date`: o dia seguinte, inclusive na virada de semana, mês e ano
 * (31/12 -> 01/01). `null` se `date` for inválida ou o dia seguinte sair de 1970..2100.
 */
export function overnightSecondDate(date: DateStr): DateStr | null {
  return addDays(date, 1);
}
