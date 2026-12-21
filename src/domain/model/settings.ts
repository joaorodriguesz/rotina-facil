// Configurações e contadores de uso (T-018; DATA_MODEL `kv/settings` e `kv/usage`, "Domínio dos campos"; RN-06, RN-07, RN-35, RN-81, D-47).
// Tipos e padrões puros: sem DOM, relógio nem armazenamento. O esquema é fechado aqui; exportação (T-054) e telas só o usam.
import type { NoticeText, ReminderInterval, Settings, Usage } from './types';

/** Intervalo mínimo entre blocos (RN-07), em minutos. */
export const MIN_GAP_VALUES = [0, 15, 30] as const;
export type MinGap = (typeof MIN_GAP_VALUES)[number];

/** Intervalo do lembrete por tipo (RF-28, RN-81), em minutos; valor fora da lista é impossível. */
export const REMINDER_INTERVALS: readonly ReminderInterval[] = [15, 30, 45, 60];

/** Texto dos avisos do sistema (D-47): genérico por padrão; o nome do tipo só por opção. */
export const NOTICE_TEXTS: readonly NoticeText[] = ['generic', 'withTypeName'];

export const REMINDERS_MAX = 10;
export const EXPORT_REMINDER_DAYS_MIN = 1;
export const EXPORT_REMINDER_DAYS_MAX = 365;
export const USAGE_MAX = 1_000_000_000;

/** Padrões válidos sem depender de RF-21. */
export const DEFAULT_SETTINGS: Settings = {
  weekStartDay: 0,
  activeStart: 360,
  activeEnd: 1320,
  minGap: 0,
  exportReminderDays: 14,
  noticeText: 'generic',
  reminders: [],
};

/** Padrão de lembrete de um tipo sem entrada gravada (DATA_MODEL). */
export const DEFAULT_REMINDER = { enabled: true, intervalMin: 30 } as const;

export const DEFAULT_USAGE: Usage = { phrasesTotal: 0, phrasesUnderstood: 0 };
