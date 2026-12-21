// Períodos do dia em pt-BR (RN-34, tabela de marcadores; RN-12 para janelas, que é de T-022).
import type { PeriodId } from '../../types';

export interface PeriodMarker {
  readonly phrase: string;
  readonly id: PeriodId;
  /** Faixa de horas (1..12) em que o marcador é aceito (RN-34). */
  readonly from: number;
  readonly to: number;
  /** Horas somadas ao número escrito (tarde e noite = +12). */
  readonly add: number;
}

/** Fonte: tabela de RN-34. Frases já normalizadas (sem acento). */
export const PERIOD_MARKERS: readonly PeriodMarker[] = [
  { phrase: 'da manha', id: 'manha', from: 1, to: 11, add: 0 },
  { phrase: 'da tarde', id: 'tarde', from: 1, to: 6, add: 12 },
  { phrase: 'da noite', id: 'noite', from: 6, to: 11, add: 12 },
  { phrase: 'da madrugada', id: 'madrugada', from: 1, to: 5, add: 0 },
];

export const MIDDAY_PHRASE = 'meio dia';
export const MIDNIGHT_PHRASE = 'meia noite';
