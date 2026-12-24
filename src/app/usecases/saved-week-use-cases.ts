// Casos de uso da semana GRAVADA (T-029; RF-11, RF-17, RN-06, RN-25..28, RN-64, RN-65, RN-73, RN-75, D-28, D-66). Sem tela.
// Estado `S` = `WeekState`. Cada `run` é UMA transação: lê a semana, os fixos, as atividades, os tipos e as configurações,
// aplica a regra pura de `week-use-cases.ts` e grava. O banco é a fonte da verdade (o estado recebido só diz qual é a semana).
// Gravar (materializar) guarda a cópia dos fixos vigentes e o `weekStart`/`weekStartDay` da semana. Enquanto a semana não é
// passada, cada gravação renova a cópia; passada (relógio injetado), a semana está congelada: nenhum caso de uso a altera
// (a única exceção é o rótulo de tipo, ao remover um tipo, D-49, em `types-repository.ts`).
// Inverso (RF-17): devolve o registro como estava dentro da transação do passo (ou apaga a semana que o passo criou), com os
// mesmos carimbos; o contador de IDs de sessão só cresce (I-09). O inverso age SÓ na semana que o passo afetou, mesmo que o
// estado atual seja de outra semana (nesse caso o estado devolvido é o atual, sem mudança).
// Desfazer seguro (T-040): recusa, sem gravar, se a semana gravada já não é a que o passo deixou (`UNDO_CONFLICT`), se uma
// atividade a restaurar foi removida (`ACTIVITY_NOT_FOUND`) ou se a sessão voltaria para cima de um fixo criado ou mudado
// depois do passo (`SESSION_OVER_FIXED`, RN-05a). Passo que não gravou nada não tem o que desfazer no banco.
// O `run` não chama `store.execute` da mesma store (o `execute` é serializado; aguardá-lo de dentro do `run` travaria a fila).
import type { UseCase } from '../use-case';
import {
  addDays,
  dayOfWeek,
  daysElsewhere,
  err,
  firstDayOfWeek,
  isPastWeek,
  isValidDate,
  ok,
  type Activity,
  type DataError,
  type DateStr,
  type DayOfWeek,
  type FixedCopy,
  type FixedItem,
  type Id,
  type ProposalFixed,
  type ProposalInput,
  type Result,
  type RoutineType,
  type Settings,
  type Suppression,
  type Week,
} from '../../domain';
import { runTransaction } from '../../persistence/db';
import type { DataDb, Tx } from '../../persistence/db';
import { findWeekIn, findWeeksIn, saveWeekIn, WEEK_STORES } from '../../persistence/repositories/weeks-repository';
import type { Clock, LocalNow } from '../../platform/clock';
import {
  addSessionUseCase,
  buildWeekUseCase,
  changeDurationUseCase,
  emptyWeekPlan,
  moveSessionUseCase,
  type ManualOptions,
  removeSessionUseCase,
  reproposeUseCase,
  setSessionLocked,
  WeekUseCaseError,
  type WeekDeps,
  type WeekErrorCode,
  type WeekPlan,
} from './week-use-cases';

export interface SavedWeekDeps {
  readonly db: DataDb;
  readonly clock: Clock;
}

export interface WeekState {
  readonly weekStart: DateStr;
  readonly weekStartDay: DayOfWeek;
  /** O registro gravado, ou `null` se a semana não foi materializada (RN-65). */
  readonly record: Week | null;
  /** Semana passada: só leitura. */
  readonly frozen: boolean;
  /** Fixos a mostrar: a cópia gravada se a semana passou; senão os fixos vigentes. As supressões estão em `record`. */
  readonly fixed: readonly FixedCopy[];
  /** Sessões, semente e contagem gravadas. `unplaced` ("Não coube") é só memória: não é persistido (DATA_MODEL). */
  readonly plan: WeekPlan;
  /** Dias da janela que pertencem a outra semana gravada (D-87): nada é mostrado, proposto ou posto neles aqui. */
  readonly away: readonly DayOfWeek[];
}

const ALL_DAYS: readonly DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];

/** Só dentro das transações: o `WeekUseCaseError` atravessa `runTransaction` (que aborta) guardado nesta caixa. */
interface Failure {
  error?: WeekUseCaseError;
}

export const toCopy = (f: FixedItem): FixedCopy => ({
  id: f.id, title: f.title, typeId: f.typeId, days: f.days, start: f.start, end: f.end, pairId: f.pairId,
});

interface Loaded {
  readonly record: Week | null;
  readonly fixed: readonly FixedCopy[];
  readonly activities: readonly Activity[];
  readonly types: readonly RoutineType[];
  readonly settings: Settings;
  readonly nextSessionId: Id;
  readonly away: readonly DayOfWeek[];
}

async function load(tx: Tx, weekStart: DateStr, now: LocalNow): Promise<Result<Loaded, DataError>> {
  const record = await tx.get('weeks', weekStart);
  if (!record.ok) return record;
  const settings = await tx.settings();
  if (!settings.ok) return settings;
  const counters = await tx.counters();
  if (!counters.ok) return counters;
  const fixed = await tx.getAll('fixed');
  if (!fixed.ok) return fixed;
  const activities = await tx.getAll('activities');
  if (!activities.ok) return activities;
  const types = await tx.getAll('types');
  if (!types.ok) return types;
  const around = await findWeeksIn(tx, weekStart, 6, 6);
  if (!around.ok) return around;
  const frozenCopy = record.value !== null && isPastWeek(weekStart, now.date) ? record.value.fixedCopy : null;
  return ok({
    record: record.value,
    fixed: frozenCopy ?? [...fixed.value].sort((a, b) => a.id - b.id).map(toCopy),
    activities: activities.value,
    types: types.value,
    settings: settings.value,
    nextSessionId: counters.value.session + 1,
    away: daysElsewhere(weekStart, around.value),
  });
}

function planOf(loaded: Loaded, unplaced: WeekPlan['unplaced']): WeekPlan {
  const r = loaded.record;
  const empty = emptyWeekPlan(loaded.nextSessionId);
  return r === null ? { ...empty, unplaced } : { ...empty, seed: r.seed, adjustments: r.adjustments, sessions: r.sessions, unplaced };
}

function stateOf(weekStart: DateStr, weekStartDay: DayOfWeek, loaded: Loaded, now: LocalNow, unplaced: WeekPlan['unplaced']): WeekState {
  return {
    weekStart,
    weekStartDay: loaded.record?.weekStartDay ?? weekStartDay,
    record: loaded.record,
    frozen: isPastWeek(weekStart, now.date),
    fixed: loaded.fixed,
    plan: planOf(loaded, unplaced),
    away: loaded.away,
  };
}

/** Supressões para a tela e os lembretes: as da semana mais as ocorrências de fixo nos dias de outra semana (D-87). */
export function hiddenOccurrences(state: WeekState): Suppression[] {
  const away = state.away.flatMap((day) => state.fixed.filter((f) => f.days.includes(day)).map((f) => ({ fixedId: f.id, day })));
  return [...(state.record?.suppressed ?? []), ...away];
}

/** Blocos fixos da proposta: os da semana menos as supressões ("só esta ocorrência", RN-60/65). */
export function blocksOf(fixed: readonly FixedCopy[], suppressed: readonly Suppression[]): ProposalFixed[] {
  return fixed
    .map((f) => ({ id: f.id, start: f.start, end: f.end, days: f.days.filter((d) => !suppressed.some((s) => s.fixedId === f.id && s.day === d)) }))
    .filter((f) => f.days.length > 0);
}

function contextOf(loaded: Loaded, weekStart: DateStr, weekStartDay: DayOfWeek, now: LocalNow): ProposalInput {
  const { settings } = loaded;
  const current = now.date >= weekStart && !isPastWeek(weekStart, now.date);
  return {
    week: {
      weekStartDay,
      activeDays: ALL_DAYS.filter((d) => !loaded.away.includes(d)),
      activeStart: settings.activeStart,
      activeEnd: settings.activeEnd,
      minGap: settings.minGap,
      ...(current ? { notBefore: { day: dayOfWeek(now.date), minute: now.minute } } : {}),
    },
    fixed: blocksOf(loaded.fixed, loaded.record?.suppressed ?? []),
    // Janela da própria atividade; sem ela, as janelas do tipo, sempre como preferência (RN-12, RN-13).
    activities: loaded.activities.filter((a) => !a.archived).map((a) => ({
      id: a.id,
      // semana de transição (D-87): meta proporcional aos dias que são dela
      sessions: Math.ceil((a.sessions * (7 - loaded.away.length)) / 7),
      minutes: a.sessionMinutes,
      priority: a.priority,
      windows: a.window !== null ? [a.window] : (loaded.types.find((t) => t.id === a.typeId)?.windows ?? []),
      strict: a.window !== null && a.windowStrict,
    })),
  };
}

/**
 * Regrava uma semana NÃO passada com os fixos vigentes (RN-65): renova a cópia, tira supressões que ficaram sem alvo (I-04) e
 * marca "precisa reajustar" as sessões que um fixo cobre (RN-62), sem mover nem apagar; a que deixou de ser coberta perde a marca.
 * Sem mudança de conteúdo, devolve o próprio registro.
 */
export function refreshWeek(week: Week, fixed: readonly FixedCopy[], suppressed: readonly Suppression[], now: number): Week {
  const kept = suppressed.filter((s) => fixed.some((f) => f.id === s.fixedId && f.days.includes(s.day)));
  // fixo suprimido que depois virou noturno: a madrugada da mesma noite (dentro desta semana) sai junto (RN-66)
  const nights = kept.flatMap((s) => {
    const first = fixed.find((f) => f.id === s.fixedId)!;
    const second = first.end === 1440 && first.pairId !== null ? fixed.find((f) => f.pairId === first.pairId && f.id !== first.id) : undefined;
    const day = ((s.day + 1) % 7) as Suppression['day'];
    if (second === undefined || day === week.weekStartDay || !second.days.includes(day)) return [];
    return kept.some((k) => k.fixedId === second.id && k.day === day) ? [] : [{ fixedId: second.id, day }];
  });
  const gone = [...kept, ...nights];
  const blocks = blocksOf(fixed, gone);
  const sessions = week.sessions.map((s) => {
    const covered = blocks.some((f) => f.days.includes(s.day) && s.start < f.end && f.start < s.start + s.minutes);
    return covered === s.needsReadjust ? s : { ...s, needsReadjust: covered };
  });
  const next: Week = { ...week, fixedCopy: fixed, suppressed: gone, sessions };
  return content(next) === content(week) ? week : { ...next, updatedAt: Math.max(now, week.updatedAt) };
}

/** Depois de editar ou remover um fixo: atualiza, na mesma transação, a semana atual e as futuras gravadas (RF-16). */
export async function refreshSavedWeeksIn(tx: Tx, clock: Clock, skip?: ReadonlySet<DateStr>): Promise<Result<void, DataError>> {
  const fixed = await tx.getAll('fixed');
  if (!fixed.ok) return fixed;
  const weeks = await tx.getAll('weeks');
  if (!weeks.ok) return weeks;
  const copy = [...fixed.value].sort((a, b) => a.id - b.id).map(toCopy);
  const today = clock.localNow().date;
  for (const week of weeks.value) {
    if (isPastWeek(week.weekStart, today) || skip?.has(week.weekStart)) continue;
    const next = refreshWeek(week, copy, week.suppressed, clock.nowSeconds());
    if (next === week) continue;
    const saved = await saveWeekIn(tx, next);
    if (!saved.ok) return saved;
  }
  return ok(undefined);
}

/** Houve proposta? Só a partir dela os ajustes contam (RN-28). Sem ela, todas as sessões são manuais e a contagem é 0. */
function hasProposal(record: Week | null): boolean {
  return record !== null && (record.adjustments > 0 || record.sessions.some((s) => !s.manual));
}

const content = (w: Week): string => JSON.stringify({ ...w, updatedAt: 0 });

export async function transact<T>(
  deps: SavedWeekDeps,
  mode: IDBTransactionMode,
  body: (tx: Tx) => Promise<Result<T, DataError>>,
): Promise<T> {
  const failure: Failure = {};
  const result = await runTransaction(deps.db, WEEK_STORES, mode, async (tx) => {
    try {
      return await body(tx);
    } catch (e) {
      if (!(e instanceof WeekUseCaseError)) throw e;
      failure.error = e;
      return err<DataError>({ code: 'TRANSACTION_FAILED' }); // aborta: nada é gravado
    }
  });
  if (failure.error !== undefined) throw failure.error;
  if (result.ok) return result.value;
  const code: WeekErrorCode = result.error.code === 'LIMIT_REACHED' ? 'LIMIT_REACHED' : 'DATA_ERROR';
  throw new WeekUseCaseError(code, result.error);
}

/** Semana que contém `date`: a gravada (com o início dela) ou, senão, a calculada pelo início configurado (RF-21). */
export async function loadWeek(deps: SavedWeekDeps, date: DateStr): Promise<WeekState> {
  return (await loadWeekContext(deps, date)).state;
}

/** Como `loadWeek`, mais a entrada da proposta lida na mesma transação (para explicar o que não coube; só leitura). */
export function loadWeekContext(deps: SavedWeekDeps, date: DateStr): Promise<{ state: WeekState; context: ProposalInput }> {
  return transact(deps, 'readonly', async (tx) => {
    if (!isValidDate(date)) throw new WeekUseCaseError('INVALID_INPUT');
    const saved = await findWeekIn(tx, date);
    if (!saved.ok) return saved;
    const settings = await tx.settings();
    if (!settings.ok) return settings;
    const weekStartDay = saved.value?.weekStartDay ?? settings.value.weekStartDay;
    const weekStart = saved.value?.weekStart ?? firstDayOfWeek(date, weekStartDay);
    if (weekStart === null || addDays(weekStart, 6) === null) throw new WeekUseCaseError('INVALID_INPUT');
    const now = deps.clock.localNow();
    const loaded = await load(tx, weekStart, now);
    if (!loaded.ok) return loaded;
    const state = stateOf(weekStart, weekStartDay, loaded.value, now, []);
    return ok({ state, context: contextOf(loaded.value, weekStart, state.weekStartDay, now) });
  });
}

interface Change {
  readonly plan: WeekPlan;
  readonly accept?: boolean;
}

/**
 * O que o passo encontrou no banco, para o inverso (preenchido dentro do `run`, lido quando o inverso roda). Cada execução
 * tem a sua caixa: a store chama `inverse` antes de `run`, então repetir o mesmo caso de uso não altera inversos já entregues.
 */
interface Undo {
  /** Semana afetada pelo passo; `null` = o passo não rodou com esta caixa e o inverso recusa (não há o que restaurar). */
  weekStart: DateStr | null;
  record: Week | null;
  /** Como o passo deixou a semana (lido do banco) e os fixos que ele viu; o inverso confere os dois. */
  after: Week | null;
  fixed: readonly FixedCopy[];
  wrote: boolean;
  unplaced: WeekPlan['unplaced'];
  delta: number;
}

const emptyUndo = (): Undo => ({ weekStart: null, record: null, after: null, fixed: [], wrote: false, unplaced: [], delta: 0 });

const fixedKey = (f: FixedCopy): string => JSON.stringify([f.id, f.days, f.start, f.end]);

/** Recusa a restauração que deixaria a semana inconsistente com o cadastro de agora. */
function checkRestore(record: Week, current: Week | null, loaded: Loaded, seen: readonly FixedCopy[]): void {
  if (record.sessions.some((s) => !loaded.activities.some((a) => a.id === s.activityId && !a.archived))) {
    throw new WeekUseCaseError('ACTIVITY_NOT_FOUND');
  }
  const known = new Set(seen.map(fixedKey));
  const changed = blocksOf(loaded.fixed.filter((f) => !known.has(fixedKey(f))), record.suppressed);
  for (const s of record.sessions) {
    const same = current?.sessions.some((c) => c.id === s.id && c.day === s.day && c.start === s.start && c.minutes === s.minutes);
    if (!same && changed.some((f) => f.days.includes(s.day) && s.start < f.end && f.start < s.start + s.minutes)) {
      throw new WeekUseCaseError('SESSION_OVER_FIXED');
    }
  }
}

function undoSlot() {
  let pending: Undo | null = null;
  return {
    forInverse: (): Undo => (pending = emptyUndo()),
    forRun: (): Undo => {
      const box = pending ?? emptyUndo();
      pending = null;
      return box;
    },
  };
}

/** Leva a semana do passo ao `target.record` (registro anterior ou `null` = apagar o que o passo criou). Semana passada não se altera. */
function restoreSavedWeek(deps: SavedWeekDeps, target: Undo): UseCase<WeekState> {
  const slot = undoSlot();
  return {
    name: 'week.saved.restore',
    get adjustDelta() {
      return 0 - target.delta;
    },
    run: (state) => {
      const undo = slot.forRun();
      return transact(deps, 'readwrite', async (tx) => {
        const { weekStart } = target;
        if (weekStart === null) throw new WeekUseCaseError('INVALID_INPUT');
        const now = deps.clock.localNow();
        if (isPastWeek(weekStart, now.date)) throw new WeekUseCaseError('WEEK_FROZEN');
        const current = await tx.get('weeks', weekStart);
        if (!current.ok) return current;
        const shown = state.weekStart === weekStart;
        const found = await load(tx, weekStart, now);
        if (!found.ok) return found;
        if (target.wrote) {
          if (JSON.stringify(current.value) !== JSON.stringify(target.after)) throw new WeekUseCaseError('UNDO_CONFLICT');
          if (target.record === null) {
            const deleted = await tx.delete('weeks', weekStart);
            if (!deleted.ok) return deleted;
          } else {
            checkRestore(target.record, current.value, found.value, target.fixed);
            const saved = await saveWeekIn(tx, target.record);
            if (!saved.ok) return saved;
          }
        }
        const loaded = await load(tx, weekStart, now);
        if (!loaded.ok) return loaded;
        // "Não coube" é só memória: fora da semana afetada não há o que guardar.
        Object.assign(undo, {
          weekStart,
          record: current.value,
          after: loaded.value.record,
          fixed: loaded.value.fixed,
          wrote: target.wrote,
          unplaced: shown ? state.plan.unplaced : [],
          delta: 0 - target.delta,
        });
        return ok(shown ? stateOf(weekStart, state.weekStartDay, loaded.value, now, target.unplaced) : state);
      });
    },
    inverse: () => restoreSavedWeek(deps, slot.forInverse()),
  };
}

/** Um passo sobre a semana gravada: lê, aplica `edit`, grava e guarda o que havia antes. */
function weekStep(deps: SavedWeekDeps, name: string, edit: (plan: WeekPlan, context: WeekDeps, record: Week | null) => Change): UseCase<WeekState> {
  const slot = undoSlot();
  let delta = 0;
  return {
    name,
    get adjustDelta() {
      return delta;
    },
    run: (state) => {
      const undo = slot.forRun();
      return transact(deps, 'readwrite', async (tx) => {
        const now = deps.clock.localNow();
        const { weekStart } = state;
        if (isPastWeek(weekStart, now.date)) throw new WeekUseCaseError('WEEK_FROZEN');
        const before = await load(tx, weekStart, now);
        if (!before.ok) return before;
        const { record, settings } = before.value;
        if (record === null && settings.weekStartDay !== state.weekStartDay) throw new WeekUseCaseError('STALE_WEEK');
        const weekStartDay = record?.weekStartDay ?? state.weekStartDay;
        const context = contextOf(before.value, weekStart, weekStartDay, now);
        const plan = planOf(before.value, state.plan.unplaced);
        const change = edit(plan, { context: () => context }, record);
        const next = change.plan;
        // RN-28: sem proposta ainda, o ajuste manual não conta.
        const adjustments = hasProposal(record) ? next.adjustments : plan.adjustments;
        const stamp = deps.clock.nowSeconds();
        const createdAt = record?.createdAt ?? stamp;
        const accepted = record?.accepted ?? (change.accept === true ? stamp : null);
        const fixedCopy = before.value.fixed;
        const week: Week = {
          weekStart,
          weekStartDay,
          seed: next.seed,
          accepted,
          adjustments,
          // RN-26: congelado na primeira aceitação.
          adjustmentsAtAcceptance: record !== null && record.accepted !== null ? record.adjustmentsAtAcceptance : change.accept === true ? adjustments : null,
          fixedCopy,
          // Supressão de fixo (ou dia) que não existe mais nada suprime e quebraria I-04: sai.
          suppressed: (record?.suppressed ?? []).filter((s) => fixedCopy.some((f) => f.id === s.fixedId && f.days.includes(s.day))),
          sessions: [...next.sessions].sort((a, b) => a.id - b.id),
          createdAt,
          updatedAt: Math.max(stamp, record?.updatedAt ?? createdAt),
        };
        // Nada a guardar: proposta que não alocou nada numa semana nunca gravada, ou registro igual ao atual.
        const write = record === null ? change.accept === true || week.sessions.length > 0 : content(week) !== content(record);
        if (write) {
          const saved = await saveWeekIn(tx, week);
          if (!saved.ok) return saved;
        }
        delta = adjustments - plan.adjustments;
        const after = await load(tx, weekStart, now);
        if (!after.ok) return after;
        const saw = { record, after: after.value.record, fixed: after.value.fixed, wrote: write };
        Object.assign(undo, { weekStart, ...saw, unplaced: state.plan.unplaced, delta });
        return ok(stateOf(weekStart, weekStartDay, after.value, now, next.unplaced));
      });
    },
    inverse: () => restoreSavedWeek(deps, slot.forInverse()),
  };
}

/** Os casos de uso puros são síncronos. */
const apply = (useCase: UseCase<WeekPlan>, plan: WeekPlan): Change => ({ plan: useCase.run(plan) as WeekPlan });

/** "Montar semana" (RF-08): primeira proposta ou recálculo do que não está travado. */
export const buildSavedWeek = (deps: SavedWeekDeps): UseCase<WeekState> =>
  weekStep(deps, 'week.saved.build', (plan, ctx) => apply(buildWeekUseCase(ctx), plan));

/** "Propor de novo" (RF-11, RN-27). */
export const reproposeSavedWeek = (deps: SavedWeekDeps): UseCase<WeekState> =>
  weekStep(deps, 'week.saved.repropose', (plan, ctx, record) => {
    if (record === null) throw new WeekUseCaseError('NO_PROPOSAL');
    return apply(reproposeUseCase(ctx), plan);
  });

export const lockSavedSession = (deps: SavedWeekDeps, sessionId: Id, locked: boolean): UseCase<WeekState> =>
  weekStep(deps, 'week.saved.lock', (plan) => apply(setSessionLocked(sessionId, locked), plan));

export const moveSavedSession = (
  deps: SavedWeekDeps,
  sessionId: Id,
  day: DayOfWeek,
  start: number,
  options?: ManualOptions,
): UseCase<WeekState> => weekStep(deps, 'week.saved.move', (plan, ctx) => apply(moveSessionUseCase(ctx, sessionId, day, start, options), plan));

export const changeSavedDuration = (deps: SavedWeekDeps, sessionId: Id, minutes: number, options?: ManualOptions): UseCase<WeekState> =>
  weekStep(deps, 'week.saved.duration', (plan, ctx) => apply(changeDurationUseCase(ctx, sessionId, minutes, options), plan));

export const removeSavedSession = (deps: SavedWeekDeps, sessionId: Id): UseCase<WeekState> =>
  weekStep(deps, 'week.saved.remove', (plan) => apply(removeSessionUseCase(sessionId), plan));

export const addSavedSession = (
  deps: SavedWeekDeps,
  activityId: Id,
  day: DayOfWeek,
  start: number,
  minutes: number,
  options?: ManualOptions,
): UseCase<WeekState> =>
  weekStep(deps, 'week.saved.add', (plan, ctx) => apply(addSessionUseCase(ctx, activityId, day, start, minutes, options), plan));

/** "Aceitar semana" (RF-11, RN-26): guarda a data e congela a contagem. Já aceita = `NO_CHANGE` (o valor não muda). */
export const acceptWeek = (deps: SavedWeekDeps): UseCase<WeekState> =>
  weekStep(deps, 'week.saved.accept', (plan, _ctx, record) => {
    if (record !== null && record.accepted !== null) throw new WeekUseCaseError('NO_CHANGE');
    return { plan, accept: true };
  });
