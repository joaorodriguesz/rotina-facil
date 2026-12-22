// Avaliação do ajuste manual de uma sessão (T-040; RF-10, RN-05b, RN-06, RN-07). O que BLOQUEIA (grade, 24 h, sessão sobre
// fixo, RN-05a) é `checkSessionPlacement`; aqui ficam só o que pede confirmação e o que é aviso. Puro, não lança.
import { intervalsOverlap, type Interval } from './intervals';

/** Pede confirmação: sobre outra sessão (RN-05b) ou fora do dia ativo (RN-06). */
export type PlacementConfirmation = 'overlap_session' | 'outside_day';
/** Aviso, nunca bloqueia: intervalo mínimo até o bloco vizinho não respeitado (RN-07). */
export type PlacementWarning = 'min_gap';

export interface PlacementAssessment {
  readonly confirm: readonly PlacementConfirmation[];
  readonly warnings: readonly PlacementWarning[];
}

export interface PlacementSurroundings {
  readonly activeStart: number;
  readonly activeEnd: number;
  readonly minGap: number;
  /** Fixos do mesmo dia (sem as supressões). */
  readonly fixed: readonly Interval[];
  /** As OUTRAS sessões do mesmo dia (sem a que está sendo ajustada). */
  readonly sessions: readonly Interval[];
}

export function assessPlacement(target: Interval, around: PlacementSurroundings): PlacementAssessment {
  const confirm: PlacementConfirmation[] = [];
  if (around.sessions.some((s) => intervalsOverlap(target, s))) confirm.push('overlap_session');
  if (target.start < around.activeStart || target.end > around.activeEnd) confirm.push('outside_day');
  // Vizinho que não se cruza e está a menos de `minGap` (encostar conta quando há intervalo mínimo).
  const close = [...around.fixed, ...around.sessions].some(
    (b) => !intervalsOverlap(target, b) && Math.max(b.start - target.end, target.start - b.end) < around.minGap,
  );
  return { confirm, warnings: close ? ['min_gap'] : [] };
}
