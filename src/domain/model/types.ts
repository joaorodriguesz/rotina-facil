// Tipos do domínio puro (T-014; DATA_MODEL "Entidades" e "Domínio dos campos"). Só formas: validação e regras vêm em tarefas próprias.
// IDs são inteiros crescentes controlados pelo app; horários são minutos do dia na grade de 15; datas são `AAAA-MM-DD`;
// carimbos são segundos desde 1970 UTC dados pelo relógio injetado (o domínio não lê relógio).
import type { ReminderMark } from '../reminders/due-reminders';
import type { ColorId, IconId } from './type-catalog';
import type { DateStr, DayOfWeek } from '../time/calendar';

export type Id = number;
/** Minutos do dia: 0..1440, múltiplos de 15 (1440 só como fim). */
export type Minutes = number;
/** Segundos desde 1970 UTC. */
export type Timestamp = number;

export type Priority = 'alta' | 'media' | 'baixa';
export type NoticeText = 'generic' | 'withTypeName';
export type ReminderInterval = 15 | 30 | 45 | 60;
/** Código de motivo da sessão (RN-24); a frase em pt-BR sai de tabela na UI. */
export type SessionReason = 'janela_atendida' | 'fora_da_janela' | 'unico_espaco_dia' | 'sem_janela' | 'ajuste_manual';

export interface TimeWindow {
  readonly start: Minutes;
  readonly end: Minutes;
}

export interface Stamps {
  readonly createdAt: Timestamp;
  readonly updatedAt: Timestamp;
}

export interface RoutineType extends Stamps {
  readonly id: Id;
  readonly name: string;
  readonly colorId: ColorId;
  readonly iconId: IconId;
  /** O tipo protegido "Outros" (RN-42): exatamente um. */
  readonly isDefault: boolean;
  readonly windows: readonly TimeWindow[];
}

export interface FixedItem extends Stamps {
  readonly id: Id;
  readonly title: string;
  readonly typeId: Id;
  readonly days: readonly DayOfWeek[];
  readonly start: Minutes;
  readonly end: Minutes;
  /** Par que cruza a meia-noite (RN-66): o menor `id` dos dois, ou nulo. */
  readonly pairId: Id | null;
}

export interface Activity extends Stamps {
  readonly id: Id;
  readonly title: string;
  readonly typeId: Id;
  /** 1..7 */
  readonly sessions: number;
  /** 15..480, múltiplo de 15 */
  readonly sessionMinutes: number;
  readonly priority: Priority;
  readonly window: TimeWindow | null;
  readonly windowStrict: boolean;
  /** Removida com sessão em semana passada (RN-65): só dá nome ao histórico. Ausente = ativa. */
  readonly archived?: true;
}

export interface Session {
  readonly id: Id;
  readonly activityId: Id;
  readonly day: DayOfWeek;
  readonly start: Minutes;
  readonly minutes: number;
  readonly locked: boolean;
  readonly manual: boolean;
  readonly needsReadjust: boolean;
  readonly reason: SessionReason;
}

/** Cópia do fixo congelada na semana (RN-65): `id` é o do fixo de origem; sem carimbos. */
export interface FixedCopy {
  readonly id: Id;
  readonly title: string;
  readonly typeId: Id;
  readonly days: readonly DayOfWeek[];
  readonly start: Minutes;
  readonly end: Minutes;
  readonly pairId: Id | null;
}

export interface Suppression {
  readonly fixedId: Id;
  readonly day: DayOfWeek;
}

/**
 * Semana materializada (RN-65). A chave é a data do primeiro dia da semana (`weekStart`, como no DATA_MODEL);
 * `weekStartDay` guarda o início de semana (0 segunda..6 domingo) com que ela foi gravada (RN-08, RF-21).
 */
export interface Week extends Stamps {
  readonly weekStart: DateStr;
  readonly weekStartDay: DayOfWeek;
  readonly seed: number;
  readonly accepted: Timestamp | null;
  readonly adjustments: number;
  readonly adjustmentsAtAcceptance: number | null;
  readonly fixedCopy: readonly FixedCopy[];
  readonly suppressed: readonly Suppression[];
  readonly sessions: readonly Session[];
}

export interface ChecklistItem extends Stamps {
  readonly id: Id;
  readonly typeId: Id;
  readonly text: string;
  /** 1..30, único por tipo (RN-84) */
  readonly position: number;
  readonly done: boolean;
}

export interface Task extends Stamps {
  readonly id: Id;
  readonly title: string;
  readonly date: DateStr;
  readonly typeId: Id | null;
  /** `start` e `minutes` ambos presentes ou ambos nulos (RN-51). */
  readonly start: Minutes | null;
  readonly minutes: number | null;
  /** Ordem das tarefas sem horário (RN-52); nulo nas com horário. */
  readonly position: number | null;
  readonly done: boolean;
  readonly doneAt: Timestamp | null;
}

export interface ReminderSetting {
  readonly typeId: Id;
  readonly enabled: boolean;
  readonly intervalMin: ReminderInterval;
}

export interface Settings {
  readonly activeStart: Minutes;
  readonly activeEnd: Minutes;
  /** 0, 15 ou 30 */
  readonly minGap: 0 | 15 | 30;
  /** Início da semana para semanas ainda não gravadas (RF-21); padrão segunda. */
  readonly weekStartDay: DayOfWeek;
  readonly exportReminderDays: number;
  readonly noticeText: NoticeText;
  readonly reminders: readonly ReminderSetting[];
}

export interface Usage {
  readonly phrasesTotal: number;
  readonly phrasesUnderstood: number;
}

export interface Counters {
  readonly type: Id;
  readonly fixed: Id;
  readonly activity: Id;
  readonly session: Id;
  readonly task: Id;
  readonly subroutineItem: Id;
}

/** Estado completo que se exporta, importa e substitui (T-053). `kv/device` é do aparelho e fica de fora. */
export interface AppState {
  readonly types: readonly RoutineType[];
  readonly fixed: readonly FixedItem[];
  readonly activities: readonly Activity[];
  readonly weeks: readonly Week[];
  readonly tasks: readonly Task[];
  readonly subroutineItems: readonly ChecklistItem[];
  readonly settings: Settings;
  readonly usage: Usage;
  readonly counters: Counters;
}

/** Resposta do navegador ao pedido de armazenamento persistente (SEC-32, RN-76). */
export type PersistResult = 'granted' | 'denied';

/** Aviso de limpeza de concluídas já mostrado (RN-53): quando e até qual `doneAt` o lote vai. */
export interface TaskCleanupNotice {
  readonly at: Timestamp;
  readonly doneUpTo: Timestamp;
}

/** `kv/device`: estado deste aparelho, fora da exportação (DATA_MODEL). */
export interface DeviceState {
  readonly persist?: PersistResult;
  /** Última exportação da pessoa (D-45); importar um arquivo também a marca como agora. */
  readonly lastExportAt?: Timestamp;
  /** "Depois" no lembrete de exportar (T-062): quando a pessoa adiou. */
  readonly exportSnoozedAt?: Timestamp;
  readonly cleanup?: TaskCleanupNotice;
  /** Último aviso de subrotina por tipo (T-078, RN-80); zerado ao importar. */
  readonly reminderState?: readonly ReminderMark[];
}
