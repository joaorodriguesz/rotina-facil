// Visão do dia (tela 08; T-043; RF-14, E-04, RN-08, RN-33, D-81). Linha do tempo com fixos, sessões e lacunas; a hora atual
// só em hoje; "Adicionar aqui" abre o formulário já com o dia e o horário. Os detalhes e o ajuste são os da Semana
// (`BlockSheet`). Nomes são dados da pessoa: só como texto (SEC-01).
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { dayEntries, focusDay, gapPrefill, localNow, nowMark, shiftDay, takeFocusedDay, type DayEntry } from '../../app/day-view';
import { setEditTarget, setNewPrefill, takeNotice, type ItemRef } from '../../app/items';
import { loadProgress, setSubroutineTarget, type Progress } from '../../app/subroutine';
import { applyAdjust, type UndoStep, type WeekErrorCode } from '../../app/week-adjust';
import { loadWeekView, type WeekBlock, type WeekView } from '../../app/week-view';
import type { Id, RoutineType } from '../../domain/model/types';
import type { DateStr } from '../../domain/time/calendar';
import { Icon } from '../components/Icon';
import { useReminders } from '../components/ReminderBanner';
import { TypeSwatch } from '../components/TypeSwatch';
import { faChevronRight } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { adjustError, type AdjustKind } from './AdjustForm';
import { iconOf, markIcons, Sheet, titleOf, typeOf, type SheetState } from './BlockSheet';
import { clockLabel, durationLabel } from './format';
import { TYPE_ICONS } from './ItemFields';
import { progressLabel } from './subroutine-summary';
import { UndoNotice, type Notice } from './UndoNotice';
import { useNow } from './useNow';
import { PX_PER_HOUR } from './week-geometry';

/** Posição por propriedade de CSS posta via DOM: a CSP e o check:sinks não admitem atributo `style`. */
const variable =
  (name: '--height' | '--now', value: string) =>
  (el: HTMLElement | null): void => {
    el?.style.setProperty(name, value);
  };

interface RowsProps {
  readonly view: WeekView;
  readonly entries: readonly DayEntry[];
  /** `null` = o dia mostrado não é hoje. */
  readonly minute: number | null;
  readonly onOpen: (block: WeekBlock) => void;
  readonly onAdd: (gap: DayEntry) => void;
}

function Rows({ view, entries, minute, onOpen, onAdd }: RowsProps) {
  const mark = minute === null ? null : nowMark(entries, minute);
  const nowText = minute === null ? '' : t('day.now', { time: clockLabel(minute) });
  const alone = (index: number) =>
    mark?.at === 'between' && mark.index === index ? (
      <li key="now" class="day-now-row">
        <span>{nowText}</span>
      </li>
    ) : null;

  const content = (entry: DayEntry) => {
    if (entry.kind === 'gap') {
      const text = (
        <span class="day-card-text">
          <span>{t('day.free', { start: clockLabel(entry.start), end: clockLabel(entry.end) })}</span>
          <span class="day-detail">{durationLabel(entry.end - entry.start)}</span>
        </span>
      );
      // semana passada não muda (RN-65): a lacuna fica só como informação
      return view.frozen ? (
        <div class="day-card gap">{text}</div>
      ) : (
        <button type="button" class="day-card gap" onClick={() => onAdd(entry)}>
          {text}
          <span class="day-add">{t('day.addHere')}</span>
        </button>
      );
    }
    const { block } = entry;
    return (
      <button type="button" class={`day-card blk-day ${block.kind}${block.marks.includes('locked') ? ' locked' : ''} c-${typeOf(view, block)?.colorId ?? 'slate'}`} onClick={() => onOpen(block)}>
        <span class="day-card-text">
          <span class="day-title">{titleOf(block)}</span>
          <span class="day-detail">
            {[
              t('day.blockTime', { start: clockLabel(block.start), end: clockLabel(block.end) }),
              t(block.kind === 'fixed' ? 'week.kind.fixed' : 'week.kind.session'),
              ...block.marks.map((m) => t(`week.mark.${m}`)),
              ...(block.continues ? [t('day.continues', { time: clockLabel(block.continues.until) })] : []),
              ...(block.continued ? [t('day.continued', { time: clockLabel(block.continued.from) })] : []),
            ].join(' · ')}
          </span>
        </span>
        <span class="day-icons">
          {markIcons(block.marks).map((icon) => (
            <span key={icon.name} class="mark" data-mark={icon.name}>
              <Icon icon={icon} />
            </span>
          ))}
          <Icon icon={iconOf(view, block)} />
        </span>
      </button>
    );
  };

  return (
    <>
      {entries.map((entry, index) => {
        const inside = mark?.at === 'entry' && mark.index === index ? mark : null;
        return [
          alone(index),
          <li
            key={entry.kind === 'gap' ? `g${entry.start}` : entry.block.key}
            class="day-row"
            ref={variable('--height', `${((entry.end - entry.start) * PX_PER_HOUR) / 60}px`)}
          >
            <span class="day-hour" aria-hidden="true">
              {clockLabel(entry.start)}
            </span>
            {content(entry)}
            {inside && (
              <p class="day-now" ref={variable('--now', `${inside.fraction * 100}%`)}>
                <span>{nowText}</span>
              </p>
            )}
          </li>,
        ];
      })}
      {alone(entries.length)}
    </>
  );
}

/** Um cartão por tipo com bloco no dia (D-39), na ordem do primeiro bloco: abre a subrotina dele. */
function TypeCards({ types, today, progress, onOpen }: { types: readonly RoutineType[]; today: boolean; progress: ReadonlyMap<Id, Progress> | null; onOpen: (id: Id) => void }) {
  // a contagem é do bloco ativo agora: só vale no cartão de hoje
  const reminders = useReminders();
  if (types.length === 0) return null;
  return (
    <ul class="rows">
      {types.map((type) => (
        <li key={type.id}>
          <a class="row" href="#/subrotina" onClick={() => onOpen(type.id)}>
            <TypeSwatch colorId={type.colorId} iconId={type.iconId} count={today ? reminders.find((c) => c.typeId === type.id)?.pending.length : undefined} />
            <span class="row-text">
              <b>{t('subroutine.card', { name: type.name })}</b>
              <span class="hint">{progress ? progressLabel(progress.get(type.id)) : t('subroutine.open')}</span>
            </span>
            <Icon icon={faChevronRight} />
          </a>
        </li>
      ))}
    </ul>
  );
}

interface Load {
  readonly progress?: ReadonlyMap<Id, Progress> | null;
  readonly view: WeekView | null;
  /** O dia a que `view` responde. */
  readonly date: DateStr | null;
  readonly failed: boolean;
}

export function DayScreen() {
  // `null` = hoje (acompanha a virada do dia)
  const [date, setDate] = useState<DateStr | null>(() => {
    const back = takeFocusedDay();
    return back === localNow().date ? null : back;
  });
  const [{ view, date: loaded, failed, progress = null }, setLoad] = useState<Load>({ view: null, date: null, failed: false });
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [problem, setProblem] = useState<WeekErrorCode | null>(null);
  const [saved] = useState(takeNotice);
  const [showSaved, setShowSaved] = useState(saved !== null);
  const [removedText, setRemovedText] = useState<MessageKey | null>(null);
  const removedLine = useRef<HTMLParagraphElement>(null);
  useEffect(() => removedLine.current?.focus({ preventScroll: true }), [removedText]);
  const latest = useRef(0);
  const running = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const now = useNow();

  const load = useCallback(() => {
    const ticket = ++latest.current;
    const wanted = date ?? localNow().date;
    // só a leitura mais recente vale (toques rápidos em "próximo dia")
    const done = (next: Load) => ticket === latest.current && setLoad(next);
    const fail = () => done({ view: null, date: null, failed: true });
    loadWeekView(wanted).then(async (result) => {
      if (!result.ok) return fail();
      // sem a subrotina o dia aparece do mesmo jeito; os cartões só não contam os itens
      const counts = await loadProgress().catch(() => null);
      done({ view: result.value, date: wanted, failed: false, progress: counts?.ok ? counts.value : null });
    }, fail);
  }, [date]);
  // relê também quando o dia vira
  useEffect(() => load(), [load, now.date]);
  // virou a semana com a folha aberta: ela falava da semana anterior
  useEffect(() => setSheet(null), [view?.days[0]?.date]);

  const move = () => {
    setProblem(null);
    setNotice(null);
    setShowSaved(false);
    setRemovedText(null);
  };
  // parte sempre do último dia pedido, e não do que ainda está na tela
  const go = (direction: -1 | 1) => {
    move();
    setDate((current) => shiftDay(current, direction, localNow().date));
  };
  const goToday = () => {
    move();
    setDate(null);
  };

  const column = view?.days.findIndex((d) => d.date === loaded) ?? -1;
  const day = view?.days[column];
  const dayName = day ? t(`day.long.${day.day}` as MessageKey) : '';
  const heading = day && view ? t('day.heading', { day: dayName, date: day.dayOfMonth, month: t(`month.${day.month}` as MessageKey) }) : '';
  const full = day && view && day.year !== view.currentYear ? t('week.withYear', { range: heading, year: day.year }) : heading;

  const dayTypes = view
    ? [...new Set([...view.blocks].filter((b) => b.column === column).sort((a, b) => a.start - b.start).map((b) => b.typeId))].flatMap(
        (id) => view.types.find((x) => x.id === id) ?? [],
      )
    : [];
  const openList = (id: Id) => {
    focusDay(day!.date);
    setSubroutineTarget(id);
  };

  const add = (gap: DayEntry) => {
    focusDay(day!.date);
    setNewPrefill(gapPrefill(day!.day, gap));
    window.location.hash = '#/novo';
  };

  const lock = (block: WeekBlock) => {
    if (!view || running.current) return;
    running.current = true;
    setNotice(null);
    setProblem(null);
    const locked = !block.marks.includes('locked');
    const fail = (code: WeekErrorCode) => {
      running.current = false;
      setProblem(code);
    };
    applyAdjust(view.days[0]!.date, { kind: 'lock', sessionId: block.sessionId!, locked }).then(
      (outcome) => {
        if (outcome.status === 'error') fail(outcome.code);
        else {
          running.current = false;
          if (outcome.status === 'saved') setNotice({ message: locked ? 'adjust.saved.lock' : 'adjust.saved.unlock', undo: outcome.undo });
        }
        load();
      },
      () => fail('DATA_ERROR'),
    );
  };

  const adjusted = (kind: AdjustKind, undo: UndoStep) => {
    setSheet(null);
    setProblem(null);
    setRemovedText(null);
    setNotice({ message: `adjust.saved.${kind}`, undo });
    load();
  };
  const removed = (message: MessageKey) => {
    setSheet(null);
    move();
    setRemovedText(message);
    load();
  };
  const edit = (block: WeekBlock, item: ItemRef) => {
    focusDay(view!.days[block.column]!.date);
    setEditTarget({ ...item, from: 'dia' });
    window.location.hash = '#/editar';
  };

  return (
    <>
      <header class="top">
        <h1 ref={title} tabIndex={-1}>
          {t('day.title')}
        </h1>
      </header>
      <main class="day-main">
        {/* fora do "carregando": os botões não saem do lugar entre um toque e outro */}
        <div class="week-nav">
          <button type="button" class="btn quiet" aria-label={t('day.previous')} onClick={() => go(-1)}>
            <span class="flip">
              <Icon icon={faChevronRight} />
            </span>
          </button>
          <h2 aria-live="polite">{full}</h2>
          <button type="button" class="btn quiet" aria-label={t('day.next')} onClick={() => go(1)}>
            <Icon icon={faChevronRight} />
          </button>
        </div>
        <button type="button" class="btn day-today" aria-disabled={date === null} onClick={goToday}>
          {t('day.today')}
        </button>
        {showSaved && (
          <>
            <p class="success" role="status">
              {t('items.saved')}
            </p>
            <a class="btn" href="#/semana">
              {t('items.seeWeek')}
            </a>
          </>
        )}
        {removedText && (
          <p class="success" role="status" tabIndex={-1} ref={removedLine}>
            {t(removedText)}
          </p>
        )}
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
        {!failed && !view && <p role="status">{t('items.loading')}</p>}
        {view && day && (
          <>
            {view.frozen && <p class="hint">{t('day.past')}</p>}
            <TypeCards types={dayTypes} today={day.date === now.date} progress={progress} onOpen={openList} />
            <ol class="day-line" aria-label={t('day.timeline', { day: full })}>
              <Rows
                view={view}
                entries={dayEntries(view.blocks, column, view.activeStart, view.activeEnd)}
                minute={day.date === now.date ? now.minute : null}
                onOpen={(block) => setSheet({ kind: 'details', blocks: [block] })}
                onAdd={add}
              />
            </ol>
            {sheet && (
              <Sheet
                view={view}
                state={sheet}
                options={[]}
                onChange={(next) => setSheet(next.kind === 'add' ? { ...next, column } : next)}
                onSaved={adjusted}
                onLock={lock}
                onRemoved={removed}
                onEdit={edit}
                onList={(block, type) => {
                  focusDay(view.days[block.column]!.date);
                  setSubroutineTarget(type);
                }}
                onStepsChanged={load}
                onClose={() => setSheet(null)}
              />
            )}
          </>
        )}
      </main>
      <div class="day-notice">
        <UndoNotice
          notice={notice}
          onUndone={() => {
            setProblem(null);
            load();
          }}
          onFocusLost={() => title.current?.focus({ preventScroll: true })}
        />
        {problem !== null && (
          <p class="error" role="alert">
            {adjustError(problem)}
          </p>
        )}
      </div>
    </>
  );
}
