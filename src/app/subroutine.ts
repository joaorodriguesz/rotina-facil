// Subrotina para as telas (T-051; RF-25, RN-77, RN-78): leitura por tipo, resumos, validação do texto e desfazer.
// As mensagens saem como códigos; a UI traduz.
import { codePointLength, LIMITS } from '../domain/limits';
import type { DataError } from '../domain/model/data-error';
import type { ChecklistItem, Id } from '../domain/model/types';
import { itemsOfType } from '../domain/rules/subroutine';
import { ok } from '../domain/result';
import type { Result } from '../domain/result';
import { textProblem } from '../domain/text';
import { hasVisibleChar } from '../interpreter/apply-answers';
import { systemClock, type Clock } from '../platform/clock';
import { recordStep, type StepKind } from './history';
import { appDb, cleanTitle } from './review';
import { createStore } from './store';
import type { UseCase } from './use-case';
import {
  addSubroutineItemUseCase,
  loadSubroutine,
  removeSubroutineItemUseCase,
  reorderSubroutineItemUseCase,
  setSubroutineItemDoneUseCase,
  SubroutineUseCaseError,
  uncheckAllSubroutineUseCase,
  updateSubroutineItemUseCase,
  type SubroutineDeps,
} from './usecases/subroutine-use-cases';
import type { UndoStep } from './week-adjust';

export const ITEMS_MAX = LIMITS.checklistItemsPerTypeMax;
export const ITEM_TEXT_MAX = LIMITS.checklistTextMax;

export type ItemProblem = 'text-empty' | 'text-too-long' | 'text-chars' | 'limit' | 'type-gone' | 'gone' | 'read-only' | 'full' | 'failed';

export type ItemOutcome = { readonly ok: true; readonly undo: UndoStep } | { readonly ok: false; readonly problem: ItemProblem };

export interface SubroutineOptions {
  readonly clock?: Clock;
  readonly open?: typeof appDb;
}

export interface Progress {
  readonly pending: number;
  readonly total: number;
}

/** A lista de um tipo, na ordem da pessoa. */
export async function loadTypeItems(typeId: Id, { open = appDb }: SubroutineOptions = {}): Promise<Result<readonly ChecklistItem[], DataError>> {
  const db = await open();
  if (!db.ok) return db;
  const all = await loadSubroutine(db.value);
  return all.ok ? ok(itemsOfType(all.value, typeId)) : all;
}

/** Pendentes e total por tipo; tipo sem item não aparece no mapa. */
export async function loadProgress({ open = appDb }: SubroutineOptions = {}): Promise<Result<ReadonlyMap<Id, Progress>, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  const all = await loadSubroutine(db.value);
  if (!all.ok) return all;
  const map = new Map<Id, Progress>();
  for (const item of all.value) {
    const current = map.get(item.typeId) ?? { pending: 0, total: 0 };
    map.set(item.typeId, { pending: current.pending + (item.done ? 0 : 1), total: current.total + 1 });
  }
  return ok(map);
}

export function itemTextProblem(raw: string): ItemProblem | null {
  const text = cleanTitle(raw);
  if (!hasVisibleChar(text)) return 'text-empty';
  if (codePointLength(text) > ITEM_TEXT_MAX) return 'text-too-long';
  return textProblem(text, 1, ITEM_TEXT_MAX) === null ? null : 'text-chars';
}

function failure(e: unknown): ItemOutcome {
  if (!(e instanceof SubroutineUseCaseError)) return { ok: false, problem: 'failed' };
  if (e.code === 'LIMIT') return { ok: false, problem: 'limit' };
  if (e.code === 'TYPE_NOT_FOUND') return { ok: false, problem: 'type-gone' };
  if (e.code === 'NOT_FOUND') return { ok: false, problem: 'gone' };
  if (e.error?.code === 'READ_ONLY') return { ok: false, problem: 'read-only' };
  if (e.error?.code === 'STORAGE_FULL') return { ok: false, problem: 'full' };
  return { ok: false, problem: 'failed' };
}

async function execute(
  kind: StepKind,
  make: (deps: SubroutineDeps) => UseCase<readonly ChecklistItem[]>,
  { clock = systemClock, open = appDb }: SubroutineOptions,
): Promise<ItemOutcome> {
  try {
    const db = await open();
    if (!db.ok) return failure(new SubroutineUseCaseError('STORAGE', db.error));
    const store = createStore<readonly ChecklistItem[]>([]);
    const { inverse } = await store.execute(make({ db: db.value, clock }));
    const undo: UndoStep = () =>
      store.execute(inverse).then(
        () => 'undone' as const,
        () => 'NO_CHANGE' as const, // qualquer recusa: a tela diz que não conseguiu desfazer
      );
    recordStep(kind, undo);
    return { ok: true, undo };
  } catch (e) {
    return failure(e);
  }
}

export async function addItem(typeId: Id, text: string, options: SubroutineOptions = {}): Promise<ItemOutcome> {
  const problem = itemTextProblem(text);
  if (problem !== null) return { ok: false, problem };
  return execute('stepAdded', (deps) => addSubroutineItemUseCase(deps, typeId, cleanTitle(text)), options);
}

export async function editItem(id: Id, text: string, options: SubroutineOptions = {}): Promise<ItemOutcome> {
  const problem = itemTextProblem(text);
  if (problem !== null) return { ok: false, problem };
  return execute('stepSaved', (deps) => updateSubroutineItemUseCase(deps, id, cleanTitle(text)), options);
}

export const setItemDone = (id: Id, done: boolean, options: SubroutineOptions = {}): Promise<ItemOutcome> =>
  execute(done ? 'stepChecked' : 'stepUnchecked', (deps) => setSubroutineItemDoneUseCase(deps, id, done), options);

export const removeItem = (id: Id, options: SubroutineOptions = {}): Promise<ItemOutcome> =>
  execute('stepRemoved', (deps) => removeSubroutineItemUseCase(deps, id), options);

/** `to`: posição de destino na lista do tipo, a partir de 0. */
export const moveItem = (id: Id, to: number, options: SubroutineOptions = {}): Promise<ItemOutcome> =>
  execute('stepMoved', (deps) => reorderSubroutineItemUseCase(deps, id, to), options);

export const uncheckAll = (typeId: Id, options: SubroutineOptions = {}): Promise<ItemOutcome> =>
  execute('stepsUnchecked', (deps) => uncheckAllSubroutineUseCase(deps, typeId), options);

// Qual lista abrir: só em memória (o hash não leva dado, SEC-01).
let target: Id | null = null;
export const setSubroutineTarget = (typeId: Id): void => void (target = typeId);
export const getSubroutineTarget = (): Id | null => target;
