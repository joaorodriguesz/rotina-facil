// Intervalos do dia: união de fixos, lacunas livres e checagem de sessão (T-015; RN-03, RN-04, RN-05, RN-09, RF-07).
// Tudo em minutos do dia, grade de 15 (T-014). Intervalos são meio abertos [start, end): encostar não é sobrepor.
// Funções puras e determinísticas; dado inválido volta como `Result` com erro, nunca lança.
import { checkGridTime, MINUTES_PER_DAY } from '../time/grid';

export interface Interval {
  readonly start: number;
  readonly end: number;
}

export type IntervalError = 'INVALID_INTERVAL';
export type SessionPlacementError = IntervalError | 'SESSION_OVER_FIXED';

export type Result<T, E extends string> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

/** Intervalo válido: início 0..1425, fim 15..1440, ambos na grade, início < fim (RN-01). */
export function isValidInterval(i: Interval): boolean {
  return checkGridTime(i.start, 'start').ok && checkGridTime(i.end, 'end').ok && i.start < i.end;
}

/** Sobreposição real (área em comum > 0). Encostando (fim de um = início do outro) não sobrepõe. */
export function intervalsOverlap(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * União dos fixos de um dia (RN-09): ordenada, sem sobreposição; blocos que encostam são fundidos.
 * Qualquer intervalo inválido recusa a lista inteira (nada é descartado em silêncio).
 */
export function unionIntervals(list: readonly Interval[]): Result<readonly Interval[], IntervalError> {
  if (!list.every(isValidInterval)) return { ok: false, error: 'INVALID_INTERVAL' };
  const sorted = [...list].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: Interval[] = [];
  for (const cur of sorted) {
    const last = out[out.length - 1];
    if (last !== undefined && cur.start <= last.end) {
      if (cur.end > last.end) out[out.length - 1] = { start: last.start, end: cur.end };
    } else {
      out.push({ start: cur.start, end: cur.end });
    }
  }
  return { ok: true, value: out };
}

/**
 * Lacunas livres do dia (RN-09): o que sobra de `bounds` (padrão o dia inteiro, 24 h) depois da UNIÃO dos
 * bloqueios. Bloqueios fora de `bounds` são recortados. Não aplica intervalo mínimo (RN-07) nem duração.
 */
export function freeGaps(
  blocked: readonly Interval[],
  bounds: Interval = { start: 0, end: MINUTES_PER_DAY },
): Result<readonly Interval[], IntervalError> {
  if (!isValidInterval(bounds)) return { ok: false, error: 'INVALID_INTERVAL' };
  const union = unionIntervals(blocked);
  if (!union.ok) return union;
  const gaps: Interval[] = [];
  let cursor = bounds.start;
  for (const b of union.value) {
    if (b.end <= bounds.start) continue;
    if (b.start >= bounds.end) break;
    if (b.start > cursor) gaps.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < bounds.end) gaps.push({ start: cursor, end: bounds.end });
  return { ok: true, value: gaps };
}

/** Total de minutos bloqueados pela união dos intervalos. */
export function blockedMinutes(list: readonly Interval[]): Result<number, IntervalError> {
  const union = unionIntervals(list);
  if (!union.ok) return union;
  return { ok: true, value: union.value.reduce((sum, i) => sum + (i.end - i.start), 0) };
}

/** Sessão sobre fixo é PROIBIDA (RN-05a, RN-03, RN-04), inclusive no ajuste manual. Encostar é permitido. */
export function checkSessionPlacement(session: Interval, fixed: readonly Interval[]): Result<Interval, SessionPlacementError> {
  if (!isValidInterval(session) || !fixed.every(isValidInterval)) return { ok: false, error: 'INVALID_INTERVAL' };
  if (fixed.some((f) => intervalsOverlap(session, f))) return { ok: false, error: 'SESSION_OVER_FIXED' };
  return { ok: true, value: session };
}
