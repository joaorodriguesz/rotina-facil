// Subrotina (T-050; RF-25, RN-77, RN-78, RN-83, RN-84, RF-17). Tela 21 (T-051). Cada ação é UMA transação e devolve o
// inverso: ele repõe só os registros que o passo mudou e recusa (`SubroutineUseCaseError` 'CHANGED') se eles mudaram depois
// ou se a reposição quebraria o limite, a ordem (I-08) ou a referência ao tipo (I-02).
// Estado `S` = todos os itens, de todos os tipos; a lista de um tipo sai de `itemsOfType`. Não conta como ajuste (D-25).
import type { UseCase } from '../use-case';
import { LIMITS } from '../../domain/limits';
import type { DataError } from '../../domain/model/data-error';
import type { ChecklistItem, Id } from '../../domain/model/types';
import { checkItemRoom, checkItemText, itemsOfType } from '../../domain/rules/subroutine';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { hasVisibleChar } from '../../interpreter/apply-answers';
import { runTransaction } from '../../persistence/db';
import type { DataDb, Tx } from '../../persistence/db';
import { requireType } from '../../persistence/repositories/shared';
import { STORE } from '../../persistence/storage-keys';
import type { Clock } from '../../platform/clock';

export interface SubroutineDeps {
  readonly db: DataDb;
  readonly clock: Clock;
}

export type SubroutineErrorCode = 'NOT_FOUND' | 'TYPE_NOT_FOUND' | 'INVALID' | 'LIMIT' | 'CHANGED' | 'STORAGE';

/** `error` traz o detalhe sem o texto do item: em 'INVALID', `issues[].path` diz o campo; em 'LIMIT', `details`. */
export class SubroutineUseCaseError extends Error {
  readonly code: SubroutineErrorCode;
  readonly error: DataError | undefined;
  constructor(code: SubroutineErrorCode, error?: DataError) {
    super(code);
    this.name = 'SubroutineUseCaseError';
    this.code = code;
    this.error = error;
  }
}

interface Change {
  readonly id: Id;
  readonly before: ChecklistItem | null;
  readonly after: ChecklistItem | null;
}

type Items = readonly ChecklistItem[];
type Plan = (items: Items, tx: Tx) => Promise<Result<readonly Change[], DataError>>;

const STORES = [STORE.subroutineItems, STORE.types] as const;

const sorted = (items: Items): Items => [...items].sort((a, b) => a.typeId - b.typeId || a.position - b.position || a.id - b.id);

/** Todos os itens, por tipo e posição (leitura). */
export function loadSubroutine(db: DataDb): Promise<Result<Items, DataError>> {
  return runTransaction(db, [STORE.subroutineItems], 'readonly', async (tx) => {
    const all = await tx.getAll(STORE.subroutineItems);
    return all.ok ? ok(sorted(all.value)) : all;
  });
}

/** Lê todos, aplica `plan` e grava só o que mudou, numa transação. */
async function commit(deps: SubroutineDeps, plan: Plan): Promise<{ items: Items; changes: readonly Change[] }> {
  let refused: SubroutineUseCaseError | undefined;
  let changes: readonly Change[] = [];
  const done = await runTransaction(deps.db, STORES, 'readwrite', async (tx) => {
    const all = await tx.getAll(STORE.subroutineItems);
    if (!all.ok) return all;
    let planned: Result<readonly Change[], DataError>;
    try {
      planned = await plan(all.value, tx);
    } catch (e) {
      if (!(e instanceof SubroutineUseCaseError)) throw e;
      refused = e;
      return err({ code: 'TRANSACTION_FAILED' });
    }
    if (!planned.ok) return planned;
    const applied: Change[] = [];
    for (const c of planned.value) {
      if (c.after === null) {
        const deleted = await tx.delete(STORE.subroutineItems, c.id);
        if (!deleted.ok) return deleted;
        applied.push(c);
      } else {
        const written = await tx.put(STORE.subroutineItems, c.after);
        if (!written.ok) return written;
        applied.push({ ...c, after: written.value }); // como o banco guarda: o inverso compara com isto
      }
    }
    changes = applied;
    const after = await tx.getAll(STORE.subroutineItems);
    return after.ok ? ok(sorted(after.value)) : after;
  });
  if (refused !== undefined) throw refused;
  if (!done.ok) throw new SubroutineUseCaseError('STORAGE', done.error);
  return { items: done.value, changes };
}

const same = (a: ChecklistItem | null, b: ChecklistItem | null): boolean => JSON.stringify(a) === JSON.stringify(b);

/** As listas que a reposição deixaria: até 30 por tipo, posições 1..n e tipo ainda existente. */
async function canRestore(items: Items, changes: readonly Change[], tx: Tx): Promise<Result<true, DataError>> {
  const next = new Map(items.map((i) => [i.id, i]));
  for (const c of changes) {
    if (c.after === null) next.delete(c.id);
    else next.set(c.id, c.after);
  }
  for (const typeId of new Set(changes.flatMap((c) => [c.before, c.after].flatMap((i) => (i === null ? [] : [i.typeId]))))) {
    const list = itemsOfType([...next.values()], typeId);
    const type = await tx.get(STORE.types, typeId);
    if (!type.ok) return type;
    const broken = list.some((i, at) => i.position !== at + 1);
    if ((type.value === null && list.length > 0) || broken || list.length > LIMITS.checklistItemsPerTypeMax) throw new SubroutineUseCaseError('CHANGED');
  }
  return ok(true);
}

function restore(deps: SubroutineDeps, box: { changes: readonly Change[] | null }): UseCase<Items> {
  const back: { changes: readonly Change[] | null } = { changes: null };
  return {
    name: 'subroutine.restore',
    adjustDelta: 0,
    async run() {
      const source = box.changes;
      if (source === null) throw new SubroutineUseCaseError('CHANGED'); // o passo não rodou: não há o que repor
      const done = await commit(deps, async (items, tx) => {
        const out: Change[] = [];
        for (const c of source) {
          if (!same(items.find((i) => i.id === c.id) ?? null, c.after)) throw new SubroutineUseCaseError('CHANGED');
          out.push({ id: c.id, before: c.after, after: c.before });
        }
        const allowed = await canRestore(items, out, tx);
        return allowed.ok ? ok(out) : allowed;
      });
      back.changes = done.changes;
      return done.items;
    },
    inverse: () => restore(deps, back),
  };
}

function useCase(deps: SubroutineDeps, name: string, plan: Plan): UseCase<Items> {
  const box: { changes: readonly Change[] | null } = { changes: null };
  return {
    name,
    adjustDelta: 0,
    async run() {
      const done = await commit(deps, plan);
      box.changes = done.changes;
      return done.items;
    },
    inverse: () => restore(deps, box),
  };
}

const found = (items: Items, id: Id): ChecklistItem => {
  const item = items.find((i) => i.id === id);
  if (item === undefined) throw new SubroutineUseCaseError('NOT_FOUND');
  return item;
};

function validText(raw: string): string {
  const checked = checkItemText(raw);
  if (!checked.ok) throw new SubroutineUseCaseError('INVALID', checked.error);
  if (!hasVisibleChar(checked.value)) {
    throw new SubroutineUseCaseError('INVALID', { code: 'INVALID_RECORD', issues: [{ code: 'OUT_OF_RANGE', path: 'text' }] });
  }
  return checked.value;
}

const update = (before: ChecklistItem, patch: Partial<ChecklistItem>, deps: SubroutineDeps): Change => ({
  id: before.id,
  before,
  after: { ...before, ...patch, updatedAt: Math.max(deps.clock.nowSeconds(), before.updatedAt) },
});

/** Deixa a lista de um tipo em 1..n na ordem dada (I-08); só o que muda de posição entra no passo. */
const renumber = (list: Items, deps: SubroutineDeps): readonly Change[] =>
  list.flatMap((i, at) => (i.position === at + 1 ? [] : [update(i, { position: at + 1 }, deps)]));

/** Adiciona ao fim da lista do tipo; o 31º é recusado (RN-77). */
export const addSubroutineItemUseCase = (deps: SubroutineDeps, typeId: Id, text: string): UseCase<Items> =>
  useCase(deps, 'subroutine.add', async (items, tx) => {
    const clean = validText(text);
    const type = await requireType(tx, typeId, STORE.subroutineItems);
    if (!type.ok) {
      if (type.error.issues?.[0]?.code === 'DANGLING_REF') throw new SubroutineUseCaseError('TYPE_NOT_FOUND', type.error);
      return type;
    }
    const room = checkItemRoom(items, typeId, 1);
    if (!room.ok) throw new SubroutineUseCaseError('LIMIT', room.error);
    const list = itemsOfType(items, typeId);
    const id = await tx.nextId('subroutineItem');
    if (!id.ok) return id;
    const now = deps.clock.nowSeconds();
    const item: ChecklistItem = { id: id.value, typeId, text: clean, position: list.length + 1, done: false, createdAt: now, updatedAt: now };
    return ok([...renumber(list, deps), { id: item.id, before: null, after: item }]);
  });

export const updateSubroutineItemUseCase = (deps: SubroutineDeps, id: Id, text: string): UseCase<Items> =>
  useCase(deps, 'subroutine.update', async (items) => {
    const clean = validText(text);
    const before = found(items, id);
    return ok(before.text === clean ? [] : [update(before, { text: clean }, deps)]);
  });

/** Marcar e desmarcar são livres (RN-78). */
export const setSubroutineItemDoneUseCase = (deps: SubroutineDeps, id: Id, done: boolean): UseCase<Items> =>
  useCase(deps, 'subroutine.setDone', async (items) => {
    const before = found(items, id);
    return ok(before.done === done ? [] : [update(before, { done }, deps)]);
  });

/** "Desmarcar todos" do tipo (RN-78): um passo só; quem confirma é a tela. */
export const uncheckAllSubroutineUseCase = (deps: SubroutineDeps, typeId: Id): UseCase<Items> =>
  useCase(deps, 'subroutine.uncheckAll', async (items) =>
    ok(itemsOfType(items, typeId).flatMap((i) => (i.done ? [update(i, { done: false }, deps)] : []))),
  );

export const removeSubroutineItemUseCase = (deps: SubroutineDeps, id: Id): UseCase<Items> =>
  useCase(deps, 'subroutine.remove', async (items) => {
    const before = found(items, id);
    const rest = itemsOfType(items, before.typeId).filter((i) => i.id !== id);
    return ok([{ id, before, after: null }, ...renumber(rest, deps)]);
  });

/** Subir (-1) ou descer (1) na lista do tipo; na ponta não muda nada. */
export const reorderSubroutineItemUseCase = (deps: SubroutineDeps, id: Id, direction: -1 | 1): UseCase<Items> =>
  useCase(deps, 'subroutine.reorder', async (items) => {
    const item = found(items, id);
    const list = itemsOfType(items, item.typeId);
    const from = list.findIndex((i) => i.id === id);
    const to = from + direction;
    if (to < 0 || to >= list.length) return ok([]);
    const next = [...list];
    next[from] = list[to]!;
    next[to] = item;
    return ok(renumber(next, deps));
  });
