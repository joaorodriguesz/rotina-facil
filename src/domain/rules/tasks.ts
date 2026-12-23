// Tarefas do dia (T-046; RF-15, RN-50..54). Funções puras: ordem, horário contra os fixos e limpeza das concluídas.
import type { Task, TaskCleanupNotice, Timestamp } from '../model/types';
import type { DateStr } from '../time/calendar';
import { freeGaps, intervalsOverlap, type Interval } from './intervals';

/** Do dia: sem horário primeiro, pela posição (RN-52); depois as com horário, pelo início. */
export function tasksOfDay(tasks: readonly Task[], date: DateStr): readonly Task[] {
  return tasks
    .filter((t) => t.date === date)
    .sort((a, b) => (a.start ?? -1) - (b.start ?? -1) || (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
}

/** Pendentes de dias passados: não migram sozinhas (RN-53). */
export function pendingTasks(tasks: readonly Task[], today: DateStr): readonly Task[] {
  return tasks
    .filter((t) => !t.done && t.date < today)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? -1) - (b.start ?? -1) || (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
}

export const nextPosition = (tasks: readonly Task[], date: DateStr): number =>
  1 + tasks.reduce((max, t) => (t.date === date ? Math.max(max, t.position ?? 0) : max), 0); // sem spread: não estoura a pilha

/** RN-51: `null` se o horário não cruza nenhum fixo; senão, as lacunas livres do dia. Fixos sempre na grade (RN-01). */
export function fixedConflict(slot: Interval, fixed: readonly Interval[]): readonly Interval[] | null {
  if (!fixed.some((f) => intervalsOverlap(slot, f))) return null;
  const gaps = freeGaps(fixed);
  return gaps.ok ? gaps.value : [];
}

const DAY = 86_400;
export const DONE_KEEP_DAYS = 90;
export const CLEANUP_NOTICE_DAYS = 7;

const inBatch = (task: Task, notice: TaskCleanupNotice): boolean => task.done && task.doneAt !== null && task.doneAt <= notice.doneUpTo;

/**
 * Aviso a gravar ao mostrar a tela inicial (RN-53): o lote já avisado continua enquanto tiver tarefas; sem ele, entram as
 * concluídas a 7 dias (ou menos) de completar 90. `null` = nada a avisar.
 */
export function cleanupNotice(tasks: readonly Task[], notice: TaskCleanupNotice | null, now: Timestamp): TaskCleanupNotice | null {
  if (notice !== null && tasks.some((t) => inBatch(t, notice))) return notice;
  const doneUpTo = now - (DONE_KEEP_DAYS - CLEANUP_NOTICE_DAYS) * DAY;
  const next = { at: now, doneUpTo };
  return tasks.some((t) => inBatch(t, next)) ? next : null;
}

/** "N tarefas serão apagadas em X dias". */
export function cleanupWarning(tasks: readonly Task[], notice: TaskCleanupNotice, now: Timestamp): { count: number; days: number } {
  return {
    count: tasks.filter((t) => inBatch(t, notice)).length,
    days: Math.max(1, Math.ceil((notice.at + CLEANUP_NOTICE_DAYS * DAY - now) / DAY)),
  };
}

/** O que pode ser apagado agora: do lote avisado há 7 dias ou mais e concluída há 90 ou mais. Sem aviso, nada. */
export function expiredTasks(tasks: readonly Task[], notice: TaskCleanupNotice | null, now: Timestamp): readonly Task[] {
  if (notice === null || now - notice.at < CLEANUP_NOTICE_DAYS * DAY) return [];
  return tasks.filter((t) => inBatch(t, notice) && now - t.doneAt! >= DONE_KEEP_DAYS * DAY);
}
