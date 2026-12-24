// Tarefas do dia para as telas (T-046; RF-15, RN-50..54): validação, horário contra os fixos, desfazer e limpeza de
// concluídas com aviso. As mensagens saem como códigos; a UI traduz.
import { codePointLength, LIMITS } from '../domain/limits';
import type { DataError } from '../domain/model/data-error';
import type { Id, Task } from '../domain/model/types';
import { cleanupNotice, cleanupWarning, expiredTasks, fixedConflict, tasksOfDay } from '../domain/rules/tasks';
import type { Interval } from '../domain/rules/intervals';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { textProblem } from '../domain/text';
import { hasVisibleChar } from '../interpreter/apply-answers';
import type { DateStr } from '../domain/time/calendar';
import { checkGridTime } from '../domain/time/grid';
import { runTransaction, type DataDb } from '../persistence/db';
import { STORE } from '../persistence/storage-keys';
import { systemClock, type Clock } from '../platform/clock';
import { recordStep, type StepKind } from './history';
import { appDb, cleanTitle } from './review';
import { createStore } from './store';
import type { UseCase } from './use-case';
import {
  createTaskUseCase,
  loadTasks,
  removeTaskUseCase,
  reorderTaskUseCase,
  setTaskDoneUseCase,
  TaskUseCaseError,
  updateTaskUseCase,
  type TaskDeps,
  type TaskInput,
} from './usecases/task-use-cases';
import type { UndoStep } from './week-adjust';
import { loadWeekView, type WeekBlock } from './week-view';

export { pendingTasks, tasksOfDay } from '../domain/rules/tasks';
export type { TaskInput } from './usecases/task-use-cases';

export type TaskProblem =
  | 'title-empty'
  | 'title-too-long'
  | 'title-chars'
  | 'start-grid'
  | 'past-midnight'
  | 'over-fixed'
  | 'limit'
  | 'read-only'
  | 'full'
  | 'failed';

export type TaskOutcome =
  | {
      readonly ok: true;
      readonly undo: UndoStep;
      /** RN-51: pode ficar sobre uma sessão, com aviso. */
      readonly overSession: string | null;
      /** "Mover para hoje" tirou o horário porque hoje ele cai sobre um fixo. */
      readonly droppedTime: boolean;
    }
  | { readonly ok: false; readonly problem: TaskProblem; readonly gaps?: readonly Interval[] };

export interface TaskOptions {
  readonly clock?: Clock;
  readonly open?: typeof appDb;
}

export async function loadAllTasks({ open = appDb }: TaskOptions = {}): Promise<Result<readonly Task[], DataError>> {
  const db = await open();
  return db.ok ? loadTasks(db.value) : db;
}

export function titleProblem(raw: string): TaskProblem | null {
  const title = cleanTitle(raw);
  if (!hasVisibleChar(title)) return 'title-empty';
  if (codePointLength(title) > LIMITS.taskTitleMax) return 'title-too-long';
  return textProblem(title, 1, LIMITS.taskTitleMax) === null ? null : 'title-chars';
}

async function blocksOn(date: DateStr, clock: Clock, open: typeof appDb): Promise<readonly WeekBlock[]> {
  const loaded = await loadWeekView(date, clock, open);
  if (!loaded.ok) throw new TaskUseCaseError('STORAGE', loaded.error);
  const column = loaded.value.days.findIndex((d) => d.date === date);
  return loaded.value.blocks.filter((b) => b.column === column);
}

function failure(e: unknown): TaskOutcome {
  if (!(e instanceof TaskUseCaseError)) return { ok: false, problem: 'failed' };
  if (e.code === 'LIMIT') return { ok: false, problem: 'limit' };
  if (e.error?.code === 'READ_ONLY') return { ok: false, problem: 'read-only' };
  if (e.error?.code === 'STORAGE_FULL') return { ok: false, problem: 'full' };
  return { ok: false, problem: 'failed' };
}

async function execute(
  kind: StepKind,
  make: (deps: TaskDeps) => UseCase<readonly Task[]>,
  { clock = systemClock, open = appDb }: TaskOptions,
  extra: { overSession?: string | null; droppedTime?: boolean } = {},
): Promise<TaskOutcome> {
  try {
    const db = await open();
    if (!db.ok) return failure(new TaskUseCaseError('STORAGE', db.error));
    const store = createStore<readonly Task[]>([]);
    const { inverse } = await store.execute(make({ db: db.value, clock }));
    const undo: UndoStep = () =>
      store.execute(inverse).then(
        () => 'undone' as const,
        () => 'NO_CHANGE' as const, // qualquer recusa: a tela diz que não conseguiu desfazer
      );
    recordStep(kind, undo);
    return { ok: true, undo, overSession: extra.overSession ?? null, droppedTime: extra.droppedTime ?? false };
  } catch (e) {
    return failure(e);
  }
}

/** Cria (`id` nulo) ou edita. Horário sobre fixo só é recusado se data ou horário mudaram (I-05c: fixo editado depois). */
export async function saveTask(id: Id | null, input: TaskInput, options: TaskOptions = {}): Promise<TaskOutcome> {
  const { clock = systemClock, open = appDb } = options;
  const problem = titleProblem(input.title);
  if (problem !== null) return { ok: false, problem };
  const clean: TaskInput = { ...input, title: cleanTitle(input.title), minutes: input.start === null ? null : input.minutes };
  let overSession: string | null = null;
  if (clean.start !== null) {
    if (!checkGridTime(clean.start, 'start').ok || clean.minutes === null || clean.minutes % 15 !== 0) return { ok: false, problem: 'start-grid' };
    const slot = { start: clean.start, end: clean.start + clean.minutes };
    if (slot.end > 1440) return { ok: false, problem: 'past-midnight' };
    try {
      const current = id === null ? undefined : (await loadAllTasks(options).then((r) => (r.ok ? r.value : []))).find((t) => t.id === id);
      const moved = current === undefined || current.date !== clean.date || current.start !== clean.start || current.minutes !== clean.minutes;
      if (moved) {
        const blocks = await blocksOn(clean.date, clock, open);
        const gaps = fixedConflict(slot, blocks.filter((b) => b.kind === 'fixed'));
        if (gaps !== null) return { ok: false, problem: 'over-fixed', gaps };
        overSession = blocks.find((b) => b.kind === 'session' && b.start < slot.end && slot.start < b.end)?.title ?? null;
      }
    } catch (e) {
      return failure(e);
    }
  }
  return execute(
    id === null ? 'taskAdded' : 'taskSaved',
    (deps) => (id === null ? createTaskUseCase(deps, clean) : updateTaskUseCase(deps, id, clean)),
    options,
    { overSession },
  );
}

export const removeTask = (id: Id, options: TaskOptions = {}, kind: StepKind = 'taskRemoved'): Promise<TaskOutcome> =>
  execute(kind, (deps) => removeTaskUseCase(deps, id), options);

export const setTaskDone = (id: Id, done: boolean, options: TaskOptions = {}): Promise<TaskOutcome> =>
  execute(done ? 'taskDone' : 'taskUndone', (deps) => setTaskDoneUseCase(deps, id, done), options);

export const reorderTask = (id: Id, direction: -1 | 1, options: TaskOptions = {}): Promise<TaskOutcome> =>
  execute('taskOrder', (deps) => reorderTaskUseCase(deps, id, direction), options);

/** RN-53 "mover para hoje": mantém o horário se hoje ele estiver livre de fixos; senão vai sem horário. */
export async function moveTaskToToday(task: Task, options: TaskOptions = {}): Promise<TaskOutcome> {
  const { clock = systemClock, open = appDb } = options;
  const today = clock.localNow().date;
  let { start, minutes } = task;
  let droppedTime = false;
  if (start !== null && minutes !== null) {
    try {
      const fixed = (await blocksOn(today, clock, open)).filter((b) => b.kind === 'fixed');
      if (fixedConflict({ start, end: start + minutes }, fixed) !== null) {
        start = null;
        minutes = null;
        droppedTime = true;
      }
    } catch (e) {
      return failure(e);
    }
  }
  const input = { title: task.title, date: today, start, minutes };
  return execute('taskMoved', (deps) => updateTaskUseCase(deps, task.id, input), options, { droppedTime });
}

const readCleanup = (db: DataDb) =>
  runTransaction(db, [STORE.tasks], 'readonly', async (tx) => {
    const tasks = await tx.getAll(STORE.tasks);
    if (!tasks.ok) return tasks;
    const device = await tx.device();
    if (!device.ok) return device;
    return ok({ tasks: tasks.value, notice: device.value.cleanup ?? null });
  });

/** Ao abrir o app (RN-53): apaga as concluídas há mais de 90 dias que já foram avisadas há 7 dias. Devolve quantas. */
export async function purgeDoneTasks({ clock = systemClock, open = appDb }: TaskOptions = {}): Promise<number> {
  const db = await open();
  if (!db.ok) return 0;
  const state = await readCleanup(db.value);
  if (!state.ok || expiredTasks(state.value.tasks, state.value.notice, clock.nowSeconds()).length === 0) return 0;
  const purged = await runTransaction(db.value, [STORE.tasks], 'readwrite', async (tx) => {
    const tasks = await tx.getAll(STORE.tasks);
    if (!tasks.ok) return tasks;
    const device = await tx.device();
    if (!device.ok) return device;
    const expired = expiredTasks(tasks.value, device.value.cleanup ?? null, clock.nowSeconds());
    for (const task of expired) {
      const deleted = await tx.delete(STORE.tasks, task.id);
      if (!deleted.ok) return deleted;
    }
    return ok(expired.length);
  });
  return purged.ok ? purged.value : 0;
}

export interface HomeTasks {
  readonly today: readonly Task[];
  readonly warning: { readonly count: number; readonly days: number } | null;
  /** O aviso ainda não foi gravado: quem o desenhar chama `markCleanupShown`. */
  readonly unsaved: boolean;
}

/**
 * Tarefas de hoje e o aviso de limpeza da tela inicial. Só lê: o prazo de 7 dias começa em `markCleanupShown`, quando o
 * aviso é desenhado. Sem poder gravar (aba somente leitura), não há aviso novo nem prazo.
 */
export async function loadHomeTasks({ clock = systemClock, open = appDb }: TaskOptions = {}): Promise<Result<HomeTasks, DataError>> {
  const db = await open();
  if (!db.ok) return err(db.error);
  const state = await readCleanup(db.value);
  if (!state.ok) return state;
  const { tasks, notice } = state.value;
  const now = clock.nowSeconds();
  let shown = cleanupNotice(tasks, notice, now);
  const unsaved = shown !== null && shown !== notice && db.value.hooks?.canWrite() !== false;
  if (shown !== notice && !unsaved) shown = null;
  return ok({ today: tasksOfDay(tasks, clock.localNow().date), warning: shown && cleanupWarning(tasks, shown, now), unsaved });
}

/** RN-53: grava o aviso que acabou de aparecer na tela. Um lote já avisado mantém a data dele. */
export async function markCleanupShown({ clock = systemClock, open = appDb }: TaskOptions = {}): Promise<void> {
  const db = await open();
  if (!db.ok) return;
  await runTransaction(db.value, [STORE.tasks], 'readwrite', async (tx) => {
    const tasks = await tx.getAll(STORE.tasks);
    if (!tasks.ok) return tasks;
    const device = await tx.device();
    if (!device.ok) return device;
    const current = device.value.cleanup ?? null;
    const next = cleanupNotice(tasks.value, current, clock.nowSeconds());
    if (next === null || next === current) return device;
    return tx.putDevice({ ...device.value, cleanup: next });
  });
}
