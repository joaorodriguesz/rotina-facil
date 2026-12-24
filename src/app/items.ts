// Itens cadastrados e o formulário manual (T-035; RF-06, RF-16). O formulário usa o MESMO rascunho, a mesma validação e a
// mesma conversão da revisão (`review.ts`); aqui só se carrega, grava e remove. Mensagens saem como códigos (a UI traduz).
import type { Prefill } from './day-view';
import type { DataError } from '../domain/model/data-error';
import type { Activity, FixedItem, Id } from '../domain/model/types';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { DateStr } from '../domain/time/calendar';
import { listActivities } from '../persistence/repositories/activities-repository';
import { fixedGroup } from '../persistence/repositories/fixed-repository';
import type { DataDb } from '../persistence/db';
import { systemClock, type Clock } from '../platform/clock';
import { recordStep, type StepKind } from './history';
import { createStore } from './store';
import type { UseCase } from './use-case';
import {
  appDb,
  confirmDrafts,
  loadReviewContext,
  periodOf,
  toReviewedItem,
  type ActivityDraft,
  type Draft,
  type FixedDraft,
  type ReviewContext,
} from './review';
import {
  loadManageState,
  removeActivityUseCase,
  removeFixedOccurrenceUseCase,
  removeFixedUseCase,
  updateActivityUseCase,
  updateFixedUseCase,
  type ManageState,
} from './usecases/item-use-cases';
import { ReviewUseCaseError } from './usecases/review-use-cases';
import { WeekUseCaseError } from './usecases/week-use-cases';

export interface ItemRef {
  readonly kind: Draft['kind'];
  /** `id` do registro (no par noturno, o da 1ª metade). */
  readonly id: Id;
}

export interface Items {
  readonly context: ReviewContext;
  readonly fixed: readonly FixedDraft[];
  readonly activities: readonly ActivityDraft[];
  readonly records: readonly Activity[];
}

const base = (r: FixedItem | Activity) => ({ key: r.id, title: r.title, typeId: r.typeId, excerpt: '', notes: [] });

/** Um rascunho por item: o par noturno volta a ser um só (início da 1ª metade, fim da 2ª). */
function fixedDrafts(all: readonly FixedItem[]): readonly FixedDraft[] {
  const seen = new Set<Id>();
  const out: FixedDraft[] = [];
  for (const record of all) {
    if (seen.has(record.id)) continue;
    const group = fixedGroup(all, record.id);
    group.forEach((f) => seen.add(f.id));
    const first = group[0]!;
    const last = group[group.length - 1]!;
    out.push({ ...base(first), kind: 'fixed', days: first.days, start: first.start, end: last.end });
  }
  return out;
}

const activityDraft = (a: Activity): ActivityDraft => ({
  ...base(a),
  kind: 'activity',
  sessions: a.sessions,
  minutes: a.sessionMinutes,
  priority: a.priority,
  period: periodOf(a.window),
  strict: a.windowStrict,
  splitAccepted: false,
});

export async function loadItems(db: DataDb): Promise<Result<Items, DataError>> {
  const context = await loadReviewContext(db);
  if (!context.ok) return context;
  const activities = await listActivities(db);
  if (!activities.ok) return activities;
  return ok({
    context: context.value,
    fixed: fixedDrafts(context.value.fixed),
    activities: activities.value.map(activityDraft),
    records: activities.value,
  });
}

/** Nada cadastrado ainda (T-068). Sem conseguir ler, responde `false`: melhor não convidar do que convidar à toa. */
export async function hasNoItems(open: typeof appDb = appDb): Promise<boolean> {
  try {
    const db = await open();
    if (!db.ok) return false;
    const loaded = await loadItems(db.value);
    return loaded.ok && loaded.value.fixed.length === 0 && loaded.value.activities.length === 0;
  } catch {
    return false;
  }
}

/** Os fixos gravados fora o item que está sendo editado (para o aviso de sobreposição, RN-05). */
export function otherFixed(context: ReviewContext, editing: ItemRef | null): readonly FixedItem[] {
  if (editing?.kind !== 'fixed') return context.fixed;
  const own = new Set(fixedGroup(context.fixed, editing.id).map((f) => f.id));
  return context.fixed.filter((f) => !own.has(f.id));
}

async function run(work: () => unknown): Promise<Result<void, DataError>> {
  try {
    await work();
    return ok(undefined);
  } catch (e) {
    if (e instanceof ReviewUseCaseError) return err(e.error);
    if (e instanceof WeekUseCaseError) return err(e.error ?? { code: 'TRANSACTION_FAILED' });
    throw e;
  }
}

const NOTHING = { fixed: [], activities: [], weeks: [] };

/** Executa o passo e o põe no desfazer da sessão (T-082). */
async function step(kind: StepKind, useCase: UseCase<ManageState>, before: ManageState = NOTHING): Promise<void> {
  const store = createStore(before);
  const { inverse } = await store.execute(useCase);
  recordStep(kind, async () => {
    try {
      await store.execute(inverse);
      return 'undone';
    } catch (e) {
      return e instanceof WeekUseCaseError ? e.code : 'DATA_ERROR';
    }
  });
}

/** Só chame com `draftErrors` vazio. `editing` nulo cria. */
export async function saveItem(
  items: Items,
  editing: ItemRef | null,
  draft: Draft,
  clock: Clock = systemClock,
  open: typeof appDb = appDb,
): Promise<Result<void, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  if (editing === null) {
    const created = await confirmDrafts(db.value, items.context, [draft], clock, 'itemAdded');
    return created.ok ? ok(undefined) : created;
  }
  const deps = { db: db.value, clock };
  const item = toReviewedItem(draft);
  if (item.kind === 'fixed') {
    const { kind: _kind, ...input } = item;
    return run(() => step('itemSaved', updateFixedUseCase(deps, editing.id, input)));
  }
  const { kind: _kind, ...input } = item;
  // janela gravada que não é um dos três períodos não aparece no formulário: não a apague em silêncio
  const old = items.records.find((a) => a.id === editing.id);
  const keep = old?.window != null && periodOf(old.window) === null && input.window === null;
  const patch = keep ? { ...input, window: old.window, windowStrict: old.windowStrict } : input;
  return run(() => step('itemSaved', updateActivityUseCase(deps, editing.id, patch)));
}

export async function removeItem(item: ItemRef, clock: Clock = systemClock, open: typeof appDb = appDb): Promise<Result<void, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  const deps = { db: db.value, clock };
  const before = await loadManageState(db.value);
  if (!before.ok) return before;
  const useCase = item.kind === 'fixed' ? removeFixedUseCase(deps, item.id) : removeActivityUseCase(deps, item.id);
  return run(() => step('itemRemoved', useCase, before.value));
}

/** Por que não removeu; a UI traduz. */
export type RemoveProblem = 'read-only' | 'full' | 'gone' | 'frozen' | 'failed';

export function removeProblem(error: DataError | undefined): RemoveProblem {
  if (error?.code === 'READ_ONLY') return 'read-only';
  if (error?.code === 'STORAGE_FULL') return 'full';
  return error?.code === 'NOT_FOUND' ? 'gone' : 'failed';
}

/** "Só esta ocorrência" de um fixo (RN-60, RN-65): `date` é o dia do bloco tocado. */
export async function removeOccurrence(
  fixedId: Id,
  date: DateStr,
  clock: Clock = systemClock,
  open: typeof appDb = appDb,
): Promise<'removed' | RemoveProblem> {
  const db = await open();
  if (!db.ok) return removeProblem(db.error);
  try {
    await step('itemRemoved', removeFixedOccurrenceUseCase({ db: db.value, clock }, fixedId, date));
    return 'removed';
  } catch (e) {
    if (!(e instanceof WeekUseCaseError)) return 'failed';
    if (e.code === 'WEEK_FROZEN') return 'frozen';
    return e.code === 'NO_CHANGE' || e.code === 'INVALID_INPUT' ? 'gone' : removeProblem(e.error);
  }
}

/** O rascunho do item `ref`; a metade de um par noturno leva ao item inteiro. */
export function findDraft(items: Items, ref: ItemRef): Draft | undefined {
  if (ref.kind === 'activity') return items.activities.find((d) => d.key === ref.id);
  const first = fixedGroup(items.context.fixed, ref.id)[0];
  return items.fixed.find((d) => d.key === first?.id);
}

// Passagem entre a lista e o formulário: só em memória (o hash não leva dado, SEC-01).
/** `from`: a tela de onde se abriu a edição, para voltar a ela. */
export type EditTarget = ItemRef & { readonly from?: 'semana' | 'dia' };
let editTarget: EditTarget | null = null;
let notice: 'saved' | null = null;

// "Adicionar aqui" (T-043): o formulário novo abre com o dia e o horário da lacuna. Vale uma vez.
let prefill: Prefill | null = null;
export const setNewPrefill = (value: Prefill): void => void (prefill = value);
export const takeNewPrefill = (): Prefill | null => {
  const value = prefill;
  prefill = null;
  return value;
};

export const setEditTarget = (item: EditTarget): void => void (editTarget = item);
export const getEditTarget = (): EditTarget | null => editTarget;
/** `toFit`: nome da atividade que ainda falta encaixar; só a Semana o lê, para dizer o próximo passo (T-068, G1). */
let savedToFit: string | null = null;
export const setSavedNotice = (toFit: string | null = null): void => {
  notice = 'saved';
  savedToFit = toFit;
};
export function takeSavedToFit(): string | null {
  const current = savedToFit;
  savedToFit = null;
  return current;
}
export function takeNotice(): 'saved' | null {
  const current = notice;
  notice = null;
  return current;
}
