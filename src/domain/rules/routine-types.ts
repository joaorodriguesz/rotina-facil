// Regras puras dos tipos de rotina (T-019; RN-12, RN-40, RN-41, RN-42, D-19, D-48, DATA_MODEL `types`, I-06, I-12).
// Sem DOM, relógio nem armazenamento: o carimbo e os IDs chegam prontos. Erros são `DataError` (só códigos e caminhos).
import { INITIAL_TYPE_PRESETS, isColorId, isIconId } from '../model/type-catalog';
import type { ColorId, IconId } from '../model/type-catalog';
import type { DataError, FieldIssue } from '../model/data-error';
import type { Activity, FixedItem, Id, RoutineType, Task, TimeWindow, Timestamp } from '../model/types';
import { LIMITS } from '../limits';
import { err, ok } from '../result';
import type { Result } from '../result';
import { textProblem } from '../text';
import { checkGridTime } from '../time/grid';

/** No máximo 4 janelas por tipo (DATA_MODEL `types.windows`). */
export const WINDOWS_PER_TYPE_MAX = 4;

/** Nomes iniciais (RN-40), na ordem de `INITIAL_TYPE_PRESETS`. São dado editável da pessoa, não texto fixo da interface. */
const INITIAL_NAMES = { work: 'Trabalho', study: 'Estudos', training: 'Treino', personal: 'Pessoal', other: 'Outros' } as const;

/** Janelas padrão por tipo inicial (RN-12): Trabalho sem janela; Outros 06:00-22:00. Minutos do dia. */
const INITIAL_WINDOWS: Readonly<Record<keyof typeof INITIAL_NAMES, readonly TimeWindow[]>> = {
  work: [],
  study: [
    { start: 480, end: 720 },
    { start: 1140, end: 1320 },
  ],
  training: [
    { start: 360, end: 540 },
    { start: 1020, end: 1260 },
  ],
  personal: [{ start: 720, end: 1320 }],
  other: [{ start: 360, end: 1320 }],
};

/** Quantidade de tipos criados na primeira abertura. */
export const INITIAL_TYPE_COUNT = INITIAL_TYPE_PRESETS.length;

/**
 * Os cinco tipos iniciais (RN-40) com cor e ícone do catálogo (D-34), janelas padrão (RN-12) e "Outros" como o único `isDefault`.
 * `ids` são os IDs já reservados pelo contador (um por tipo, na ordem do catálogo).
 */
export function buildInitialTypes(ids: readonly Id[], now: Timestamp): readonly RoutineType[] {
  if (ids.length !== INITIAL_TYPE_PRESETS.length) throw new RangeError('buildInitialTypes: um ID por tipo inicial');
  return INITIAL_TYPE_PRESETS.map((preset, i) => ({
    id: ids[i]!,
    name: INITIAL_NAMES[preset.key],
    colorId: preset.colorId,
    iconId: preset.iconId,
    isDefault: preset.key === 'other',
    windows: INITIAL_WINDOWS[preset.key].map((w) => ({ ...w })),
    createdAt: now,
    updatedAt: now,
  }));
}

const invalid = (issues: readonly FieldIssue[]): DataError => ({ code: 'INVALID_RECORD', store: 'types', issues });

/** Chave de comparação do nome: sem diferenciar maiúsculas nem caracteres invisíveis (RN-41, I-06). */
export function typeNameKey(name: string): string {
  return name
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFC')
    .toLowerCase();
}

/** Nome válido (1..30 pontos de código, D-48; NFC, aparado, sem controle) e único entre `others` sem diferenciar caixa (RN-41). */
export function checkTypeName(name: string, others: readonly RoutineType[]): Result<string, DataError> {
  const problem = textProblem(name, 1, LIMITS.typeNameMax);
  if (problem !== null) return err(invalid([{ code: problem, path: 'name' }]));
  const key = typeNameKey(name);
  if (others.some((t) => typeNameKey(t.name) === key)) return err({ code: 'DUPLICATE_NAME', store: 'types' });
  return ok(name);
}

/** Janelas editáveis (RN-12): 0..4, `start` < `end` na grade de 15, em ordem e sem sobrepor (encostar vale). */
export function checkTypeWindows(windows: readonly TimeWindow[]): Result<readonly TimeWindow[], DataError> {
  const issues: FieldIssue[] = [];
  if (windows.length > WINDOWS_PER_TYPE_MAX) issues.push({ code: 'OUT_OF_RANGE', path: 'windows' });
  windows.forEach((w, i) => {
    const path = `windows[${i}]`;
    const start = checkGridTime(w.start, 'start');
    const end = checkGridTime(w.end, 'end');
    if (!start.ok) issues.push({ code: start.error === 'NOT_IN_GRID' ? 'NOT_IN_GRID' : 'OUT_OF_RANGE', path: `${path}.start` });
    if (!end.ok) issues.push({ code: end.error === 'NOT_IN_GRID' ? 'NOT_IN_GRID' : 'OUT_OF_RANGE', path: `${path}.end` });
    if (start.ok && end.ok && w.start >= w.end) issues.push({ code: 'BAD_WINDOWS', path });
    const prev = windows[i - 1];
    if (prev !== undefined && w.start < prev.end) issues.push({ code: 'BAD_WINDOWS', path });
  });
  return issues.length > 0 ? err(invalid(issues)) : ok(windows.map((w) => ({ start: w.start, end: w.end })));
}

function checkAppearance(colorId: unknown, iconId: unknown): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (!isColorId(colorId)) issues.push({ code: 'INVALID_ENUM', path: 'colorId' });
  if (!isIconId(iconId)) issues.push({ code: 'INVALID_ENUM', path: 'iconId' });
  return issues;
}

export interface NewTypeInput {
  readonly name: string;
  readonly colorId: ColorId;
  readonly iconId: IconId;
  /** Sem janela por padrão: tipo criado pela pessoa só tem janela se ela definir. */
  readonly windows?: readonly TimeWindow[];
}

/** Cria um tipo da pessoa (nunca `isDefault`). Recusa o 11º tipo com `LIMIT_REACHED` (RN-41, I-07). */
export function createRoutineType(existing: readonly RoutineType[], input: NewTypeInput, id: Id, now: Timestamp): Result<RoutineType, DataError> {
  if (existing.length + 1 > LIMITS.typesMax) {
    return err({ code: 'LIMIT_REACHED', store: 'types', details: { count: existing.length, max: LIMITS.typesMax } });
  }
  const name = checkTypeName(input.name, existing);
  if (!name.ok) return name;
  const appearance = checkAppearance(input.colorId, input.iconId);
  if (appearance.length > 0) return err(invalid(appearance));
  const windows = checkTypeWindows(input.windows ?? []);
  if (!windows.ok) return windows;
  return ok({
    id,
    name: name.value,
    colorId: input.colorId,
    iconId: input.iconId,
    isDefault: false,
    windows: windows.value,
    createdAt: now,
    updatedAt: now,
  });
}

export interface TypePatch {
  readonly name?: string;
  readonly colorId?: ColorId;
  readonly iconId?: IconId;
  readonly windows?: readonly TimeWindow[];
}

const sameWindows = (a: readonly TimeWindow[], b: readonly TimeWindow[]): boolean =>
  a.length === b.length && a.every((w, i) => w.start === b[i]!.start && w.end === b[i]!.end);

/**
 * Renomeia, recolore, troca o ícone e/ou edita as janelas (RN-41, RN-12). Só o que muda mexe em `updatedAt`;
 * patch sem mudança devolve o registro como está. "Outros" pode ser editado (só não pode ser removido, RN-42).
 */
export function updateRoutineType(existing: readonly RoutineType[], id: Id, patch: TypePatch, now: Timestamp): Result<RoutineType, DataError> {
  const current = existing.find((t) => t.id === id);
  if (current === undefined) return err({ code: 'NOT_FOUND', store: 'types', key: id });
  let name = current.name;
  if (patch.name !== undefined && patch.name !== current.name) {
    const checked = checkTypeName(patch.name, existing.filter((t) => t.id !== id));
    if (!checked.ok) return checked;
    name = checked.value;
  }
  const colorId = patch.colorId ?? current.colorId;
  const iconId = patch.iconId ?? current.iconId;
  const appearance = checkAppearance(colorId, iconId);
  if (appearance.length > 0) return err(invalid(appearance));
  let windows = current.windows;
  if (patch.windows !== undefined && !sameWindows(patch.windows, current.windows)) {
    const checked = checkTypeWindows(patch.windows);
    if (!checked.ok) return checked;
    windows = checked.value;
  }
  const unchanged = name === current.name && colorId === current.colorId && iconId === current.iconId && windows === current.windows;
  return ok(unchanged ? current : { ...current, name, colorId, iconId, windows, updatedAt: now });
}

/** Valida a remoção de um tipo e do seu destino (RN-42). `inUse` = há fixo ou atividade (ou outro item) com este tipo. */
export function checkTypeRemoval(
  existing: readonly RoutineType[],
  id: Id,
  destinationId: Id | undefined,
  inUse: boolean,
): Result<{ readonly removed: RoutineType; readonly destination: RoutineType | null }, DataError> {
  const removed = existing.find((t) => t.id === id);
  if (removed === undefined) return err({ code: 'NOT_FOUND', store: 'types', key: id });
  if (removed.isDefault) return err({ code: 'DEFAULT_TYPE_PROTECTED', store: 'types', key: id });
  if (destinationId === undefined) {
    return inUse ? err({ code: 'DESTINATION_REQUIRED', store: 'types', key: id }) : ok({ removed, destination: null });
  }
  const destination = existing.find((t) => t.id === destinationId);
  if (destination === undefined || destination.id === id) return err({ code: 'DESTINATION_INVALID', store: 'types', key: id });
  return ok({ removed, destination });
}

/**
 * Reatribui o `typeId` dos itens de `from` para `to` (fixos, atividades e tarefas; tarefa sem tipo, `typeId` nulo, não é tocada).
 * Só os afetados mudam; ganham `updatedAt = max(now, updatedAt anterior)`, para não violar I-13 se o relógio do aparelho voltou
 * (reatribuir é edição do item). Os demais voltam idênticos. Ponto de extensão: cópias congeladas das semanas (T-029, D-49,
 * que NÃO tocam `updatedAt`). Itens da subrotina: `rules/subroutine.ts` (T-050).
 */
export function reassignType<T extends FixedItem | Activity | Task>(items: readonly T[], from: Id, to: Id, now: Timestamp): readonly T[] {
  return items.map((item) => (item.typeId === from ? { ...item, typeId: to, updatedAt: Math.max(now, item.updatedAt) } : item));
}
