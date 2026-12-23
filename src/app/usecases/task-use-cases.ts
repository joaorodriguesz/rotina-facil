// Tarefas do dia (T-046; RF-15, RF-16, RN-50..54, RN-61). Cada ação é UMA transação e devolve o inverso (RF-17): o inverso
// repõe só os registros que o passo mudou e recusa (`TaskUseCaseError` 'CHANGED') se eles mudaram depois.
// A regra do horário sobre fixo (RN-51) é conferida antes, em `app/tasks.ts`, com os fixos da semana.
import type { UseCase } from '../use-case';
import { LIMITS } from '../../domain/limits';
import type { DataError } from '../../domain/model/data-error';
import type { Id, Task } from '../../domain/model/types';
import { nextPosition, tasksOfDay } from '../../domain/rules/tasks';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import type { DateStr } from '../../domain/time/calendar';
import { runTransaction } from '../../persistence/db';
import type { DataDb, Tx } from '../../persistence/db';
import { STORE } from '../../persistence/storage-keys';
import type { Clock } from '../../platform/clock';

export interface TaskDeps {
  readonly db: DataDb;
  readonly clock: Clock;
}

export type TaskErrorCode = 'NOT_FOUND' | 'LIMIT' | 'CHANGED' | 'STORAGE';

export class TaskUseCaseError extends Error {
  readonly code: TaskErrorCode;
  readonly error: DataError | undefined;
  constructor(code: TaskErrorCode, error?: DataError) {
    super(code);
    this.name = 'TaskUseCaseError';
    this.code = code;
    this.error = error;
  }
}

export interface TaskInput {
  readonly title: string;
  readonly date: DateStr;
  readonly start: number | null;
  readonly minutes: number | null;
}

interface Change {
  readonly id: Id;
  readonly before: Task | null;
  readonly after: Task | null;
}

export const loadTasks = (db: DataDb): Promise<Result<readonly Task[], DataError>> =>
  runTransaction(db, [STORE.tasks], 'readonly', (tx) => tx.getAll(STORE.tasks));

/** Lê todas, aplica `plan` e grava só o que mudou, numa transação. */
async function commit(
  deps: TaskDeps,
  plan: (tasks: readonly Task[], tx: Tx) => Promise<Result<readonly Change[], DataError>>,
): Promise<{ tasks: readonly Task[]; changes: readonly Change[] }> {
  let refused: TaskErrorCode | undefined;
  let changes: readonly Change[] = [];
  const done = await runTransaction(deps.db, [STORE.tasks, STORE.types], 'readwrite', async (tx) => {
    const all = await tx.getAll(STORE.tasks);
    if (!all.ok) return all;
    try {
      const planned = await plan(all.value, tx);
      if (!planned.ok) return planned;
      changes = planned.value;
    } catch (e) {
      if (!(e instanceof TaskUseCaseError)) throw e;
      refused = e.code;
      return err({ code: 'TRANSACTION_FAILED' });
    }
    const applied: Change[] = [];
    for (const c of changes) {
      if (c.after === null) {
        const deleted = await tx.delete(STORE.tasks, c.id);
        if (!deleted.ok) return deleted;
        applied.push(c);
      } else {
        const written = await tx.put(STORE.tasks, c.after);
        if (!written.ok) return written;
        applied.push({ ...c, after: written.value }); // como o banco guarda (ordem das chaves): o inverso compara com isto
      }
    }
    changes = applied;
    return tx.getAll(STORE.tasks);
  });
  if (refused !== undefined) throw new TaskUseCaseError(refused);
  if (!done.ok) throw new TaskUseCaseError('STORAGE', done.error);
  return { tasks: done.value, changes };
}

const same = (a: Task | null, b: Task | null): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * I-08: a tarefa que volta a uma posição já ocupada no dia (outra foi criada depois do passo) vai para o fim. Sem isto o
 * app guardaria, e exportaria, um arquivo que a própria importação recusa.
 */
function freePositions(tasks: readonly Task[], changes: readonly Change[]): readonly Change[] {
  const next = new Map(tasks.map((t) => [t.id, t]));
  for (const c of changes) {
    if (c.after === null) next.delete(c.id);
    else next.set(c.id, c.after);
  }
  return changes.map((c) => {
    const after = c.after;
    if (after === null || after.position === null) return c;
    const all = [...next.values()];
    if (!all.some((t) => t.id !== c.id && t.date === after.date && t.position === after.position)) return c;
    const moved = { ...after, position: nextPosition(all, after.date) };
    next.set(c.id, moved);
    return { ...c, after: moved };
  });
}

function restore(deps: TaskDeps, box: { changes: readonly Change[] | null }): UseCase<readonly Task[]> {
  const back: { changes: readonly Change[] | null } = { changes: null };
  return {
    name: 'tasks.restore',
    adjustDelta: 0,
    async run() {
      const source = box.changes;
      if (source === null) throw new TaskUseCaseError('CHANGED'); // o passo não rodou: não há o que repor
      const done = await commit(deps, async (tasks) => {
        const out: Change[] = [];
        for (const c of source) {
          if (!same(tasks.find((t) => t.id === c.id) ?? null, c.after)) throw new TaskUseCaseError('CHANGED');
          out.push({ id: c.id, before: c.after, after: c.before });
        }
        requireRoomAfter(tasks, out);
        return ok(freePositions(tasks, out));
      });
      back.changes = done.changes;
      return done.tasks;
    },
    inverse: () => restore(deps, back),
  };
}

function useCase(deps: TaskDeps, name: string, plan: Parameters<typeof commit>[1]): UseCase<readonly Task[]> {
  const box: { changes: readonly Change[] | null } = { changes: null };
  return {
    name,
    adjustDelta: 0,
    async run() {
      const done = await commit(deps, plan);
      box.changes = done.changes;
      return done.tasks;
    },
    inverse: () => restore(deps, box),
  };
}

const found = (tasks: readonly Task[], id: Id): Task => {
  const task = tasks.find((t) => t.id === id);
  if (task === undefined) throw new TaskUseCaseError('NOT_FOUND');
  return task;
};

function requireRoom(tasks: readonly Task[]): void {
  if (tasks.filter((t) => !t.done).length >= LIMITS.activeTasksMax) throw new TaskUseCaseError('LIMIT');
}

/** Desfazer também respeita o teto (I-07): senão o app exportaria um arquivo que a própria importação recusa. */
function requireRoomAfter(tasks: readonly Task[], changes: readonly Change[]): void {
  const active = (t: Task | null): number => (t !== null && !t.done ? 1 : 0);
  const added = changes.reduce((n, c) => n + active(c.after) - active(c.before), 0);
  if (added > 0 && tasks.filter((t) => !t.done).length + added > LIMITS.activeTasksMax) throw new TaskUseCaseError('LIMIT');
}

const update = (before: Task, patch: Partial<Task>, deps: TaskDeps): Change => ({
  id: before.id,
  before,
  after: { ...before, ...patch, updatedAt: Math.max(deps.clock.nowSeconds(), before.createdAt) },
});

/** Posição (RN-52): nula com horário; senão mantém a que tinha no mesmo dia ou vai para o fim. */
const positionFor = (tasks: readonly Task[], input: TaskInput, before?: Task): number | null => {
  if (input.start !== null) return null;
  return before !== undefined && before.date === input.date && before.position !== null ? before.position : nextPosition(tasks, input.date);
};

export const createTaskUseCase = (deps: TaskDeps, input: TaskInput): UseCase<readonly Task[]> =>
  useCase(deps, 'tasks.create', async (tasks, tx) => {
    requireRoom(tasks);
    const id = await tx.nextId('task');
    if (!id.ok) return id;
    const now = deps.clock.nowSeconds();
    const task: Task = {
      ...input,
      id: id.value,
      typeId: null,
      position: positionFor(tasks, input),
      done: false,
      doneAt: null,
      createdAt: now,
      updatedAt: now,
    };
    return ok([{ id: task.id, before: null, after: task }]);
  });

export const updateTaskUseCase = (deps: TaskDeps, id: Id, input: TaskInput): UseCase<readonly Task[]> =>
  useCase(deps, 'tasks.update', async (tasks) => {
    const before = found(tasks, id);
    return ok([update(before, { ...input, position: positionFor(tasks, input, before) }, deps)]);
  });

export const removeTaskUseCase = (deps: TaskDeps, id: Id): UseCase<readonly Task[]> =>
  useCase(deps, 'tasks.remove', async (tasks) => ok([{ id, before: found(tasks, id), after: null }]));

export const setTaskDoneUseCase = (deps: TaskDeps, id: Id, done: boolean): UseCase<readonly Task[]> =>
  useCase(deps, 'tasks.setDone', async (tasks) => {
    const before = found(tasks, id);
    if (before.done === done) return ok([]);
    if (!done) requireRoom(tasks);
    return ok([update(before, { done, doneAt: done ? deps.clock.nowSeconds() : null }, deps)]);
  });

/** Subir (-1) ou descer (1) entre as sem horário do mesmo dia; na ponta não muda nada. */
export const reorderTaskUseCase = (deps: TaskDeps, id: Id, direction: -1 | 1): UseCase<readonly Task[]> =>
  useCase(deps, 'tasks.reorder', async (tasks) => {
    const task = found(tasks, id);
    const list = tasksOfDay(tasks, task.date).filter((t) => t.start === null);
    const from = list.findIndex((t) => t.id === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= list.length) return ok([]);
    const next = [...list];
    next[from] = list[to]!;
    next[to] = task;
    // renumera: posições repetidas (dados importados) também passam a obedecer à ordem
    return ok(next.flatMap((t, i) => (t.position === i + 1 ? [] : [update(t, { position: i + 1 }, deps)])));
  });
