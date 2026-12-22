// Casos de uso da semana proposta (T-027; RF-10, RF-11, RN-25, RN-27, RN-28, D-25, RF-17). Sem tela. Regras puras sobre
// `WeekPlan` e o contexto da porta `WeekDeps`; quem grava no banco é `saved-week-use-cases.ts` (T-029), que as reaproveita.
// Contagem de ajustes (D-25, RN-28): mover, duração, remover e adicionar = 1; travar/destravar e propor de novo = 0.
// Cada caso de uso tem `inverse` EXATO: restaurar o `before` inteiro (sessões, semente, contagem e não colocadas); o inverso
// carrega `adjustDelta` oposto (`0 - delta`, nunca `-0`), então desfazer também devolve a contagem (RN-28, "desconta").
// Regras de travada (RN-25): mover, mudar a duração ou "fixar aqui" TRAVA a sessão (e ela continua travada depois). A trava
// protege só do recálculo ("Montar semana" e "Propor de novo"), não do gesto da pessoa: a travada pode ser movida,
// redimensionada e removida (sem `SESSION_LOCKED`). Propor de novo trata as travadas como bloqueio e recalcula só as outras. Mudança manual nunca recalcula as demais sozinha.
// Validação mínima aqui (grade, dia, limites do dia de 24 h, sessão sobre fixo proibida, RN-05a); confirmações de sobreposição entre
// sessões, fora dos limites do dia e aviso de intervalo (RN-05b, RN-06, RN-07) são da interface e de T-040.
import type { UseCase } from '../use-case';
import {
  GRID_MINUTES,
  LIMITS,
  checkSessionPlacement,
  explainProposal,
  isOnGrid,
  propose,
  type Proposal,
  reproposeWeek,
  type DataError,
  type DayOfWeek,
  type ExplainOptions,
  type Explanation,
  type Id,
  type LockedSession,
  type ProposalActivity,
  type ProposalInput,
  type ProposedSession,
  type Session,
  type SessionReason,
  type UnplacedSession,
} from '../../domain';

const MAX_ADJUSTMENTS = 10000; // DATA_MODEL: `weeks.adjustments` 0..10.000
const MAX_ID = 2147483647;
const MAX_PER_ACTIVITY = 7;

/** Estado em memória da semana em ajuste. `unplaced` é o "Não coube" da última proposta (nada é descartado em silêncio). */
export interface WeekPlan {
  readonly seed: number;
  /** Contagem de ajustes (RN-28), antes de aceitar. */
  readonly adjustments: number;
  readonly sessions: readonly Session[];
  readonly unplaced: readonly UnplacedSession[];
  /** Próximo ID de sessão (contador global fica em `kv/meta` quando houver persistência, T-029/T-030). */
  readonly nextSessionId: Id;
}

/** Porta do contexto da semana: quem chama entrega a entrada da proposta (semana, fixos, atividades; `locked` é ignorado). */
export interface WeekDeps {
  context(): ProposalInput;
}

export type WeekErrorCode =
  | 'SESSION_NOT_FOUND'
  | 'ACTIVITY_NOT_FOUND'
  | 'INVALID_PLACEMENT'
  | 'SESSION_OVER_FIXED'
  | 'NO_CHANGE'
  | 'LIMIT_REACHED'
  | 'INVALID_INPUT'
  /** Semana passada: congelada, não se edita (RN-65). */
  | 'WEEK_FROZEN'
  /** A semana ainda não gravada foi carregada com outro início de semana (RF-21, D-66): recarregar. */
  | 'STALE_WEEK'
  /** "Propor de novo" numa semana que ainda não tem proposta nem gravação. */
  | 'NO_PROPOSAL'
  /** Erro da camada de dados; o detalhe (só códigos) está em `error`. */
  | 'DATA_ERROR'
  /** Propor de novo não achou disposição diferente em 10 sementes: "esta é a única disposição possível" (RN-27). Nada muda. */
  | 'ONLY_ARRANGEMENT';

/** Falha do caso de uso: só o código (sem dado pessoal). A store não muda o estado. */
export class WeekUseCaseError extends Error {
  readonly code: WeekErrorCode;
  readonly error: DataError | undefined;
  constructor(code: WeekErrorCode, error?: DataError) {
    super(code);
    this.name = 'WeekUseCaseError';
    this.code = code;
    this.error = error;
  }
}

const fail = (code: WeekErrorCode): never => {
  throw new WeekUseCaseError(code);
};

/** Cria um estado vazio de semana (semente 0, sem ajustes, IDs a partir de `nextSessionId`). */
export function emptyWeekPlan(nextSessionId: Id = 1): WeekPlan {
  return { seed: 0, adjustments: 0, sessions: [], unplaced: [], nextSessionId };
}

/** Inverso exato: devolve `before` inteiro. `delta` é o do passo desfeito; o inverso carrega o oposto. */
export function restoreWeek(before: WeekPlan, delta: number): UseCase<WeekPlan> {
  return {
    name: 'week.restore',
    adjustDelta: 0 - delta,
    run: () => before,
    inverse: (current) => restoreWeek(current, 0 - delta),
  };
}

const byId = (a: Session, b: Session): number => a.id - b.id;

function findSession(state: WeekPlan, id: Id): Session {
  return state.sessions.find((s) => s.id === id) ?? fail('SESSION_NOT_FOUND');
}

function replaceSession(state: WeekPlan, next: Session, delta: number): WeekPlan {
  return {
    ...state,
    adjustments: state.adjustments + delta,
    sessions: state.sessions.map((s) => (s.id === next.id ? next : s)),
  };
}

function checkCounter(state: WeekPlan, delta: number): void {
  if (state.adjustments + delta > MAX_ADJUSTMENTS) fail('LIMIT_REACHED');
}

/** Valida a posição de uma sessão manual: grade, dia, 24 h e sessão sobre fixo (RN-05a). Lança `WeekUseCaseError`. */
function validatePlacement(deps: WeekDeps, day: number, start: number, minutes: number): void {
  const ok =
    Number.isInteger(day) &&
    day >= 0 &&
    day <= 6 &&
    Number.isInteger(start) &&
    Number.isInteger(minutes) &&
    isOnGrid(start) &&
    isOnGrid(minutes) &&
    start >= 0 &&
    minutes >= GRID_MINUTES &&
    minutes <= 480 &&
    start + minutes <= 1440;
  if (!ok) fail('INVALID_PLACEMENT');
  const fixed = deps
    .context()
    .fixed.filter((f) => f.days.includes(day as DayOfWeek))
    .map((f) => ({ start: f.start, end: f.end }));
  const r = checkSessionPlacement({ start, end: start + minutes }, fixed);
  if (!r.ok) fail(r.error === 'SESSION_OVER_FIXED' ? 'SESSION_OVER_FIXED' : 'INVALID_PLACEMENT');
}

/** Travar ou destravar ("fixar aqui", RN-25). Conta 0 (RN-28). Repetir o mesmo valor não muda nada. */
export function setSessionLocked(sessionId: Id, locked: boolean): UseCase<WeekPlan> {
  return {
    name: locked ? 'week.lock' : 'week.unlock',
    adjustDelta: 0,
    run(state) {
      if (typeof locked !== 'boolean') fail('INVALID_INPUT'); // chamada fora do tipo não grava lixo no estado
      return replaceSession(state, { ...findSession(state, sessionId), locked }, 0);
    },
    inverse: (before) => restoreWeek(before, 0),
  };
}

/** Mover para outro dia ou horário (1 gesto confirmado = 1 ajuste); a sessão fica travada e manual (RN-25). */
export function moveSessionUseCase(deps: WeekDeps, sessionId: Id, day: DayOfWeek, start: number): UseCase<WeekPlan> {
  return {
    name: 'week.move',
    adjustDelta: 1,
    run(state) {
      const s = findSession(state, sessionId);
      if (s.day === day && s.start === start) fail('NO_CHANGE');
      validatePlacement(deps, day, start, s.minutes);
      checkCounter(state, 1);
      return replaceSession(state, { ...s, day, start, locked: true, manual: true, needsReadjust: false, reason: 'ajuste_manual' }, 1);
    },
    inverse: (before) => restoreWeek(before, 1),
  };
}

/** Trocar a duração (1 ajuste), em passos de 15 min até 8 h; a sessão fica travada e manual (RN-25). */
export function changeDurationUseCase(deps: WeekDeps, sessionId: Id, minutes: number): UseCase<WeekPlan> {
  return {
    name: 'week.duration',
    adjustDelta: 1,
    run(state) {
      const s = findSession(state, sessionId);
      if (s.minutes === minutes) fail('NO_CHANGE');
      validatePlacement(deps, s.day, s.start, minutes);
      checkCounter(state, 1);
      return replaceSession(state, { ...s, minutes, locked: true, manual: true, needsReadjust: false, reason: 'ajuste_manual' }, 1);
    },
    inverse: (before) => restoreWeek(before, 1),
  };
}

/** Remover uma sessão (1 ajuste). Não recalcula as outras (RN-25) e não a recoloca em "Não coube". */
export function removeSessionUseCase(sessionId: Id): UseCase<WeekPlan> {
  return {
    name: 'week.remove',
    adjustDelta: 1,
    run(state) {
      const s = findSession(state, sessionId);
      checkCounter(state, 1);
      return { ...state, adjustments: state.adjustments + 1, sessions: state.sessions.filter((x) => x.id !== s.id) };
    },
    inverse: (before) => restoreWeek(before, 1),
  };
}

/** Adicionar uma sessão manualmente (1 ajuste); nasce travada e manual (RN-25). Mais de uma por dia só assim (RN-11). */
export function addSessionUseCase(deps: WeekDeps, activityId: Id, day: DayOfWeek, start: number, minutes: number): UseCase<WeekPlan> {
  return {
    name: 'week.add',
    adjustDelta: 1,
    run(state) {
      if (!deps.context().activities.some((a) => a.id === activityId)) fail('ACTIVITY_NOT_FOUND');
      validatePlacement(deps, day, start, minutes);
      if (state.sessions.length >= LIMITS.sessionsPerWeekMax || state.nextSessionId > MAX_ID) fail('LIMIT_REACHED');
      checkCounter(state, 1);
      const added: Session = {
        id: state.nextSessionId,
        activityId,
        day,
        start,
        minutes,
        locked: true,
        manual: true,
        needsReadjust: false,
        reason: 'ajuste_manual',
      };
      return {
        ...state,
        adjustments: state.adjustments + 1,
        nextSessionId: state.nextSessionId + 1,
        sessions: [...state.sessions, added].sort(byId),
      };
    },
    inverse: (before) => restoreWeek(before, 1),
  };
}

const toProposed = (s: Session): ProposedSession => ({
  activityId: s.activityId,
  index: 0,
  day: s.day,
  start: s.start,
  end: s.start + s.minutes,
  outsideWindow: false,
});

const lockedKey = (activityId: number, day: number, start: number, end: number): string => `${activityId}:${day}:${start}:${end}`;

function reasonOf(activity: ProposalActivity, outsideWindow: boolean): SessionReason {
  if (outsideWindow) return 'fora_da_janela';
  return activity.windows.length === 0 ? 'sem_janela' : 'janela_atendida';
}

/** Sessão que já começou (RN-06: o passado de hoje não é recalculado nem apagado). Sem `notBefore`, nenhuma. */
function started(week: ProposalInput['week'], s: Session): boolean {
  const nb = week.notBefore;
  if (nb === undefined) return false;
  const start0 = week.weekStartDay ?? 0;
  const pos = (d: number): number => (d - start0 + 7) % 7;
  return pos(s.day) < pos(nb.day) || (s.day === nb.day && s.start < nb.minute);
}

/** O que a proposta deve respeitar: travadas, sessões já começadas e sobras além do pedido ficam; o resto é recalculado. */
function pinSessions(state: WeekPlan, ctx: ProposalInput) {
  const activities = new Map<number, ProposalActivity>(ctx.activities.map((a) => [a.id, a]));
  const pinned = new Set<Id>();
  const requested = new Map<number, number>(); // pedido da atividade + sobras fixadas, para a proposta não reduzir as demais
  for (const [activityId, activity] of activities) {
    const own = state.sessions.filter((s) => s.activityId === activityId).sort(byId);
    const stays = (s: Session): boolean => s.locked || started(ctx.week, s);
    const stayCount = own.filter(stays).length;
    const free = Math.max(0, Math.min(activity.sessions, MAX_PER_ACTIVITY) - stayCount);
    let movable = 0;
    let surplus = 0;
    for (const s of own) {
      if (stays(s)) pinned.add(s.id);
      else if (movable < free) movable += 1;
      else {
        pinned.add(s.id);
        surplus += 1;
      }
    }
    if (surplus > 0) {
      if (activity.sessions + surplus > MAX_PER_ACTIVITY) fail('LIMIT_REACHED');
      requested.set(activityId, activity.sessions + surplus);
    }
  }
  if (state.sessions.some((s) => !activities.has(s.activityId))) fail('INVALID_INPUT');
  const keep = state.sessions.filter((s) => pinned.has(s.id));
  const locked: LockedSession[] = keep.map((s) => ({ activityId: s.activityId, day: s.day, start: s.start, end: s.start + s.minutes }));
  const input: ProposalInput = {
    ...ctx,
    activities: ctx.activities.map((a) => (requested.has(a.id) ? { ...a, sessions: requested.get(a.id)! } : a)),
    locked,
  };
  return { activities, pinned, keep, locked, input };
}

/** Explica o que "Montar semana" faria agora com este estado (mesmas fixadas e mesma semente). Não grava nada. */
export function explainPlan(context: ProposalInput, plan: WeekPlan, options?: ExplainOptions): Explanation {
  const r = explainProposal(pinSessions(plan, context).input, plan.seed, options);
  return r.ok ? r.value : fail('INVALID_INPUT');
}

/** Junta as sessões mantidas com as da proposta, reaproveitando os IDs das antigas por atividade, na ordem. */
function applyProposal(state: WeekPlan, pin: ReturnType<typeof pinSessions>, proposal: Proposal, seed: number): WeekPlan {
  const { activities, pinned, keep, locked } = pin;
  // Tira da proposta as travadas/fixadas (uma ocorrência de cada) e dá IDs às demais.
  const pending = new Map<string, number>();
  for (const l of locked) pending.set(lockedKey(l.activityId, l.day, l.start, l.end), (pending.get(lockedKey(l.activityId, l.day, l.start, l.end)) ?? 0) + 1);
  const fresh: ProposedSession[] = [];
  for (const p of proposal.sessions) {
    const k = lockedKey(p.activityId, p.day, p.start, p.end);
    const left = pending.get(k) ?? 0;
    if (left > 0) pending.set(k, left - 1);
    else fresh.push(p);
  }
  const oldIds = new Map<number, Id[]>();
  for (const s of [...state.sessions].sort(byId)) {
    if (pinned.has(s.id)) continue;
    oldIds.set(s.activityId, [...(oldIds.get(s.activityId) ?? []), s.id]);
  }
  let nextId = state.nextSessionId;
  const created: Session[] = [];
  for (const p of [...fresh].sort((a, b) => a.activityId - b.activityId || a.index - b.index)) {
    const reuse = oldIds.get(p.activityId)?.shift();
    if (reuse === undefined && nextId > MAX_ID) fail('LIMIT_REACHED');
    const id = reuse ?? nextId++;
    created.push({
      id,
      activityId: p.activityId,
      day: p.day,
      start: p.start,
      minutes: p.end - p.start,
      locked: false,
      manual: false,
      needsReadjust: false,
      reason: reasonOf(activities.get(p.activityId)!, p.outsideWindow),
    });
  }
  return { ...state, seed, unplaced: proposal.unplaced, nextSessionId: nextId, sessions: [...keep, ...created].sort(byId) };
}

/**
 * "Montar semana" (RF-08, RN-25, RN-27): propõe com a semente da semana (0 na primeira) e recalcula só o que não está
 * travado nem já começou. Conta 0 (RN-28). O que não couber vai para `unplaced`.
 */
export function buildWeekUseCase(deps: WeekDeps): UseCase<WeekPlan> {
  return {
    name: 'week.build',
    adjustDelta: 0,
    run(state) {
      const pin = pinSessions(state, deps.context());
      const r = propose(pin.input, state.seed);
      if (!r.ok) return fail('INVALID_INPUT');
      return applyProposal(state, pin, r.value, state.seed);
    },
    inverse: (before) => restoreWeek(before, 0),
  };
}

/**
 * Propor de novo (RF-11, RN-27): nova semente, recalcula só as não travadas (as travadas são bloqueio, RN-25). Conta 0.
 * Sem disposição diferente em 10 sementes: `ONLY_ARRANGEMENT` e nada muda. O inverso restaura sessões, semente e não colocadas.
 * Sessão não travada além do pedido da atividade (sobra de ajuste manual destravado) fica onde está, como as travadas:
 * nada é descartado em silêncio. Sessão de atividade que não existe mais no contexto é `INVALID_INPUT`.
 */
export function reproposeUseCase(deps: WeekDeps): UseCase<WeekPlan> {
  return {
    name: 'week.repropose',
    adjustDelta: 0,
    run(state) {
      const pin = pinSessions(state, deps.context());
      const r = reproposeWeek(pin.input, state.sessions.map(toProposed), state.seed);
      if (!r.ok) return fail('INVALID_INPUT');
      if (r.value.kind === 'onlyArrangement') return fail('ONLY_ARRANGEMENT');
      return applyProposal(state, pin, r.value.proposal, r.value.seed);
    },
    inverse: (before) => restoreWeek(before, 0),
  };
}
