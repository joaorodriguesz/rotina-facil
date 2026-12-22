// Fixo sobre fixo: permitido, com aviso (T-015; RN-05c, RN-05d, RF-07). Nunca impede o salvamento.
import type { DayOfWeek } from '../time/calendar';
import { intervalsOverlap } from './intervals';

/** Forma mínima de um fixo (serve a `FixedItem` e `FixedCopy`). */
export interface FixedLike {
  readonly id: number;
  readonly typeId: number;
  readonly days: readonly DayOfWeek[];
  readonly start: number;
  readonly end: number;
}

/** `conflict`: horários se sobrepõem (marca "conflito"); `duplicate`: mesmo tipo e horário idêntico (pede confirmação). */
export type FixedOverlapKind = 'conflict' | 'duplicate';

export interface FixedOverlapWarning {
  /** Menor id do par de fixos. */
  readonly firstId: number;
  readonly secondId: number;
  readonly kind: FixedOverlapKind;
  /** Dias em que os dois coincidem, em ordem crescente. */
  readonly days: readonly DayOfWeek[];
}

/**
 * Avisos de sobreposição entre fixos, só nos dias em que os dois ocorrem. Ordem estável: por (firstId, secondId).
 * Fixos com horário inválido (início >= fim) ou o mesmo id duas vezes não geram aviso. Lista vazia = sem avisos.
 */
export function findFixedOverlaps(items: readonly FixedLike[]): readonly FixedOverlapWarning[] {
  const sorted = [...items].sort((a, b) => a.id - b.id);
  const out: FixedOverlapWarning[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const a = sorted[i]!;
      const b = sorted[j]!;
      if (a.id === b.id || a.start >= a.end || b.start >= b.end) continue;
      if (!intervalsOverlap(a, b)) continue;
      const days = a.days.filter((d) => b.days.includes(d)).sort((x, y) => x - y);
      const shared = days.filter((d, k) => days.indexOf(d) === k);
      if (shared.length === 0) continue;
      const duplicate = a.typeId === b.typeId && a.start === b.start && a.end === b.end;
      out.push({ firstId: a.id, secondId: b.id, kind: duplicate ? 'duplicate' : 'conflict', days: shared });
    }
  }
  return out;
}
