// Tela Tipos (T-036; RF-12, RN-12, RN-40..43, D-34, D-49). Carrega, valida o formulário e chama os casos de uso de T-019:
// as regras de nome, limite, janelas e remoção são as do domínio. Mensagens saem como códigos (a UI traduz).
import { LIMITS } from '../domain/limits';
import type { DataError } from '../domain/model/data-error';
import { COLOR_IDS, TYPE_ICON_IDS, type ColorId, type IconId } from '../domain/model/type-catalog';
import type { Id, RoutineType, TimeWindow } from '../domain/model/types';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { checkTypeName, checkTypeWindows, WINDOWS_PER_TYPE_MAX } from '../domain/rules/routine-types';
import { hasVisibleChar } from '../interpreter/apply-answers';
import { loadTypesState, loadTypesUsage, seedInitialTypes, type TypesState } from '../persistence/repositories/types-repository';
import type { DataDb } from '../persistence/db';
import { systemClock, type Clock } from '../platform/clock';
import { recordStep, type StepKind } from './history';
import { appDb, cleanTitle } from './review';
import { createStore } from './store';
import { createTypeUseCase, removeTypeUseCase, TypeUseCaseError, updateTypeUseCase } from './usecases/types-use-cases';
import type { UseCase } from './use-case';

export { COLOR_IDS, TYPE_ICON_IDS };
export const TYPES_MAX = LIMITS.typesMax;
export const TYPE_NAME_MAX = LIMITS.typeNameMax;
export const WINDOWS_MAX = WINDOWS_PER_TYPE_MAX;

export interface Types {
  readonly state: TypesState;
  /** Tipos em uso: removê-los exige destino. */
  readonly used: ReadonlySet<Id>;
}

export interface WindowDraft {
  readonly start: number | null;
  readonly end: number | null;
}

export interface TypeDraft {
  readonly name: string;
  readonly colorId: ColorId;
  readonly iconId: IconId;
  readonly windows: readonly WindowDraft[];
}

export type NameError = 'name-empty' | 'name-too-long' | 'name-chars' | 'name-taken';
export type WindowError = 'window-empty' | 'window-order' | 'window-overlap';

export interface TypeDraftErrors {
  readonly name: NameError | null;
  /** Um por linha do rascunho, na mesma ordem. */
  readonly windows: readonly (WindowError | null)[];
}

export const newTypeDraft = (): TypeDraft => ({ name: '', colorId: 'slate', iconId: 'shapes', windows: [] });
export const typeDraft = ({ name, colorId, iconId, windows }: RoutineType): TypeDraft => ({ name, colorId, iconId, windows });

function nameError(name: string, others: readonly RoutineType[]): NameError | null {
  const clean = cleanTitle(name);
  if (!hasVisibleChar(clean)) return 'name-empty';
  const checked = checkTypeName(clean, others);
  if (checked.ok) return null;
  if (checked.error.code === 'DUPLICATE_NAME') return 'name-taken';
  return checked.error.issues?.[0]?.code === 'OUT_OF_RANGE' ? 'name-too-long' : 'name-chars';
}

/** As janelas completas, na ordem do início (a pessoa pode digitá-las em qualquer ordem), com a linha de origem. */
function complete(windows: readonly WindowDraft[]): readonly (TimeWindow & { readonly row: number })[] {
  return windows
    .flatMap(({ start, end }, row) => (start === null || end === null ? [] : [{ start, end, row }]))
    .sort((a, b) => a.start - b.start);
}

function windowErrors(windows: readonly WindowDraft[]): readonly (WindowError | null)[] {
  const errors = windows.map(({ start, end }): WindowError | null => {
    if (start === null || end === null) return 'window-empty';
    return start >= end ? 'window-order' : null;
  });
  const valid = complete(windows).filter((w) => errors[w.row] === null);
  const checked = checkTypeWindows(valid);
  if (!checked.ok) {
    for (const issue of checked.error.issues ?? []) {
      const index = /^windows\[(\d+)\]$/.exec(issue.path)?.[1];
      if (index !== undefined) errors[valid[Number(index)]!.row] = 'window-overlap';
    }
  }
  return errors;
}

/** `editing` nulo = tipo novo. */
export function typeDraftErrors(draft: TypeDraft, types: readonly RoutineType[], editing: Id | null): TypeDraftErrors {
  return {
    name: nameError(draft.name, types.filter((t) => t.id !== editing)),
    windows: windowErrors(draft.windows),
  };
}

/** Lê os tipos; na primeira abertura grava os cinco iniciais (I-12). */
export async function loadTypes(clock: Clock = systemClock, open: typeof appDb = appDb): Promise<Result<Types, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  const seeded = await seedInitialTypes(db.value, clock.nowSeconds());
  // aba somente leitura (RN-75): não grava os iniciais, só mostra o que há
  if (!seeded.ok && seeded.error.code !== 'READ_ONLY') return seeded;
  return loadTypesUsage(db.value);
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Lembretes (Configurações) não são passo e o desfazer os preserva; a limpeza de tarefas só apaga, e o desfazer não recria
 * tarefa. Nenhum dos dois é conflito.
 */
function changedSince(after: TypesState, current: TypesState): boolean {
  return (
    !same(after.types, current.types) ||
    !same(after.fixed, current.fixed) ||
    !same(after.activities, current.activities) ||
    !same(after.subroutine, current.subroutine) ||
    current.tasks.some((task) => !same(task, after.tasks.find((x) => x.id === task.id)))
  );
}

/** Executa o passo e o põe no desfazer da sessão (T-082). */
async function run(kind: StepKind, db: DataDb, useCase: UseCase<TypesState>): Promise<Result<void, DataError>> {
  // o `before` do desfazer é o do banco, não o que a tela carregou
  const before = await loadTypesState(db);
  if (!before.ok) return before;
  try {
    const store = createStore(before.value);
    const { inverse } = await store.execute(useCase);
    const after = store.getState();
    recordStep(kind, async () => {
      // o inverso regrava o cadastro: só age se o que ele regravaria não mudou desde o passo
      const current = await loadTypesState(db);
      if (!current.ok) return 'DATA_ERROR';
      if (changedSince(after, current.value)) return 'UNDO_CONFLICT';
      return store.execute(inverse).then(
        () => 'undone' as const,
        () => 'NO_CHANGE' as const,
      );
    });
    return ok(undefined);
  } catch (e) {
    if (e instanceof TypeUseCaseError) return err(e.error);
    throw e;
  }
}

/** Só chame com `typeDraftErrors` vazio. `editing` nulo cria. */
export async function saveType(
  _types: Types,
  editing: Id | null,
  draft: TypeDraft,
  clock: Clock = systemClock,
  open: typeof appDb = appDb,
): Promise<Result<void, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  const deps = { db: db.value, clock };
  const input = {
    name: cleanTitle(draft.name),
    colorId: draft.colorId,
    iconId: draft.iconId,
    windows: complete(draft.windows).map(({ start, end }) => ({ start, end })),
  };
  return run('typeSaved', db.value, editing === null ? createTypeUseCase(deps, input) : updateTypeUseCase(deps, editing, input));
}

export async function removeType(
  _types: Types,
  id: Id,
  destinationId: Id | null,
  clock: Clock = systemClock,
  open: typeof appDb = appDb,
): Promise<Result<void, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  return run('typeRemoved', db.value, removeTypeUseCase({ db: db.value, clock }, id, destinationId ?? undefined));
}

// Passagem entre a lista e o formulário: só em memória (o hash não leva dado, SEC-01).
let editTarget: Id | null = null;
let notice: 'saved' | 'removed' | null = null;

export const setTypeTarget = (id: Id): void => void (editTarget = id);
export const getTypeTarget = (): Id | null => editTarget;
export const setTypeNotice = (value: 'saved' | 'removed'): void => void (notice = value);
export function takeTypeNotice(): 'saved' | 'removed' | null {
  const current = notice;
  notice = null;
  return current;
}
