// Casos de uso da semana proposta (T-027; RF-10, RF-11, RN-25, RN-27, RN-28, D-25, RF-17). Sem tela. Regras puras sobre
// `WeekPlan` e o contexto da porta `WeekDeps`; quem grava no banco é `saved-week-use-cases.ts` (T-029), que as reaproveita.
// Contagem de ajustes (D-25, RN-28): mover, duração, remover e adicionar = 1; travar/destravar e propor de novo = 0.
// Cada caso de uso tem `inverse` EXATO: restaurar o `before` inteiro (sessões, semente, contagem e não colocadas); o inverso
// carrega `adjustDelta` oposto (`0 - delta`, nunca `-0`), então desfazer também devolve a contagem (RN-28, "desconta").
// Regras de travada (RN-25): mover, mudar a duração ou "fixar aqui" TRAVA a sessão (e ela continua travada depois). A trava
// protege só do recálculo ("Montar semana" e "Propor de novo"), não do gesto da pessoa: a travada pode ser movida,
// redimensionada e removida (sem `SESSION_LOCKED`). Propor de novo trata as travadas como bloqueio e recalcula só as outras. Mudança manual nunca recalcula as demais sozinha.
// Bloqueia: grade, dia, 24 h e sessão sobre fixo (RN-05a). Pede confirmação (T-040): sobre outra sessão (RN-05b) e fora do
// dia ativo (RN-06). O intervalo mínimo (RN-07) é só aviso: `assessSessionPlacement` o devolve e nada é bloqueado.
// Desfazer (T-040): o inverso só age se o estado ainda é o que o passo deixou; senão `UNDO_CONFLICT` e nada muda.
import type { UseCase } from '../use-case';
import {
  GRID_MINUTES,
  LIMITS,
  assessPlacement,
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
  type PlacementAssessment,
  type PlacementConfirmation,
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
  /** Falta confirmar sobreposição com sessão ou horário fora do dia (RN-05b, RN-06); o que confirmar está em `confirm`. */
  | 'NEEDS_CONFIRMATION'
  /** O estado mudou depois do passo: desfazer agora apagaria outra mudança (RF-17). Nada muda. */
  | 'UNDO_CONFLICT'
  /** Erro da camada de dados; o detalhe (só códigos) está em `error`. */
  | 'DATA_ERROR'
  /** Aba aberta só para leitura (RN-75): tentar de novo nela não adianta. */
  | 'READ_ONLY'
  /** Propor de novo não achou disposição diferente em 10 sementes: "esta é a única disposição possível" (RN-27). Nada muda. */
  | 'ONLY_ARRANGEMENT';

/** Falha do caso de uso: só o código (sem dado pessoal). A store não muda o estado. */
export class WeekUseCaseError extends Error {
  readonly code: WeekErrorCode;
  readonly error: DataError | undefined;
  /** Só em `NEEDS_CONFIRMATION`: tudo o que precisa ser confirmado. */
  readonly confirm: readonly PlacementConfirmation[];
  constructor(code: WeekErrorCode, error?: DataError, confirm: readonly PlacementConfirmation[] = []) {
    super(code);
    this.confirm = confirm;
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

/** O que o passo deixou: preenchido no `run`, conferido pelo inverso. `after` nulo = o passo não rodou com esta caixa. */
export interface StepResult {
  after: WeekPlan | null;
}

/** "Não coube" fica de fora: é só memória e não é o que o desfazer protege. */
const fingerprint = (p: WeekPlan): string => JSON.stringify([p.seed, p.adjustments, p.sessions]);

/**
 * Inverso exato: devolve `before` inteiro, só se o estado ainda é o que o passo deixou (senão `UNDO_CONFLICT`: desfazer fora
 * de ordem apagaria a mudança seguinte). `delta` é o do passo desfeito; o inverso carrega o oposto.
 */
export function restoreWeek(before: WeekPlan, delta: number, step: StepResult): UseCase<WeekPlan> {
  return reversible('week.restore', 0 - delta, (current) => {
    if (step.after === null) return fail('INVALID_INPUT');
    if (fingerprint(current) !== fingerprint(step.after)) return fail('UNDO_CONFLICT');
    return before;
  });
}

/** Caso de uso puro com inverso. A store chama `inverse` antes de `run`, então cada execução tem a sua caixa. */
function reversible(name: string, adjustDelta: number, apply: (state: WeekPlan) => WeekPlan): UseCase<WeekPlan> {
  let pending: StepResult | null = null;
  return {
    name,
    adjustDelta,
    run(state) {
      const box = pending;
      pending = null;
      const after = apply(state);
      if (box !== null) box.after = after;
      return after;
    },
    inverse(before) {
      const box: StepResult = { after: null };
      pending = box;
      return restoreWeek(before, adjustDelta, box);
    },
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
  return reversible(locked ? 'week.lock' : 'week.unlock', 0, (state) => {
    if (typeof locked !== 'boolean') fail('INVALID_INPUT'); // chamada fora do tipo não grava lixo no estado
    return replaceSession(state, { ...findSession(state, sessionId), locked }, 0);
  });
}

/** Onde a pessoa quer pôr a sessão. `sessionId` nulo = sessão nova. */
export interface PlacementTarget {
  readonly sessionId: Id | null;
  readonly day: DayOfWeek;
  readonly start: number;
  readonly minutes: number;
}

/**
 * Avalia o lugar sem mudar nada, para a tela avisar e pedir confirmação antes (RF-10). Lança `INVALID_PLACEMENT` ou
 * `SESSION_OVER_FIXED` para o que não pode; senão devolve o que confirmar (RN-05b, RN-06) e os avisos (RN-07).
 */
export function assessSessionPlacement(context: ProposalInput, sessions: readonly Session[], target: PlacementTarget): PlacementAssessment {
  const { day, start, minutes } = target;
  const valid =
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
  // dia que é de outra semana gravada (D-87)
  if (!valid || !context.week.activeDays.includes(day)) fail('INVALID_PLACEMENT');
  const block = { start, end: start + minutes };
  const fixed = context.fixed.filter((f) => f.days.includes(day)).map((f) => ({ start: f.start, end: f.end }));
  const r = checkSessionPlacement(block, fixed);
  if (!r.ok) fail(r.error === 'SESSION_OVER_FIXED' ? 'SESSION_OVER_FIXED' : 'INVALID_PLACEMENT');
  const others = sessions.filter((s) => s.day === day && s.id !== target.sessionId).map((s) => ({ start: s.start, end: s.start + s.minutes }));
  const { activeStart, activeEnd, minGap } = context.week;
  return assessPlacement(block, { activeStart, activeEnd, minGap, fixed, sessions: others });
}

export interface ManualOptions {
  /** O que a pessoa já confirmou. Só a lista exata vale: o que não estiver nela volta a ser pedido. */
  readonly confirmed?: readonly PlacementConfirmation[];
}

function requirePlacement(deps: WeekDeps, state: WeekPlan, target: PlacementTarget, options: ManualOptions | undefined): void {
  const { confirm } = assessSessionPlacement(deps.context(), state.sessions, target);
  const confirmed: unknown = options?.confirmed;
  if (confirm.some((c) => !(Array.isArray(confirmed) && confirmed.includes(c)))) {
    throw new WeekUseCaseError('NEEDS_CONFIRMATION', undefined, confirm);
  }
}

/** Mover para outro dia ou horário (1 gesto confirmado = 1 ajuste); a sessão fica travada e manual (RN-25). */
export function moveSessionUseCase(deps: WeekDeps, sessionId: Id, day: DayOfWeek, start: number, options?: ManualOptions): UseCase<WeekPlan> {
  return reversible('week.move', 1, (state) => {
    const s = findSession(state, sessionId);
    if (s.day === day && s.start === start) fail('NO_CHANGE');
    requirePlacement(deps, state, { sessionId, day, start, minutes: s.minutes }, options);
    checkCounter(state, 1);
    return replaceSession(state, { ...s, day, start, locked: true, manual: true, needsReadjust: false, reason: 'ajuste_manual' }, 1);
  });
}

/** Trocar a duração (1 ajuste), em passos de 15 min até 8 h; a sessão fica travada e manual (RN-25). */
export function changeDurationUseCase(deps: WeekDeps, sessionId: Id, minutes: number, options?: ManualOptions): UseCase<WeekPlan> {
  return reversible('week.duration', 1, (state) => {
    const s = findSession(state, sessionId);
    if (s.minutes === minutes) fail('NO_CHANGE');
    requirePlacement(deps, state, { sessionId, day: s.day, start: s.start, minutes }, options);
    checkCounter(state, 1);
    // quem já estava "fora da preferência" continua marcada enquanto a nova duração não couber numa janela (RN-13)
    const windows = deps.context().activities.find((a) => a.id === s.activityId)?.windows ?? [];
    const outside = s.reason === 'fora_da_janela' && !windows.some((w) => s.start >= w.start && s.start + minutes <= w.end);
    const reason = outside ? 'fora_da_janela' : 'ajuste_manual';
    return replaceSession(state, { ...s, minutes, locked: true, manual: true, needsReadjust: false, reason }, 1);
  });
}

/** Remover uma sessão (1 ajuste). Não recalcula as outras (RN-25) e não a recoloca em "Não coube". */
export function removeSessionUseCase(sessionId: Id): UseCase<WeekPlan> {
  return reversible('week.remove', 1, (state) => {
    const s = findSession(state, sessionId);
    checkCounter(state, 1);
    return { ...state, adjustments: state.adjustments + 1, sessions: state.sessions.filter((x) => x.id !== s.id) };
  });
}

/** Adicionar uma sessão manualmente (1 ajuste); nasce travada e manual (RN-25). Mais de uma por dia só assim (RN-11). */
export function addSessionUseCase(
  deps: WeekDeps,
  activityId: Id,
  day: DayOfWeek,
  start: number,
  minutes: number,
  options?: ManualOptions,
): UseCase<WeekPlan> {
  return reversible('week.add', 1, (state) => {
    if (!deps.context().activities.some((a) => a.id === activityId)) fail('ACTIVITY_NOT_FOUND');
    requirePlacement(deps, state, { sessionId: null, day, start, minutes }, options);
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
  });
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
  return reversible('week.build', 0, (state) => {
    const pin = pinSessions(state, deps.context());
    const r = propose(pin.input, state.seed);
    if (!r.ok) return fail('INVALID_INPUT');
    return applyProposal(state, pin, r.value, state.seed);
  });
}

/**
 * Propor de novo (RF-11, RN-27): nova semente, recalcula só as não travadas (as travadas são bloqueio, RN-25). Conta 0.
 * Sem disposição diferente em 10 sementes: `ONLY_ARRANGEMENT` e nada muda. O inverso restaura sessões, semente e não colocadas.
 * Sessão não travada além do pedido da atividade (sobra de ajuste manual destravado) fica onde está, como as travadas:
 * nada é descartado em silêncio. Sessão de atividade que não existe mais no contexto é `INVALID_INPUT`.
 */
export function reproposeUseCase(deps: WeekDeps): UseCase<WeekPlan> {
  return reversible('week.repropose', 0, (state) => {
    const pin = pinSessions(state, deps.context());
    const r = reproposeWeek(pin.input, state.sessions.map(toProposed), state.seed);
    if (!r.ok) return fail('INVALID_INPUT');
    if (r.value.kind === 'onlyArrangement') return fail('ONLY_ARRANGEMENT');
    return applyProposal(state, pin, r.value.proposal, r.value.seed);
  });
}
