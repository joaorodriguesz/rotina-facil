// Tipos da proposta de horários (T-025; RF-08, RN-21). Só formas; o algoritmo está em `propose.ts`.
// Tudo em minutos do dia (grade de 15) e dia da semana 0 segunda..6 domingo, como no DATA_MODEL.
import type { DayOfWeek } from '../time/calendar';
import type { Priority, TimeWindow } from '../model/types';

/** Semana a propor: dias ativos, limites do dia (RN-06) e intervalo mínimo (RN-07). */
export interface ProposalWeek {
  /** Início da semana (RN-08); os dias-alvo de RN-21 e "dia mais cedo" contam a partir dele. Padrão 0 (segunda). */
  readonly weekStartDay?: DayOfWeek;
  /** Dias em que sessões podem cair (sem repetição). */
  readonly activeDays: readonly DayOfWeek[];
  /** Limites do dia ativo (RN-06): padrão do produto 06:00..22:00. */
  readonly activeStart: number;
  readonly activeEnd: number;
  /** Intervalo mínimo entre sessão e bloco vizinho, fixo ou sessão (RN-07). */
  readonly minGap: 0 | 15 | 30;
  /** "Agora" já resolvido por quem chama (o domínio não lê relógio): nada antes disso recebe sessão nova (RN-06). */
  readonly notBefore?: { readonly day: DayOfWeek; readonly minute: number };
}

/** Fixo já dividido em blocos que não cruzam a meia-noite (RN-01, RN-66). */
export interface ProposalFixed {
  readonly id: number;
  readonly days: readonly DayOfWeek[];
  readonly start: number;
  readonly end: number;
}

/** Atividade a encaixar. `windows` vazio = sem janela (nada a preferir). `strict` = restrição "só" (RN-13). */
export interface ProposalActivity {
  readonly id: number;
  readonly sessions: number;
  readonly minutes: number;
  readonly priority: Priority;
  readonly windows: readonly TimeWindow[];
  readonly strict: boolean;
}

export interface ProposalInput {
  readonly week: ProposalWeek;
  readonly fixed: readonly ProposalFixed[];
  readonly activities: readonly ProposalActivity[];
}

export interface ProposedSession {
  readonly activityId: number;
  /** 1..k: qual sessão da atividade. */
  readonly index: number;
  readonly day: DayOfWeek;
  readonly start: number;
  readonly end: number;
  /** Fora da janela preferida (RN-13): a UI mostra "fora da preferência". */
  readonly outsideWindow: boolean;
}

/**
 * `no_gap`: nenhuma lacuna livre (dia ativo, fixos, outras sessões, intervalo, um dia por atividade);
 * `strict_window`: havia lacuna, mas nenhuma dentro da janela restritiva (RN-13);
 * `limit`: pedido fora dos limites (duração fora de 15..480 min, RN-10; sessão acima de 7, RN-11; mais de 100 sessões na semana, RN-73).
 */
export type UnplacedReason = 'no_gap' | 'strict_window' | 'limit';

export interface UnplacedSession {
  readonly activityId: number;
  readonly index: number;
  readonly reason: UnplacedReason;
}

export interface Proposal {
  readonly sessions: readonly ProposedSession[];
  readonly unplaced: readonly UnplacedSession[];
}

export type ProposalError = 'INVALID_INPUT';
