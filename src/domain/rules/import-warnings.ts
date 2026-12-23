// Contagem de sobreposições de um estado importado (T-055; I-05c, RN-62, RN-05, RN-11, RN-51). Pura; não altera nada.
import type { ImportWarnings } from '../model/import-error';
import type { AppState, Session, Week } from '../model/types';
import { dayOfWeek } from '../time/calendar';
import { intervalsOverlap } from './intervals';

const span = (s: Session): { start: number; end: number } => ({ start: s.start, end: s.start + s.minutes });

/** Pares que se cruzam: sessões (mesmo dia) ou fixos (algum dia em comum). */
function countPairs<T>(list: readonly T[], clash: (a: T, b: T) => boolean): number {
  let n = 0;
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) if (clash(list[i]!, list[j]!)) n += 1;
  }
  return n;
}

/** Sessões sobre alguma cópia de fixo não suprimida da própria semana. */
function sessionsOverFixed(week: Week): number {
  const off = new Set(week.suppressed.map((s) => `${s.fixedId}:${s.day}`));
  return week.sessions.filter((s) =>
    week.fixedCopy.some((f) => f.days.includes(s.day) && !off.has(`${f.id}:${s.day}`) && intervalsOverlap(span(s), f)),
  ).length;
}

/** Grupos (atividade, dia) com mais de uma sessão em que alguma não é manual. */
function sameDayNotManual(week: Week): number {
  const groups = new Map<string, { size: number; auto: boolean }>();
  for (const s of week.sessions) {
    const key = `${s.activityId}:${s.day}`;
    const group = groups.get(key) ?? { size: 0, auto: false };
    groups.set(key, { size: group.size + 1, auto: group.auto || !s.manual });
  }
  return [...groups.values()].filter((g) => g.size > 1 && g.auto).length;
}

export function countImportWarnings(state: AppState): ImportWarnings {
  const sum = (count: (week: Week) => number): number => state.weeks.reduce((n, w) => n + count(w), 0);
  return {
    OVERLAP_SESSION_FIXED: sum(sessionsOverFixed),
    OVERLAP_SESSION_SESSION: sum((w) => countPairs(w.sessions, (a, b) => a.day === b.day && intervalsOverlap(span(a), span(b)))),
    OVERLAP_FIXED_FIXED: countPairs(state.fixed, (a, b) => intervalsOverlap(a, b) && a.days.some((d) => b.days.includes(d))),
    OVERLAP_TASK_FIXED: state.tasks.filter((t) => {
      if (t.start === null || t.minutes === null) return false;
      const day = dayOfWeek(t.date);
      const slot = { start: t.start, end: t.start + t.minutes };
      return state.fixed.some((f) => f.days.includes(day) && intervalsOverlap(slot, f));
    }).length,
    SAME_DAY_NOT_MANUAL: sum(sameDayNotManual),
  };
}
