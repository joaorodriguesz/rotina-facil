// Tela 13, tarefas do dia (T-046; RF-15, RF-16, RN-50..54, RN-61). Remover não pede confirmação: o aviso desfaz.
// Títulos são dados da pessoa: só como texto (SEC-01).
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { localNow, shiftDay } from '../../app/day-view';
import {
  loadAllTasks,
  moveTaskToToday,
  pendingTasks,
  removeTask,
  reorderTask,
  saveTask,
  setTaskDone,
  tasksOfDay,
  type TaskOutcome,
  type TaskProblem,
} from '../../app/tasks';
import type { Task } from '../../domain/model/types';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faArrowDown, faArrowLeft, faArrowUp, faChevronRight, faListCheck, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useUnsaved } from '../useUnsaved';
import { useTapGuard } from '../tap-guard';
import { clockLabel, durationLabel, timeMinutes, timeValue } from './format';
import { UndoNotice, type Notice } from './UndoNotice';
import { useNow } from './useNow';

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240];
const DEFAULT_MINUTES = 30;

interface Failure {
  readonly message: string;
  readonly field: 'title' | 'time' | null;
}

function failureOf(outcome: Extract<TaskOutcome, { ok: false }>): Failure {
  const { problem, gaps } = outcome;
  const field = problem.startsWith('title') ? 'title' : ['start-grid', 'past-midnight', 'over-fixed'].includes(problem) ? 'time' : null;
  if (problem !== 'over-fixed') return { message: t(`tasks.error.${problem}` as MessageKey), field };
  const list = (gaps ?? []).map((g) => t('day.blockTime', { start: clockLabel(g.start), end: clockLabel(g.end) })).join(', ');
  return { message: list ? t('tasks.error.over-fixed', { gaps: list }) : t('tasks.error.no-gap'), field };
}

const dateLabel = (date: string): string => {
  const [, month, day] = date.split('-').map(Number) as [number, number, number];
  return t('tasks.date', { day, month: t(`month.${month}` as MessageKey) });
};

const timeText = (task: Task): string =>
  task.start === null ? '' : t('day.blockTime', { start: clockLabel(task.start), end: clockLabel(task.start + task.minutes!) });

interface FormProps {
  readonly task: Task | null;
  /** `null` = hoje, resolvido na hora de salvar (a tela pode estar um pouco atrás da virada do dia). */
  readonly date: string | null;
  readonly onSaved: (outcome: Extract<TaskOutcome, { ok: true }>) => void;
  readonly onCancel?: () => void;
}

function TaskForm({ task, date, onSaved, onCancel }: FormProps) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [time, setTime] = useState(timeValue(task?.start ?? null));
  const [minutes, setMinutes] = useState(task?.minutes ?? DEFAULT_MINUTES);
  const [failure, setFailure] = useState<Failure | null>(null);
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const id = task ? `task-${task.id}` : 'task-new';
  useUnsaved(
    title !== (task?.title ?? '') || time !== timeValue(task?.start ?? null) || minutes !== (task?.minutes ?? DEFAULT_MINUTES),
  );
  useEffect(() => {
    if (task) input.current?.focus();
  }, []);
  const start = timeMinutes(time, 'start');
  const durations = DURATIONS.includes(minutes) ? DURATIONS : [...DURATIONS, minutes].sort((a, b) => a - b);

  const submit = async (event: Event) => {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setFailure(null);
    const outcome = await saveTask(task?.id ?? null, { title, date: date ?? localNow().date, start, minutes: start === null ? null : minutes });
    busy.current = false;
    if (!outcome.ok) return setFailure(failureOf(outcome));
    if (!task) {
      setTitle('');
      setTime('');
      setMinutes(DEFAULT_MINUTES);
    }
    onSaved(outcome);
  };
  const marks = (field: Failure['field']) => ({
    'aria-invalid': failure?.field === field,
    'aria-describedby': failure?.field === field ? `${id}-error` : undefined,
  });

  return (
    <form class="task-form" aria-label={t(task ? 'tasks.editForm' : 'tasks.newForm')} noValidate onSubmit={submit}>
      <label class="stacked">
        <span>{t(task ? 'tasks.title.field' : 'tasks.new')}</span>
        <input ref={input} class="text-input" type="text" value={title} onInput={(e) => setTitle(e.currentTarget.value)} {...marks('title')} />
      </label>
      <label class="stacked">
        <span>{t('tasks.time')}</span>
        <input class="text-input" type="time" step={900} value={time} onInput={(e) => setTime(e.currentTarget.value)} {...marks('time')} />
      </label>
      {start !== null && (
        <label class="stacked">
          <span>{t('tasks.duration')}</span>
          <select class="text-input" value={minutes} onChange={(e) => setMinutes(Number(e.currentTarget.value))}>
            {durations.map((m) => (
              <option key={m} value={m}>
                {durationLabel(m)}
              </option>
            ))}
          </select>
        </label>
      )}
      {failure && (
        <p class="error" role="alert" id={`${id}-error`}>
          <Icon icon={faTriangleExclamation} />
          <span>{failure.message}</span>
        </p>
      )}
      <div class="actions">
        {onCancel && (
          <button type="button" class="btn" onClick={onCancel}>
            {t('items.cancel')}
          </button>
        )}
        <button type="submit" class="btn primary">
          {t(task ? 'form.save' : 'tasks.add')}
        </button>
      </div>
    </form>
  );
}

export function TasksScreen() {
  const [tasks, setTasks] = useState<readonly Task[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [viewed, setViewed] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const busy = useRef(false);
  const list = useRef<HTMLHeadingElement>(null);
  const today = useNow().date;
  const date = viewed ?? today;

  const load = useCallback(async () => {
    const loaded = await loadAllTasks();
    if (loaded.ok) setTasks(loaded.value);
    setLoadFailed(!loaded.ok);
  }, []);
  useEffect(() => void load().catch(() => setLoadFailed(true)), [load]);

  const day = tasks ? tasksOfDay(tasks, date) : [];
  const untimed = day.filter((task) => task.start === null);
  const pending = tasks && date === today ? pendingTasks(tasks, today) : [];
  // o que muda sob o dedo não recebe o segundo toque
  useTapGuard(`${date}:${editing}:${day.map((x) => x.id).join()}:${pending.length}`);

  const act = async (work: () => Promise<TaskOutcome>, done?: MessageKey) => {
    if (busy.current) return;
    busy.current = true;
    setFailure(null);
    setMessage(null);
    const outcome = await work();
    await load();
    busy.current = false;
    if (!outcome.ok) return setFailure(failureOf(outcome).message);
    if (outcome.droppedTime) setMessage(t('tasks.droppedTime'));
    // sem aviso novo, o anterior sai: desfazer depois de outra mudança seria recusado
    setNotice(done ? { message: done, undo: outcome.undo } : null);
  };

  const saved = async (outcome: Extract<TaskOutcome, { ok: true }>) => {
    setEditing(null);
    setNotice(null);
    setFailure(null);
    await load();
    setMessage(outcome.overSession === null ? t('tasks.saved') : t('tasks.overSession', { title: outcome.overSession }));
  };

  const go = (direction: -1 | 1) => {
    setViewed((current) => shiftDay(current, direction, localNow().date));
    setEditing(null);
    setMessage(null);
    setFailure(null);
  };

  const row = (task: Task) => {
    const index = untimed.indexOf(task);
    const name = task.title;
    if (editing === task.id) {
      return (
        <li key={task.id} class="card">
          <TaskForm task={task} date={task.date} onSaved={saved} onCancel={() => setEditing(null)} />
        </li>
      );
    }
    return (
      <li key={task.id} class={task.done ? 'task done' : 'task'}>
        <label class="task-check">
          <input type="checkbox" checked={task.done} onChange={(e) => void act(() => setTaskDone(task.id, e.currentTarget.checked))} />
          <span class="task-name">{name}</span>
        </label>
        {task.start !== null && <p class="hint">{timeText(task)}</p>}
        <div class="task-actions">
          {index >= 0 && (
            <>
              <button type="button" class="btn" disabled={index === 0} aria-label={t('tasks.up', { name })} onClick={() => void act(() => reorderTask(task.id, -1))}>
                <Icon icon={faArrowUp} />
              </button>
              <button
                type="button"
                class="btn"
                disabled={index === untimed.length - 1}
                aria-label={t('tasks.down', { name })}
                onClick={() => void act(() => reorderTask(task.id, 1))}
              >
                <Icon icon={faArrowDown} />
              </button>
            </>
          )}
          <button type="button" class="btn" aria-label={t('review.editItem', { name })} onClick={() => setEditing(task.id)}>
            {t('review.edit')}
          </button>
          <button type="button" class="btn quiet" aria-label={t('items.removeItem', { name })} onClick={() => void act(() => removeTask(task.id), 'tasks.removed')}>
            {t('items.remove')}
          </button>
        </div>
      </li>
    );
  };

  return (
    <Screen title={t('tasks.title')}>
      <div class="stack">
        <div class="week-nav">
          <button type="button" class="btn quiet" aria-label={t('day.previous')} onClick={() => go(-1)}>
            <Icon icon={faArrowLeft} />
          </button>
          <h2 ref={list} tabIndex={-1}>
            {viewed === null ? t('tasks.today', { date: dateLabel(date) }) : dateLabel(date)}
          </h2>
          <button type="button" class="btn quiet" aria-label={t('day.next')} onClick={() => go(1)}>
            <Icon icon={faChevronRight} />
          </button>
        </div>
        {date >= today && <TaskForm key={viewed ?? 'today'} task={null} date={viewed} onSaved={saved} />}
        <p class="success" role="status">
          {message}
        </p>
        {failure && (
          <p class="error" role="alert">
            <Icon icon={faTriangleExclamation} />
            <span>{failure}</span>
          </p>
        )}
        {loadFailed && (
          <p class="error" role="alert">
            {t('tasks.loadFailed')}
          </p>
        )}
        {!tasks && !loadFailed && <p class="hint">{t('items.loading')}</p>}
        {tasks && day.length === 0 && <p class="hint">{t(date === today ? 'tasks.emptyToday' : 'tasks.emptyDay')}</p>}
        {day.length > 0 && <ul class="task-list">{day.map(row)}</ul>}
        {pending.length > 0 && (
          <section aria-labelledby="tasks-pending">
            <h2 id="tasks-pending">{t('tasks.pending', { count: pending.length })}</h2>
            <ul class="task-list">
              {pending.map((task) => (
                <li key={task.id} class="task">
                  <p class="task-name">{task.title}</p>
                  <p class="hint">{[dateLabel(task.date), timeText(task)].filter(Boolean).join(' · ')}</p>
                  <div class="task-actions">
                    <button
                      type="button"
                      class="btn"
                      aria-label={t('tasks.moveItem', { name: task.title })}
                      onClick={() => void act(() => moveTaskToToday(task), 'tasks.moved')}
                    >
                      {t('tasks.move')}
                    </button>
                    <button
                      type="button"
                      class="btn quiet"
                      aria-label={t('tasks.discardItem', { name: task.title })}
                      onClick={() => void act(() => removeTask(task.id), 'tasks.discarded')}
                    >
                      {t('tasks.discard')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        <a class="row" href="#/tipos">
          <Icon icon={faListCheck} />
          <span class="row-text">
            <b>{t('subroutine.shortcut')}</b>
            <span class="hint">{t('subroutine.shortcutHint')}</span>
          </span>
          <Icon icon={faChevronRight} />
        </a>
        <div class="day-notice">
          <UndoNotice notice={notice} onUndone={() => void load()} onFocusLost={() => list.current?.focus()} />
        </div>
      </div>
    </Screen>
  );
}
