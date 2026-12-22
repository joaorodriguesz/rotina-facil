// Visão do dia (T-043; RF-14, E-04). Funções puras sobre os blocos da semana: o que aparece na linha do tempo, onde fica
// a hora atual e o que o formulário recebe de uma lacuna. A leitura é a da semana (`loadWeekView`).
import { addDays, type DateStr, type DayOfWeek } from '../domain/time/calendar';
import { systemClock, type Clock, type LocalNow } from '../platform/clock';
import type { WeekBlock } from './week-view';

export type DayEntry =
  | { readonly kind: 'block'; readonly start: number; readonly end: number; readonly block: WeekBlock }
  | { readonly kind: 'gap'; readonly start: number; readonly end: number };

/** Blocos da coluna em ordem, com as lacunas do dia ativo entre eles (sobrepostos contam uma vez, como nas horas livres). */
export function dayEntries(blocks: readonly WeekBlock[], column: number, activeStart: number, activeEnd: number): readonly DayEntry[] {
  const out: DayEntry[] = [];
  let covered = activeStart;
  const gap = (to: number): void => {
    if (to > covered) out.push({ kind: 'gap', start: covered, end: to });
  };
  for (const block of blocks.filter((b) => b.column === column).sort((a, b) => a.start - b.start || a.end - b.end)) {
    gap(Math.min(block.start, activeEnd));
    out.push({ kind: 'block', start: block.start, end: block.end, block });
    covered = Math.max(covered, block.end);
  }
  gap(activeEnd);
  return out;
}

export type NowMark =
  | { readonly at: 'entry'; readonly index: number; readonly fraction: number }
  /** Antes da entrada `index` (`index` = quantidade de entradas: depois de todas). */
  | { readonly at: 'between'; readonly index: number };

/** Uma só marca: na primeira entrada que contém o minuto; fora de todas, antes da próxima ou no fim. */
export function nowMark(entries: readonly DayEntry[], minute: number): NowMark {
  const index = entries.findIndex((e) => minute >= e.start && minute < e.end);
  if (index >= 0) {
    const { start, end } = entries[index]!;
    return { at: 'entry', index, fraction: (minute - start) / (end - start) };
  }
  const next = entries.findIndex((e) => e.start > minute);
  return { at: 'between', index: next < 0 ? entries.length : next };
}

/** O que o formulário recebe de "Adicionar aqui": o dia da semana e até 1 h a partir do começo da lacuna. */
export interface Prefill {
  readonly days: readonly DayOfWeek[];
  readonly start: number;
  readonly end: number;
}

export const gapPrefill = (day: DayOfWeek, gap: { readonly start: number; readonly end: number }): Prefill => ({
  days: [day],
  start: gap.start,
  end: Math.min(gap.start + 60, gap.end),
});

export const localNow = (clock: Clock = systemClock): LocalNow => clock.localNow();

/** Dia vizinho. `null` = hoje, na entrada e na saída (assim a tela acompanha a virada do dia). */
export function shiftDay(current: DateStr | null, direction: -1 | 1, today: DateStr): DateStr | null {
  const next = addDays(current ?? today, direction);
  if (next === null) return current;
  return next === today ? null : next;
}

// Volta do formulário ao mesmo dia. Só em memória, e vale uma vez.
let focused: DateStr | null = null;
export const focusDay = (date: DateStr): void => void (focused = date);
export const takeFocusedDay = (): DateStr | null => {
  const date = focused;
  focused = null;
  return date;
};
