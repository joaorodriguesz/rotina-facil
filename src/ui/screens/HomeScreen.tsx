// Tela inicial (T-095; D-83): o que há hoje, o que está em andamento, o próximo, tempo livre e lembretes. Só leitura;
// ajustar é no Dia e na Semana. Os lembretes são calculados com o app aberto. Nomes são dados da pessoa (SEC-01).
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { onUndone } from '../../app/history';
import { localNow } from '../../app/day-view';
import { isIos } from '../../app/install';
import { hasNoItems } from '../../app/items';
import { homeDay, weekReminders, type HomeDay, type HomeItem, type Reminder } from '../../app/home-view';
import { loadHomeTasks, markCleanupShown, type HomeTasks } from '../../app/tasks';
import { focusWeek } from '../../app/week-build';
import { loadWeekView, type WeekBlock, type WeekView } from '../../app/week-view';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { TypeSwatch } from '../components/TypeSwatch';
import { openSubroutine, reminderTitle, useReminders } from '../components/ReminderBanner';
import { faCalendarDay, faCalendarWeek, faPlus, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { iconOf, markIcons, titleOf, typeOf } from './BlockSheet';
import { clockLabel, durationLabel } from './format';
import { useNow } from './useNow';
import { useInstall } from '../useInstall';

interface Load {
  readonly view: WeekView | null;
  readonly failed: boolean;
}

function detail({ block, state }: HomeItem): string {
  return [
    ...(state === 'current' ? [t('home.tag.current')] : state === 'next' ? [t('home.tag.next')] : state === 'done' ? [t('home.tag.done')] : []),
    t('day.blockTime', { start: clockLabel(block.start), end: clockLabel(block.end) }),
    t(block.kind === 'fixed' ? 'week.kind.fixed' : 'week.kind.session'),
    ...block.marks.map((m) => t(`week.mark.${m}`)),
    ...(block.continues ? [t('day.continues', { time: clockLabel(block.continues.until) })] : []),
    ...(block.continued ? [t('day.continued', { time: clockLabel(block.continued.from) })] : []),
  ].join(' · ');
}

function Now({ day, minute }: { day: HomeDay; minute: number }) {
  const names = (blocks: readonly WeekBlock[]) => blocks.map(titleOf).join(', ');
  return (
    <dl class="home-now">
      <dt>{t('home.now')}</dt>
      <dd>
        {day.current.length === 0
          ? t('home.nothingNow')
          : day.current.map((b) => (
              // o que vira a noite termina amanhã: mostra o fim real, não o corte em 24:00
              <span key={b.key}>
                {t(b.continues ? 'home.untilTomorrow' : 'home.until', { title: titleOf(b), time: clockLabel(b.continues?.until ?? b.end) })}
              </span>
            ))}
      </dd>
      <dt>{t('home.next')}</dt>
      <dd>
        {day.next.length === 0
          ? t('home.nothingNext')
          : t('home.startsIn', {
              title: names(day.next),
              time: durationLabel(day.next[0]!.start - minute),
              start: clockLabel(day.next[0]!.start),
            })}
      </dd>
    </dl>
  );
}

function reminderText(view: WeekView, reminder: Reminder): string {
  if (reminder === 'not-fit') return t(view.notFit === 1 ? 'week.notFitOne' : 'week.notFitMany', { count: view.notFit });
  return t(reminder === 'not-built' ? 'home.notBuilt' : 'home.pending');
}

function ReminderText({ text, cta }: { text: string; cta: string }) {
  return (
    <>
      <Icon icon={faTriangleExclamation} />
      <span>
        {text} <strong>{cta}</strong>
      </span>
    </>
  );
}

function Reminders({ view }: { view: WeekView }) {
  const reminders = weekReminders(view);
  // o lembrete ativo da subrotina também fica aqui, mesmo com a faixa fechada (D-83)
  const subroutine = useReminders();
  if (reminders.length === 0 && subroutine.length === 0) return null;
  return (
    <section aria-labelledby="home-reminders">
      <h2 id="home-reminders">{t('home.reminders')}</h2>
      <ul class="home-list">
        {subroutine.map((card) => (
          <li key={`sub-${card.typeId}`}>
            <a class="home-reminder" href="#/subrotina" onClick={() => openSubroutine(card.typeId)}>
              <TypeSwatch colorId={card.colorId} iconId={card.iconId} count={card.pending.length} />
              <span>
                {reminderTitle(card)} <strong>{t('subReminder.open')}</strong>
              </span>
            </a>
          </li>
        ))}
        {reminders.map((reminder) => (
          <li key={reminder}>
            {reminder === 'not-fit' ? (
              <a class="home-reminder" href="#/nao-coube" onClick={() => focusWeek(null)}>
                <ReminderText text={reminderText(view, reminder)} cta={t('week.seeReasons')} />
              </a>
            ) : (
              <a class="home-reminder" href="#/semana" onClick={() => focusWeek(null)}>
                <ReminderText text={reminderText(view, reminder)} cta={t('home.openWeek')} />
              </a>
            )}
          </li>
        ))}
      </ul>
      <p class="hint">{t('home.remindersHint')}</p>
    </section>
  );
}

function Tasks({ tasks }: { tasks: HomeTasks }) {
  const { today, warning, unsaved } = tasks;
  // o prazo da limpeza só conta depois que o aviso aparece (RN-53)
  useEffect(() => {
    if (unsaved && document.visibilityState === 'visible') void markCleanupShown().catch(() => undefined);
  }, [tasks]);
  if (today.length === 0 && !warning) return null;
  return (
    <section aria-labelledby="home-tasks">
      <h2 id="home-tasks">{t('home.tasks')}</h2>
      {warning && (
        <p class="warn" role="status">
          <Icon icon={faTriangleExclamation} />
          <span>{t(warning.count === 1 ? 'home.cleanupOne' : 'home.cleanupMany', { count: warning.count, days: warning.days })}</span>
        </p>
      )}
      <ul class="home-list">
        {today.map((task) => (
          <li key={task.id} class={task.done ? 'home-task done' : 'home-task'}>
            <span class="task-name">{task.title}</span>
            <span class="hint">
              {[
                ...(task.start === null ? [] : [t('day.blockTime', { start: clockLabel(task.start), end: clockLabel(task.start + task.minutes!) })]),
                ...(task.done ? [t('home.taskDone')] : []),
              ].join(' · ')}
            </span>
          </li>
        ))}
      </ul>
      <a class="btn" href="#/tarefas">
        {t('home.openTasks')}
      </a>
    </section>
  );
}

/** Só sem nada cadastrado (T-068): onde os dados ficam e o convite para instalar, se ainda não instalado. */
function FirstUse({ installed }: { installed: boolean }) {
  return (
    <>
      <p class="hint">{t('install.deviceOnly')}</p>
      {!installed && (
        <a class="btn" href="#/instalar">
          {t('install.title')}
        </a>
      )}
    </>
  );
}

function Today({ view, day, minute, hasTasks, empty }: { view: WeekView; day: HomeDay; minute: number; hasTasks: boolean; empty: boolean }) {
  const { installed } = useInstall();
  if (day.items.length === 0) {
    const firstUse = empty && !hasTasks;
    return (
      <div class="home-empty">
        <p class="empty-message">{t(hasTasks ? 'home.emptyFixed' : 'home.empty')}</p>
        {!hasTasks && <p class="hint">{t('home.emptyHint')}</p>}
        {/* antes de "Adicionar": no iPhone, instalar vem antes de cadastrar (RN-76) */}
        {firstUse && !installed && isIos() && <p class="warn">{t('install.invite.ios')}</p>}
        <a class="btn primary" href="#/adicionar">
          <Icon icon={faPlus} />
          <span>{t('nav.add')}</span>
        </a>
        {firstUse && <FirstUse installed={installed} />}
      </div>
    );
  }
  return (
    <>
      <Now day={day} minute={minute} />
      <section aria-labelledby="home-today">
        <h2 id="home-today">{t('home.today')}</h2>
        <p class="hint">{t('home.free', { total: durationLabel(day.free), left: durationLabel(day.freeLeft) })}</p>
        <ul class="home-list">
          {day.items.map((item) => (
            <li key={item.block.key} class={`day-card blk-day ${item.block.kind} c-${typeOf(view, item.block)?.colorId ?? 'slate'} home-${item.state}`}>
              <span class="day-card-text">
                <span class="day-title">{titleOf(item.block)}</span>
                <span class="day-detail">{detail(item)}</span>
              </span>
              <span class="day-icons">
                {markIcons(item.block.marks).map((icon) => (
                  <span key={icon.name} class="mark" data-mark={icon.name}>
                    <Icon icon={icon} />
                  </span>
                ))}
                <Icon icon={iconOf(view, item.block)} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export function HomeScreen() {
  const [{ view, failed }, setLoad] = useState<Load>({ view: null, failed: false });
  const latest = useRef(0);
  const now = useNow();
  const [tasks, setTasks] = useState<HomeTasks>({ today: [], warning: null, unsaved: false });

  const [empty, setEmpty] = useState(false);

  const load = useCallback(() => {
    const ticket = ++latest.current;
    const done = (next: Load) => ticket === latest.current && setLoad(next);
    const fail = () => done({ view: null, failed: true });
    // as tarefas não seguram nem derrubam o resto do Início
    loadHomeTasks().then(
      (result) => result.ok && ticket === latest.current && setTasks(result.value),
      () => undefined,
    );
    void hasNoItems().then((value) => ticket === latest.current && setEmpty(value));
    loadWeekView(localNow().date).then((result) => (result.ok ? done({ view: result.value, failed: false }) : fail()), fail);
  }, []);
  // relê quando o dia vira e quando o app volta à frente
  useEffect(() => load(), [load, now.date]);
  useEffect(() => onUndone(load), [load]);
  useEffect(() => {
    const refresh = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [load]);

  const day = view && homeDay(view, now.date, now.minute);
  const today = view?.days.find((d) => d.date === now.date);

  return (
    <Screen title={t('home.title')}>
      {failed && (
        <div class="stack">
          <p class="error" role="alert">
            {t('week.loadFailed')}
          </p>
          <button type="button" class="btn" onClick={load}>
            {t('review.retry')}
          </button>
        </div>
      )}
      {!failed && !day && <p role="status">{t('items.loading')}</p>}
      {view && day && today && (
        <div class="home">
          <p class="home-date">
            {t('day.heading', {
              day: t(`day.long.${today.day}` as MessageKey),
              date: today.dayOfMonth,
              month: t(`month.${today.month}` as MessageKey),
            })}
          </p>
          <Today view={view} day={day} minute={now.minute} hasTasks={tasks.today.length > 0} empty={empty} />
          <Tasks tasks={tasks} />
          <Reminders view={view} />
          <div class="home-links">
            <a class="btn" href="#/dia">
              <Icon icon={faCalendarDay} />
              <span>{t('home.openDay')}</span>
            </a>
            <a class="btn" href="#/semana" onClick={() => focusWeek(null)}>
              <Icon icon={faCalendarWeek} />
              <span>{t('home.openWeek')}</span>
            </a>
          </div>
        </div>
      )}
    </Screen>
  );
}
