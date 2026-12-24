// Montar semana e "Não coube" (T-039; RF-08, RF-09, RN-22, ADR-0005, D-76). Gravar só pelo caso de uso `buildSavedWeek`.
// "Não coube" não é persistido (DATA_MODEL): é recalculado com a mesma função e a mesma semente de "Montar semana",
// e contado contra as sessões gravadas. As sugestões só são calculadas quando pedidas (tela 09), com cache.
import type { DataError } from '../domain/model/data-error';
import type { Activity, Id, RoutineType, Session } from '../domain/model/types';
import { describeNotFitReason, describePartial, describeSuggestion } from '../domain/proposal/explain';
import type { Explanation, ProposalInput, Suggestion } from '../domain/proposal/types';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { DateStr } from '../domain/time/calendar';
import { listActivities } from '../persistence/repositories/activities-repository';
import { getWeek } from '../persistence/repositories';
import { loadTypesState } from '../persistence/repositories/types-repository';
import type { DataDb } from '../persistence/db';
import { systemClock, type Clock } from '../platform/clock';
import { recordStep } from './history';
import { appDb } from './review';
import { createStore } from './store';
import { buildSavedWeek, loadWeek, loadWeekContext, type WeekState } from './usecases/saved-week-use-cases';
import { explainPlan, WeekUseCaseError, type WeekErrorCode } from './usecases/week-use-cases';

/** Semanas montadas nesta visita: sem nenhuma sessão colocada nada é gravado, e o selo precisa saber que houve tentativa. */
const builtWeeks = new WeakMap<DataDb, Set<DateStr>>();

const wasBuilt = (db: DataDb, state: WeekState): boolean =>
  !state.frozen && (builtWeeks.get(db)?.has(state.weekStart) === true || state.plan.sessions.some((s) => !s.manual));

// Semana que a pessoa estava vendo ao abrir "Não coube": a tela 09 mostra a mesma e "Voltar" retorna a ela.
let focused: DateStr | null = null;
export const focusWeek = (date: DateStr | null): void => {
  focused = date;
};
export const focusedWeek = (): DateStr | null => focused;

let cache: { readonly key: string; readonly value: Explanation } | null = null;

function explain(context: ProposalInput, state: WeekState, suggestions: boolean): Explanation {
  const key = JSON.stringify([context, state.plan.seed, state.plan.sessions, suggestions]);
  if (cache?.key === key) return cache.value;
  const value = explainPlan(context, state.plan, { suggestions });
  cache = { key, value };
  return value;
}

export interface Missing {
  readonly activityId: Id;
  readonly placed: number;
  readonly requested: number;
  readonly reason: Explanation['notFit'][number]['reason'];
  readonly suggestions: readonly Suggestion[];
}

/**
 * Compara o gravado com o que "Montar semana" faria agora. `notFit`: falta sessão e montar de novo não ganharia nada.
 * `pending`: falta sessão, mas montar de novo colocaria mais (o cadastro mudou depois da montagem).
 */
export function compareWithPlan(
  explanation: Explanation,
  sessions: readonly Session[],
  activities: readonly Pick<Activity, 'id' | 'sessions'>[],
): { readonly notFit: readonly Missing[]; readonly pending: number } {
  const notFit: Missing[] = [];
  let pending = 0;
  for (const activity of [...activities].sort((a, b) => a.id - b.id)) {
    const placed = sessions.filter((s) => s.activityId === activity.id).length;
    if (placed >= activity.sessions) continue;
    const item = explanation.notFit.find((x) => x.activityId === activity.id);
    if (item === undefined || item.placed > placed) {
      pending += 1;
      continue;
    }
    notFit.push({
      activityId: activity.id,
      placed,
      requested: activity.sessions,
      reason: item.reason,
      // reduzir para menos do que já está na grade não é uma saída
      suggestions: item.suggestions.filter((s) => s.kind !== 'reduce_sessions' || s.sessions >= placed),
    });
  }
  return { notFit, pending };
}

export interface NotFitEntry {
  readonly activityId: Id;
  /** `null` não acontece com atividade cadastrada; fica para a tela nunca mostrar vazio. */
  readonly title: string;
  readonly colorId: string;
  /** Tipo com ícone e nome, para a cor nunca ser a única pista (D-34). */
  readonly iconId: RoutineType['iconId'];
  readonly typeName: string;
  readonly partial: string;
  readonly reason: string;
  readonly suggestions: readonly { readonly kind: Suggestion['kind']; readonly text: string }[];
}

export interface NotFitView {
  /** `past`: semana passada não monta; `not-built`: ainda não foi montada. */
  readonly status: 'past' | 'not-built' | 'built';
  readonly items: readonly NotFitEntry[];
  readonly pending: number;
}

export async function loadNotFit(
  date: DateStr | null,
  suggestions: boolean,
  clock: Clock = systemClock,
  open: typeof appDb = appDb,
): Promise<Result<NotFitView, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  try {
    const { state, context } = await loadWeekContext({ db: db.value, clock }, date ?? clock.localNow().date);
    if (state.frozen) return ok({ status: 'past', items: [], pending: 0 });
    if (!wasBuilt(db.value, state)) return ok({ status: 'not-built', items: [], pending: 0 });
    const activities = await listActivities(db.value);
    if (!activities.ok) return activities;
    let types: readonly RoutineType[] = [];
    if (activities.value.length > 0) {
      const loaded = await loadTypesState(db.value);
      if (!loaded.ok) return loaded;
      types = loaded.value.types;
    }
    // meta da proposta, não a do cadastro: na semana de transição ela é proporcional (D-87)
    const compared = compareWithPlan(explain(context, state, suggestions), state.plan.sessions, context.activities);
    const items = compared.notFit.map((missing) => {
      const activity = activities.value.find((a) => a.id === missing.activityId)!;
      const type = types.find((t) => t.id === activity.typeId);
      return {
        activityId: missing.activityId,
        title: activity.title,
        colorId: type?.colorId ?? 'slate',
        iconId: type?.iconId ?? 'shapes',
        typeName: type?.name ?? '',
        partial: describePartial(missing.placed, missing.requested),
        reason: describeNotFitReason(missing.reason),
        // na transição, "N vezes por semana" sairia da meta proporcional e valeria para todas as semanas
        suggestions: missing.suggestions.filter((s) => state.away.length === 0 || s.kind !== 'reduce_sessions').map((s) => ({ kind: s.kind, text: describeSuggestion(s) })),
      };
    });
    return ok({ status: 'built', items, pending: compared.pending });
  } catch (e) {
    if (e instanceof WeekUseCaseError) return err(e.error ?? { code: 'TRANSACTION_FAILED' });
    throw e;
  }
}

/** O selo da semana: quantas atividades não couberam e quantas esperam uma nova montagem. Sem sugestões (D-76). */
export function weekSummary(
  db: DataDb,
  state: WeekState,
  context: ProposalInput,
): { readonly notFit: number; readonly pending: number } {
  if (!wasBuilt(db, state)) return { notFit: 0, pending: 0 };
  try {
    const compared = compareWithPlan(explain(context, state, false), state.plan.sessions, context.activities);
    return { notFit: compared.notFit.length, pending: compared.pending };
  } catch (e) {
    // sem a explicação a grade continua visível; "Montar semana" mostra o erro
    if (e instanceof WeekUseCaseError) return { notFit: 0, pending: 0 };
    throw e;
  }
}

export type BuildOutcome = 'built' | 'frozen' | 'stale' | 'limit' | 'failed';

/** O registro gravado da semana, sem o carimbo de atualização. */
async function savedContent(db: DataDb, weekStart: DateStr): Promise<string> {
  const read = await getWeek(db, weekStart);
  if (!read.ok) throw new WeekUseCaseError('DATA_ERROR', read.error);
  return JSON.stringify(read.value && { ...read.value, updatedAt: 0 });
}

/** "Montar semana" (RF-08): um passo, com a semente da semana (0 na primeira). Grava com a cópia dos fixos (RN-65). */
export async function buildWeek(date: DateStr, clock: Clock = systemClock, open: typeof appDb = appDb): Promise<BuildOutcome> {
  const db = await open();
  if (!db.ok) return 'failed';
  const deps = { db: db.value, clock };
  try {
    const store = createStore(await loadWeek(deps, date));
    const before = await savedContent(db.value, store.getState().weekStart);
    const { inverse } = await store.execute(buildSavedWeek(deps));
    const after = store.getState();
    const built = builtWeeks.get(db.value) ?? new Set<DateStr>();
    const first = !built.has(after.weekStart);
    builtWeeks.set(db.value, built.add(after.weekStart));
    // nada gravado mudou: não há passo (RN-64). Renovar só a cópia dos fixos conta, senão o desfazer de um passo mais
    // antigo acharia a semana diferente da que ele deixou
    if (before !== (await savedContent(db.value, after.weekStart))) {
      recordStep('build', async (): Promise<'undone' | WeekErrorCode> => {
        try {
          await createStore(await loadWeek(deps, date)).execute(inverse);
          if (first) built.delete(after.weekStart);
          return 'undone';
        } catch (e) {
          return e instanceof WeekUseCaseError ? e.code : 'DATA_ERROR';
        }
      });
    }
    return 'built';
  } catch (e) {
    if (!(e instanceof WeekUseCaseError)) return 'failed';
    if (e.code === 'WEEK_FROZEN') return 'frozen';
    if (e.code === 'STALE_WEEK') return 'stale';
    return e.code === 'LIMIT_REACHED' ? 'limit' : 'failed';
  }
}
