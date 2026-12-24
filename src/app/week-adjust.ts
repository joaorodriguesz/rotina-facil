// Ajuste por toque na tela (T-041; RF-10, RF-17, RN-05..07, D-25). Sem DOM. Gravar e desfazer só pelos casos de uso da
// semana gravada; a avaliação antes de salvar usa `assessSessionPlacement`, sem gravar.
// Travar, propor de novo e aceitar (T-042; RF-11, RN-25..27) seguem o mesmo caminho de um passo com inverso.
import type { DataError } from '../domain/model/data-error';
import type { Activity, Id, Session } from '../domain/model/types';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { PlacementConfirmation, PlacementWarning } from '../domain/rules/placement';
import type { ProposalInput } from '../domain/proposal/types';
import type { DateStr, DayOfWeek } from '../domain/time/calendar';
import { listActivities } from '../persistence/repositories/activities-repository';
import { systemClock, type Clock } from '../platform/clock';
import { recordStep } from './history';
import { appDb } from './review';
import { createStore } from './store';
import type { UseCase } from './use-case';
import {
  acceptWeek,
  addSavedSession,
  changeSavedDuration,
  loadWeek,
  loadWeekContext,
  lockSavedSession,
  moveSavedSession,
  removeSavedSession,
  reproposeSavedWeek,
  type SavedWeekDeps,
  type WeekState,
} from './usecases/saved-week-use-cases';
import { assessSessionPlacement, WeekUseCaseError, type PlacementTarget, type WeekErrorCode } from './usecases/week-use-cases';

export type { PlacementConfirmation, PlacementTarget, WeekErrorCode };

export interface AdjustData {
  readonly context: ProposalInput;
  readonly sessions: readonly Session[];
  readonly activities: readonly Pick<Activity, 'id' | 'title' | 'sessionMinutes'>[];
}

export async function loadAdjust(date: DateStr, clock: Clock = systemClock, open: typeof appDb = appDb): Promise<Result<AdjustData, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  try {
    const { state, context } = await loadWeekContext({ db: db.value, clock }, date);
    const activities = await listActivities(db.value);
    if (!activities.ok) return activities;
    return ok({ context, sessions: state.plan.sessions, activities: activities.value });
  } catch (e) {
    if (e instanceof WeekUseCaseError) return err(e.error ?? { code: 'TRANSACTION_FAILED' });
    throw e;
  }
}

export interface Assessment {
  /** O que impede salvar (RN-05a, limite do dia de 24 h). */
  readonly blocked: 'SESSION_OVER_FIXED' | 'INVALID_PLACEMENT' | null;
  readonly confirm: readonly PlacementConfirmation[];
  readonly warnings: readonly PlacementWarning[];
  /** As outras sessões que o lugar escolhido cruza (para a pergunta de confirmação). */
  readonly overlaps: readonly { readonly title: string; readonly start: number }[];
}

export function assessTarget(data: AdjustData, target: PlacementTarget): Assessment {
  try {
    const { confirm, warnings } = assessSessionPlacement(data.context, data.sessions, target);
    const overlaps = data.sessions
      .filter((s) => s.id !== target.sessionId && s.day === target.day && s.start < target.start + target.minutes && target.start < s.start + s.minutes)
      .map((s) => ({ title: data.activities.find((a) => a.id === s.activityId)?.title ?? '', start: s.start }));
    return { blocked: null, confirm, warnings, overlaps };
  } catch (e) {
    if (!(e instanceof WeekUseCaseError)) throw e;
    const blocked = e.code === 'SESSION_OVER_FIXED' ? 'SESSION_OVER_FIXED' : 'INVALID_PLACEMENT';
    return { blocked, confirm: [], warnings: [], overlaps: [] };
  }
}

const FREE_MAX = 8;
const FREE_SPACING = 120;

/** Inícios livres do dia (sem confirmação nem aviso): o começo de cada lacuna e, nas longas, um a cada 2 h. */
export function freeStarts(data: AdjustData, target: Omit<PlacementTarget, 'start'>): readonly number[] {
  const { week } = data.context;
  const startDay = week.weekStartDay ?? 0;
  const position = (day: number): number => (day - startDay + 7) % 7;
  const now = week.notBefore;
  if (now !== undefined && position(target.day) < position(now.day)) return [];
  const from = now?.day === target.day ? Math.ceil(now.minute / 15) * 15 : 0;
  const out: number[] = [];
  let open = false;
  for (let start = Math.max(from, Math.ceil(week.activeStart / 15) * 15); start + target.minutes <= week.activeEnd; start += 15) {
    const a = assessTarget(data, { ...target, start });
    const free = a.blocked === null && a.confirm.length === 0 && a.warnings.length === 0;
    if (free && (!open || start - out[out.length - 1]! >= FREE_SPACING)) out.push(start);
    open = free;
  }
  return out.slice(0, FREE_MAX);
}

export type AdjustChange =
  | { readonly kind: 'move'; readonly sessionId: Id; readonly day: DayOfWeek; readonly start: number }
  | { readonly kind: 'duration'; readonly sessionId: Id; readonly minutes: number }
  | { readonly kind: 'remove'; readonly sessionId: Id }
  | { readonly kind: 'add'; readonly activityId: Id; readonly day: DayOfWeek; readonly start: number; readonly minutes: number }
  | { readonly kind: 'lock'; readonly sessionId: Id; readonly locked: boolean }
  | { readonly kind: 'repropose' }
  | { readonly kind: 'accept' };

export type UndoStep = () => Promise<'undone' | WeekErrorCode>;

export type AdjustOutcome =
  | { readonly status: 'saved'; readonly undo: UndoStep }
  | { readonly status: 'confirm'; readonly confirm: readonly PlacementConfirmation[] }
  | { readonly status: 'error'; readonly code: WeekErrorCode };

function useCaseFor(deps: SavedWeekDeps, change: AdjustChange, confirmed: readonly PlacementConfirmation[]): UseCase<WeekState> {
  const options = { confirmed };
  switch (change.kind) {
    case 'move':
      return moveSavedSession(deps, change.sessionId, change.day, change.start, options);
    case 'duration':
      return changeSavedDuration(deps, change.sessionId, change.minutes, options);
    case 'remove':
      return removeSavedSession(deps, change.sessionId);
    case 'add':
      return addSavedSession(deps, change.activityId, change.day, change.start, change.minutes, options);
    case 'lock':
      return lockSavedSession(deps, change.sessionId, change.locked);
    case 'repropose':
      return reproposeSavedWeek(deps);
    case 'accept':
      return acceptWeek(deps);
  }
}

const codeOf = (e: unknown): WeekErrorCode => {
  if (!(e instanceof WeekUseCaseError)) return 'DATA_ERROR';
  return e.error?.code === 'READ_ONLY' ? 'READ_ONLY' : e.code;
};

/** Uma ação confirmada = um passo (D-25, RN-64). `date` é um dia da semana mostrada. */
export async function applyAdjust(
  date: DateStr,
  change: AdjustChange,
  confirmed: readonly PlacementConfirmation[] = [],
  clock: Clock = systemClock,
  open: typeof appDb = appDb,
): Promise<AdjustOutcome> {
  const db = await open();
  if (!db.ok) return { status: 'error', code: 'DATA_ERROR' };
  const deps = { db: db.value, clock };
  try {
    const store = createStore(await loadWeek(deps, date));
    const { inverse } = await store.execute(useCaseFor(deps, change, confirmed));
    const undo: UndoStep = async () => {
      try {
        await createStore(await loadWeek(deps, date)).execute(inverse);
        return 'undone';
      } catch (e) {
        return codeOf(e);
      }
    };
    recordStep(change.kind === 'lock' && !change.locked ? 'unlock' : change.kind, undo);
    return { status: 'saved', undo };
  } catch (e) {
    if (e instanceof WeekUseCaseError && e.code === 'NEEDS_CONFIRMATION') return { status: 'confirm', confirm: e.confirm };
    return { status: 'error', code: codeOf(e) };
  }
}
