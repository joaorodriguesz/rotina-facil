// Proposta de horários: núcleo guloso determinístico (T-025; RF-08, RN-03..07, RN-09..13, RN-15, RN-20, RN-21, RN-27, D-44).
// Função pura: sem `Date`, sem aleatório, sem rede. Mesmas entradas e mesma semente = mesma proposta; a ordem
// dos itens de entrada não muda a saída (ordenações com desempate total por ID).
import type { Result } from '../result';
import type { DayOfWeek } from '../time/calendar';
import { GRID_MINUTES, MINUTES_PER_DAY, isOnGrid } from '../time/grid';
import { blockedMinutes, freeGaps, isValidInterval, type Interval } from '../rules/intervals';
import { LIMITS } from '../limits';
import type {
  Proposal,
  ProposalActivity,
  ProposalError,
  ProposalInput,
  ProposedSession,
  UnplacedSession,
} from './types';

const DAYS = 7;
const MIN_SESSION = 15;
const MAX_SESSION = 480;
const MAX_PER_ACTIVITY = 7;

/** Posição (0..6) de cada sessão `i` de `k` na semana (RN-21, "dias-alvo"; hipótese D-29). */
const TARGETS: Readonly<Record<number, readonly number[]>> = {
  1: [0],
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 3, 4],
  6: [0, 1, 2, 3, 4, 5],
  7: [0, 1, 2, 3, 4, 5, 6],
};

const PRIORITY_RANK = { alta: 0, media: 1, baixa: 2 } as const;

const invalid = (): Result<Proposal, ProposalError> => ({ ok: false, error: 'INVALID_INPUT' });

function isDay(v: unknown): v is DayOfWeek {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 6;
}

function windowMinutes(a: ProposalActivity): number {
  if (a.windows.length === 0) return MINUTES_PER_DAY;
  return a.windows.reduce((sum, w) => sum + (w.end - w.start), 0);
}

/** Ordem de alocação (RN-20): prioridade; "só" antes de preferência; menor total de janela; maior duração; ID. */
function compareActivities(a: ProposalActivity, b: ProposalActivity): number {
  return (
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    Number(b.strict) - Number(a.strict) ||
    windowMinutes(a) - windowMinutes(b) ||
    b.minutes - a.minutes ||
    a.id - b.id
  );
}

function validate(input: ProposalInput, seed: number): boolean {
  const w = input.week;
  if (!Number.isInteger(seed) || seed < 0) return false;
  if (!isValidInterval({ start: w.activeStart, end: w.activeEnd })) return false;
  if (w.minGap !== 0 && w.minGap !== 15 && w.minGap !== 30) return false;
  if (w.weekStartDay !== undefined && !isDay(w.weekStartDay)) return false;
  if (!w.activeDays.every(isDay) || new Set(w.activeDays).size !== w.activeDays.length) return false;
  if (w.notBefore !== undefined && (!isDay(w.notBefore.day) || !Number.isInteger(w.notBefore.minute) || w.notBefore.minute < 0 || w.notBefore.minute > MINUTES_PER_DAY)) return false;
  if (!input.fixed.every((f) => f.days.every(isDay) && isValidInterval(f))) return false;
  const ids = new Set<number>();
  for (const a of input.activities) {
    if (!Number.isInteger(a.id) || ids.has(a.id)) return false;
    ids.add(a.id);
    if (!Number.isInteger(a.sessions)) return false;
    if (a.priority !== 'alta' && a.priority !== 'media' && a.priority !== 'baixa') return false;
    if (!a.windows.every((x) => isValidInterval(x))) return false;
    if (a.strict && a.windows.length === 0) return false;
  }
  return true;
}

interface Candidate {
  readonly pos: number;
  readonly start: number;
  readonly outside: 0 | 1;
  readonly dist: number;
  readonly habit: 0 | 1;
  readonly load: number;
}

function compareCandidates(a: Candidate, b: Candidate): number {
  return a.outside - b.outside || a.dist - b.dist || a.pos - b.pos || a.habit - b.habit || a.load - b.load || a.start - b.start;
}

function sameGroup(a: Candidate, b: Candidate): boolean {
  return a.outside === b.outside && a.dist === b.dist && a.pos === b.pos && a.habit === b.habit && a.load === b.load;
}

/**
 * Propõe sessões para as atividades (RN-21, guloso, sem retrocesso). Semente 0 = RN-21; semente s > 0 troca
 * só o desempate (e): entre os candidatos empatados em (a)..(d) escolhe o de índice `s mod m` em ordem de início (RN-27).
 * Entrada inválida (limites, grade, IDs repetidos, semente negativa) = `INVALID_INPUT`, nunca exceção.
 */
export function propose(input: ProposalInput, seed: number): Result<Proposal, ProposalError> {
  if (!validate(input, seed)) return invalid();
  const { week } = input;
  const start0 = week.weekStartDay ?? 0;
  const posOf = (d: DayOfWeek): number => (d - start0 + DAYS) % DAYS;
  const dayOf = (p: number): DayOfWeek => ((p + start0) % DAYS) as DayOfWeek;
  const activePos = [...new Set(week.activeDays.map(posOf))].sort((a, b) => a - b);

  // Bloqueios por dia (posição): fixos (união para a carga) e sessões já alocadas.
  const fixedByPos: Interval[][] = Array.from({ length: DAYS }, () => []);
  for (const f of input.fixed) {
    for (const d of new Set(f.days)) fixedByPos[posOf(d)]!.push({ start: f.start, end: f.end });
  }
  const fixedLoad = fixedByPos.map((list) => {
    const r = blockedMinutes(list);
    return r.ok ? r.value : 0;
  });
  const sessionsByPos: Interval[][] = Array.from({ length: DAYS }, () => []);
  const sessionLoad: number[] = new Array<number>(DAYS).fill(0);

  const expand = (i: Interval): Interval => ({
    start: Math.max(0, i.start - week.minGap),
    end: Math.min(MINUTES_PER_DAY, i.end + week.minGap),
  });

  const placed: ProposedSession[] = [];
  const unplaced: UnplacedSession[] = [];
  const ordered = [...input.activities].sort(compareActivities);

  for (const act of ordered) {
    const durationOk = act.minutes >= MIN_SESSION && act.minutes <= MAX_SESSION && isOnGrid(act.minutes);
    const count = act.sessions >= 1 ? act.sessions : 1;
    if (!durationOk || act.sessions < 1) {
      for (let i = 1; i <= count; i += 1) unplaced.push({ activityId: act.id, index: i, reason: 'limit' });
      continue;
    }
    const usedPos = new Set<number>();
    let firstStart: number | null = null;
    for (let i = 1; i <= act.sessions; i += 1) {
      if (i > MAX_PER_ACTIVITY || placed.length >= LIMITS.sessionsPerWeekMax) {
        unplaced.push({ activityId: act.id, index: i, reason: 'limit' });
        continue;
      }
      const target = TARGETS[Math.min(act.sessions, MAX_PER_ACTIVITY)]![i - 1]!;
      const cands: Candidate[] = [];
      let hadOutside = false;
      for (const pos of activePos) {
        if (usedPos.has(pos)) continue;
        let lo = week.activeStart;
        if (week.notBefore !== undefined) {
          const nb = posOf(week.notBefore.day);
          if (pos < nb) continue;
          if (pos === nb) lo = Math.max(lo, Math.ceil(week.notBefore.minute / GRID_MINUTES) * GRID_MINUTES);
        }
        if (lo >= week.activeEnd) continue;
        const blocked = [...fixedByPos[pos]!, ...sessionsByPos[pos]!].map(expand);
        const gaps = freeGaps(blocked, { start: lo, end: week.activeEnd });
        if (!gaps.ok) return invalid();
        for (const gap of gaps.value) {
          for (let s = gap.start; s + act.minutes <= gap.end; s += GRID_MINUTES) {
            const inside = act.windows.length === 0 || act.windows.some((w) => s >= w.start && s + act.minutes <= w.end);
            if (!inside) {
              hadOutside = true;
              if (act.strict) continue;
            }
            cands.push({
              pos,
              start: s,
              outside: inside ? 0 : 1,
              dist: Math.abs(pos - target),
              habit: firstStart === null || s === firstStart ? 0 : 1,
              load: fixedLoad[pos]! + sessionLoad[pos]!,
            });
          }
        }
      }
      if (cands.length === 0) {
        unplaced.push({ activityId: act.id, index: i, reason: act.strict && hadOutside ? 'strict_window' : 'no_gap' });
        continue;
      }
      cands.sort(compareCandidates);
      const best = cands[0]!;
      let m = 0;
      while (m < cands.length && sameGroup(cands[m]!, best)) m += 1;
      const chosen = cands[seed % m]!;
      usedPos.add(chosen.pos);
      if (firstStart === null) firstStart = chosen.start;
      sessionsByPos[chosen.pos]!.push({ start: chosen.start, end: chosen.start + act.minutes });
      sessionLoad[chosen.pos]! += act.minutes;
      placed.push({
        activityId: act.id,
        index: i,
        day: dayOf(chosen.pos),
        start: chosen.start,
        end: chosen.start + act.minutes,
        outsideWindow: chosen.outside === 1,
      });
    }
  }

  placed.sort((a, b) => posOf(a.day) - posOf(b.day) || a.start - b.start || a.activityId - b.activityId || a.index - b.index);
  unplaced.sort((a, b) => a.activityId - b.activityId || a.index - b.index);
  return { ok: true, value: { sessions: placed, unplaced } };
}
