// Visão da semana (tela 07; T-037, T-039; RF-08, RF-09, RF-13, RN-33, RN-08, RN-65). Tocar num bloco abre os detalhes.
// Nomes são dados da pessoa: só como texto (SEC-01). Marcas, filtro por tipo e horas livres (T-038; RF-12, RF-13, RN-33,
// RN-43, D-34): toda marca tem ícone e texto (no nome do bloco, na legenda e nos detalhes); o filtro só esconde.
// Ajuste (T-041): os detalhes da sessão levam a mover, mudar a duração, remover e adicionar (`AdjustForm`), com "Desfazer".
// Proposta (T-042; RF-11, RN-25..27): travar e destravar nos detalhes; "Aceitar semana" é a ação principal depois de montada;
// "Propor de novo" fica em "Opções" (UX: o que é raro fica no segundo toque). Todos com "Desfazer".
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { applyAdjust, type AdjustChange, type UndoStep, type WeekErrorCode } from '../../app/week-adjust';
import { buildWeek, focusedWeek, focusWeek, type BuildOutcome } from '../../app/week-build';
import { filterBlocks, loadWeekView, neighborDate, type BlockMark, type WeekBlock, type WeekDay, type WeekView } from '../../app/week-view';
import type { Id, RoutineType } from '../../domain/model/types';
import type { DateStr } from '../../domain/time/calendar';
import { Icon } from '../components/Icon';
import { faCheck, faChevronRight, faCircleCheck, faClock, faLock, faPlus, faShapes, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { AdjustForm, adjustError, ErrorLine, type AdjustKind, type AdjustMode } from './AdjustForm';
import { clockLabel, hoursLabel } from './format';
import { TYPE_ICONS } from './ItemFields';
import { UndoNotice, type Notice } from './UndoNotice';
import { ICON_MIN_PX, MICRO_ICON_PX, TINY_PX, TITLE_MIN_PX, gridHeight, gridRange, hourMarks, layoutDay, type Cluster, type Placed, type Range } from './week-geometry';

const dayName = (day: WeekDay): string => t(`day.short.${day.day}` as MessageKey);
const monthName = (month: number): string => t(`month.${month}` as MessageKey);

function rangeLabel(view: WeekView): string {
  const first = view.days[0]!;
  const last = view.days[6]!;
  const ends = { from: first.dayOfMonth, to: last.dayOfMonth, fromMonth: monthName(first.month), toMonth: monthName(last.month) };
  if (first.year !== last.year) return t('week.rangeYears', { ...ends, fromYear: first.year, toYear: last.year });
  const range = first.month === last.month ? t('week.range', { ...ends, month: ends.toMonth }) : t('week.rangeMonths', ends);
  return first.year === view.currentYear ? range : t('week.withYear', { range, year: first.year });
}

const typeOf = (view: WeekView, block: WeekBlock) => view.types.find((x) => x.id === block.typeId);
const iconOf = (view: WeekView, block: WeekBlock) => TYPE_ICONS[typeOf(view, block)?.iconId ?? 'shapes'] ?? faShapes;
const titleOf = (block: WeekBlock): string => block.title ?? t('review.noName');

const MARK_ICONS = { conflict: faTriangleExclamation, readjust: faTriangleExclamation, locked: faLock, outside: faClock } as const;

/** Um ícone por símbolo: conflito e reajuste usam o mesmo triângulo. */
const markIcons = (marks: readonly BlockMark[]) => [...new Set(marks.map((m) => MARK_ICONS[m]))];

function blockLabel(view: WeekView, block: WeekBlock): string {
  const day = view.days[block.column]!;
  const label = t('week.blockLabel', {
    title: titleOf(block),
    day: t('week.dayHeader', { day: dayName(day), date: day.dayOfMonth }),
    start: clockLabel(block.start),
    end: clockLabel(block.end),
    kind: t(block.kind === 'fixed' ? 'week.kind.fixed' : 'week.kind.session'),
  });
  return [label, ...block.marks.map((m) => t(`week.mark.${m}`))].join(', ');
}

/** Posição por propriedades de CSS postas via DOM: a CSP e o check:sinks não admitem atributo `style`. */
const place =
  (top: number, height: number) =>
  (el: HTMLElement | null): void => {
    el?.style.setProperty('--top', `${top}px`);
    el?.style.setProperty('--height', `${height}px`);
  };

/** Faixa do topo de um bloco onde ficam os ícones. */
const ICON_ROW_PX = 18;

const titled = (x: Placed<WeekBlock>): boolean => x.height >= TITLE_MIN_PX;

/** Posição do bloco no alvo, mais a camada e o recuo dos sobrepostos. */
const layer = (x: Placed<WeekBlock>) => (el: HTMLElement | null) => {
  place(x.top, x.height)(el);
  el?.style.setProperty('--depth', `${x.depth}`);
  el?.style.setProperty('--inset', `${x.inset}px`);
};

function Block({ view, cluster, onOpen }: { view: WeekView; cluster: Cluster<WeekBlock>; onOpen: (blocks: readonly WeekBlock[]) => void }) {
  const blocks = cluster.items.map((x) => x.item);
  let label = blockLabel(view, blocks[0]!);
  if (blocks.length > 1) {
    label = t('week.groupLabel', { count: blocks.length, items: blocks.map((b) => blockLabel(view, b)).join('; ') });
    // WCAG 2.5.3: o nome começa pelo texto visível, na mesma ordem
    const titles = cluster.items.filter(titled).map((x) => titleOf(x.item));
    if (titles.length > 0) label = t('week.groupNamed', { titles: titles.join(' '), group: label });
  }
  // bloco baixo demais para desenhar as próprias marcas, ou coberto por outro: elas vão para o canto do alvo
  const low = (x: Placed<WeekBlock>) => x.height < MICRO_ICON_PX;
  const covered = (x: Placed<WeekBlock>) =>
    cluster.items.some((o) => o.depth > x.depth && o.top < x.top + Math.min(x.height, ICON_ROW_PX) && x.top < o.top + o.height);
  const moved = cluster.items.filter((x) => low(x) || covered(x));
  const hidden = markIcons(moved.flatMap((x) => x.item.marks));
  const under = moved.some((x) => !low(x) && x.item.marks.length > 0);
  return (
    <button type="button" class="slot" aria-label={label} ref={place(cluster.top, cluster.height)} onClick={() => onOpen(blocks)}>
      {cluster.items.map((placed) => {
        const { item, height, depth } = placed;
        const marks = covered(placed) ? [] : markIcons(item.marks);
        const size = `${item.marks.includes('locked') ? ' locked' : ''}${height < TINY_PX ? ' tiny' : ''}${height < ICON_MIN_PX ? ' micro' : ''}${depth > 0 ? ' over' : ''}`;
        return [
          <span key={item.key} class={`blk ${item.kind}${size} c-${typeOf(view, item)?.colorId ?? 'slate'}`} ref={layer(placed)}>
            {height >= MICRO_ICON_PX && (
              <span class={marks.length > 0 ? 'blk-icons marked' : 'blk-icons'}>
                {marks.map((icon) => (
                  <span key={icon.name} class="mark" data-mark={icon.name}>
                    <Icon icon={icon} />
                  </span>
                ))}
                <Icon icon={iconOf(view, item)} />
              </span>
            )}
            {titled(placed) && <span class="blk-title">{titleOf(item)}</span>}
          </span>,
          // separa os nomes no texto visível
          ' ',
        ];
      })}
      {hidden.length > 0 && (
        <span class={under ? 'slot-marks under' : 'slot-marks'}>
          {hidden.map((icon) => (
            <span key={icon.name} class="mark" data-mark={icon.name}>
              <Icon icon={icon} />
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

type SheetState =
  | { readonly kind: 'details'; readonly blocks: readonly WeekBlock[] }
  | { readonly kind: 'remove'; readonly block: WeekBlock }
  | { readonly kind: 'options' }
  | AdjustMode;

const SHEET_TITLES = {
  details: 'week.details',
  remove: 'adjust.removeTitle',
  move: 'adjust.moveTitle',
  duration: 'adjust.durationTitle',
  add: 'adjust.addSession',
  options: 'week.optionsTitle',
} as const;

interface SheetProps {
  readonly view: WeekView;
  readonly state: SheetState;
  readonly onChange: (state: SheetState) => void;
  readonly onSaved: (kind: AdjustKind, undo: UndoStep) => void;
  readonly onClose: () => void;
  readonly onLock: (block: WeekBlock) => void;
  readonly options: readonly Option[];
}

interface Option {
  readonly label: MessageKey;
  readonly hint: MessageKey;
  readonly run: () => void;
}

/** Uma só folha (diálogo): detalhes e, a partir deles, o ajuste; ou as opções da semana. */
function Sheet({ view, state, options, onChange, onSaved, onClose, onLock }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  // `showModal`: foco preso, Esc fecha e o foco volta ao bloco que abriu.
  useEffect(() => dialog.current?.showModal(), []);
  const close = () => dialog.current?.close();
  return (
    <dialog ref={dialog} class="sheet" aria-labelledby="sheet-title" onClose={onClose}>
      <h2 id="sheet-title">{t(SHEET_TITLES[state.kind])}</h2>
      {state.kind === 'details' ? (
        <Details view={view} blocks={state.blocks} onChange={onChange} onClose={close} onLock={onLock} />
      ) : state.kind === 'options' ? (
        <Options options={options} onClose={close} />
      ) : state.kind === 'remove' ? (
        <RemoveConfirm view={view} block={state.block} onSaved={onSaved} onCancel={close} />
      ) : (
        <AdjustForm key={state.kind} view={view} mode={state} onSaved={onSaved} onCancel={close} />
      )}
    </dialog>
  );
}

type RemoveProps = Pick<SheetProps, 'view' | 'onSaved'> & { readonly block: WeekBlock; readonly onCancel: () => void };

/** RF-16, RN-61: remover pede confirmação. "Cancelar" vem primeiro e recebe o foco: toque duplo ou Enter não apaga. */
function RemoveConfirm({ view, block, onSaved, onCancel }: RemoveProps) {
  const [error, setError] = useState<WeekErrorCode | null>(null);
  const busy = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);
  const day = view.days[block.column]!;
  const remove = () => {
    if (busy.current) return;
    busy.current = true;
    applyAdjust(view.days[0]!.date, { kind: 'remove', sessionId: block.sessionId! }).then(
      (outcome) => {
        busy.current = false;
        if (outcome.status === 'saved') onSaved('remove', outcome.undo);
        else if (outcome.status === 'error') setError(outcome.code);
      },
      () => {
        busy.current = false;
        setError('DATA_ERROR');
      },
    );
  };
  return (
    <div class="adjust" role="alertdialog" aria-labelledby="sheet-title" aria-describedby="remove-question">
      <div id="remove-question">
        <p>
          {t('adjust.removeQuestion', {
            title: titleOf(block),
            day: t('week.dayHeader', { day: dayName(day), date: day.dayOfMonth }),
            start: clockLabel(block.start),
            end: clockLabel(block.end),
          })}
        </p>
        <p class="hint">{t('adjust.removeHint')}</p>
      </div>
      {error !== null && <ErrorLine text={adjustError(error)} />}
      <div class="confirm">
        <button ref={cancel} type="button" class="btn" onClick={onCancel}>
          {t('items.cancel')}
        </button>
        <button type="button" class="btn danger" onClick={remove}>
          {t('adjust.remove')}
        </button>
      </div>
    </div>
  );
}

/** Fechar antes de agir devolve o foco ao botão que abriu; depois o aviso com "Desfazer" o recebe. */
function Options({ options, onClose }: { options: readonly Option[]; onClose: () => void }) {
  return (
    <>
      <ul class="sheet-options">
        {options.map((option) => (
          <li key={option.label}>
            <button
              type="button"
              class="btn"
              aria-describedby={`${option.label}-hint`}
              onClick={() => {
                onClose();
                option.run();
              }}
            >
              {t(option.label)}
            </button>
            <p class="hint" id={`${option.label}-hint`}>
              {t(option.hint)}
            </p>
          </li>
        ))}
      </ul>
      <button type="button" class="btn" autofocus onClick={onClose}>
        {t('week.close')}
      </button>
    </>
  );
}

type DetailsProps = Pick<SheetProps, 'view' | 'onChange' | 'onClose' | 'onLock'> & { readonly blocks: readonly WeekBlock[] };

function Details({ view, blocks, onChange, onClose, onLock }: DetailsProps) {
  const action =(block: WeekBlock, label: string, run: () => void, danger?: boolean) => (
    <button
      type="button"
      class={danger ? 'btn danger' : 'btn'}
      aria-label={t('adjust.actionLabel', { action: label, title: titleOf(block), time: clockLabel(block.start) })}
      onClick={run}
    >
      {label}
    </button>
  );
  return (
    <>
      <ul class="rows">
        {blocks.map((block) => {
          const type = typeOf(view, block);
          const day = view.days[block.column]!;
          return (
            <li key={block.key} class="row">
              <span class={`swatch c-${type?.colorId ?? 'slate'}`}>
                <Icon icon={iconOf(view, block)} />
              </span>
              <div class="row-text">
                <h3>{titleOf(block)}</h3>
                <p>
                  {t('week.detailTime', {
                    day: dayName(day),
                    date: day.dayOfMonth,
                    start: clockLabel(block.start),
                    end: clockLabel(block.end),
                  })}
                </p>
                <p class="hint">{t(block.kind === 'fixed' ? 'week.detailKind.fixed' : 'week.detailKind.session')}</p>
                {block.reason && <p class="hint">{block.reason.text ?? t(block.reason.manual ? 'week.reasonManual' : 'week.reasonWindow')}</p>}
                {type && <p class="hint">{type.name}</p>}
                {block.marks.map((mark) => (
                  <p key={mark} class="mark-line">
                    <Icon icon={MARK_ICONS[mark]} />
                    {t(`week.markDetail.${mark}`)}
                  </p>
                ))}
                {block.continues && <p class="hint">{t('week.until', { time: clockLabel(block.continues.until) })}</p>}
                {block.continued && <p class="hint">{t('week.since', { time: clockLabel(block.continued.from) })}</p>}
                {block.sessionId !== null && !view.frozen && (
                  <div class="actions">
                    {action(block, t(block.marks.includes('locked') ? 'adjust.unlock' : 'adjust.lock'), () => {
                      onClose();
                      onLock(block);
                    })}
                    {action(block, t('adjust.move'), () => onChange({ kind: 'move', block }))}
                    {action(block, t('adjust.changeDuration'), () => onChange({ kind: 'duration', block }))}
                    {view.canBuild && action(block, t('adjust.addAnother'), () => onChange({ kind: 'add', activityId: block.activityId }))}
                    {action(block, t('adjust.remove'), () => onChange({ kind: 'remove', block }), true)}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" class="btn" autofocus onClick={onClose}>
        {t('week.close')}
      </button>
    </>
  );
}

/** Filtro por tipo (RF-12): o ligado se distingue também pelo visto e por `aria-pressed`. */
function Filter({ types, selected, onSelect }: { types: readonly RoutineType[]; selected: Id | null; onSelect: (id: Id | null) => void }) {
  const chip = (id: Id | null, name: string, type?: RoutineType) => (
    <button
      key={id ?? 0}
      type="button"
      class={`chip filter c-${type?.colorId ?? 'all'}`}
      aria-pressed={selected === id}
      onClick={() => onSelect(id)}
    >
      {selected === id && <Icon icon={faCheck} />}
      {type && <Icon icon={TYPE_ICONS[type.iconId] ?? faShapes} />}
      <span>{name}</span>
    </button>
  );
  return (
    <div class="filters" role="group" aria-label={t('week.filter')}>
      {chip(null, t('week.filterAll'))}
      {types.map((type) => chip(type.id, type.name, type))}
    </div>
  );
}

interface GridProps {
  readonly view: WeekView;
  readonly blocks: readonly WeekBlock[];
  readonly range: Range;
  readonly onOpen: (blocks: readonly WeekBlock[]) => void;
}

function Grid({ view, blocks, range, onOpen }: GridProps) {
  const height = gridHeight(range);
  return (
    <div class="week" role="group" aria-label={t('week.group', { range: rangeLabel(view) })}>
      <span />
      {view.days.map((day) => (
        <div
          key={day.date}
          class={day.today ? 'week-day today' : 'week-day'}
          role="heading"
          aria-level={3}
          aria-current={day.today ? 'date' : undefined}
          aria-label={t(day.today ? 'week.today' : 'week.dayHeader', { day: dayName(day), date: day.dayOfMonth })}
        >
          <span>{dayName(day)}</span>
          <span>{day.dayOfMonth}</span>
        </div>
      ))}
      <span />
      {view.days.map((day, column) => (
        <p key={day.date} class="week-free">
          <span aria-hidden="true">{hoursLabel(view.free[column]!)}</span>
          <span aria-hidden="true">{t('week.freeWord')}</span>
          <span class="sr-only">
            {t('week.freeLabel', { day: dayName(day), date: day.dayOfMonth, time: hoursLabel(view.free[column]!) })}
          </span>
        </p>
      ))}
      <div class="week-hours" aria-hidden="true" ref={place(0, height)}>
        {hourMarks(range).map((mark) => (
          <span key={mark.hour} ref={place(mark.top, 0)}>
            {mark.hour}
          </span>
        ))}
      </div>
      {view.days.map((day, column) => (
        <div key={day.date} class={day.today ? 'week-column today' : 'week-column'} ref={place(0, height)}>
          {layoutDay(
            blocks.filter((b) => b.column === column),
            range,
          ).map((cluster) => (
            <Block key={cluster.items[0]!.item.key} view={view} cluster={cluster} onOpen={onOpen} />
          ))}
        </div>
      ))}
    </div>
  );
}

type Load = { readonly view: WeekView | null; readonly failed: boolean };

/** Linha de estado da barra: "Montar semana" em andamento ou o que não deu para fazer. */
type Status = { readonly text: MessageKey; readonly error: boolean } | null;

const BUSY: Status = { text: 'week.build.busy', error: false };

/** Tempo em que a barra ignora toques depois de trocar de botão: o segundo toque de um toque duplo não aceita a semana. */
const SWAP_GUARD_MS = 500;

const stepStatus = (change: AdjustChange['kind'], code: WeekErrorCode): Status => {
  // não é falha: não há outra disposição (RN-27)
  if (code === 'ONLY_ARRANGEMENT') return { text: 'week.onlyArrangement', error: false };
  if (change === 'accept' && code === 'NO_CHANGE') return { text: 'week.alreadyAccepted', error: false };
  const known = code === 'NO_PROPOSAL' || code === 'WEEK_FROZEN' || code === 'STALE_WEEK' || code === 'LIMIT_REACHED';
  return { text: known ? `adjust.error.${code}` : 'adjust.error.failed', error: true };
};

export function WeekScreen() {
  // `null` = semana de hoje; voltando de "Não coube", a mesma semana de antes.
  const [date, setDate] = useState<DateStr | null>(focusedWeek);
  const [{ view, failed }, setLoad] = useState<Load>({ view: null, failed: false });
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const latest = useRef(0);
  const title = useRef<HTMLHeadingElement>(null);
  const [filter, setFilter] = useState<Id | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const running = useRef(false);
  // última semana pedida: a navegação parte dela, e não da que ainda está na tela
  const asked = useRef<DateStr | null>(null);
  const [settling, setSettling] = useState(false);
  const bar = useRef<{ week: DateStr | undefined; primary: string | null }>({ week: undefined, primary: null });

  const load = useCallback(() => {
    const ticket = ++latest.current;
    // só a leitura mais recente vale (toques rápidos em "próxima")
    const done = (next: Load) => ticket === latest.current && setLoad(next);
    loadWeekView(date).then(
      (result) => done(result.ok ? { view: result.value, failed: false } : { view: null, failed: true }),
      () => done({ view: null, failed: true }),
    );
  }, [date]);
  useEffect(() => load(), [load]);
  useEffect(() => focusWeek(null), []);
  // app instalado que ficou aberto de um dia para o outro: "hoje" é relido ao voltar
  useEffect(() => {
    const refresh = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [load]);

  const go = (direction: -1 | 1) => {
    const next = view && neighborDate(view, direction, asked.current);
    if (!next) return;
    setStatus(null);
    setNotice(null);
    asked.current = next;
    setDate(next);
  };

  const build = () => {
    if (!view || running.current) return;
    running.current = true;
    setNotice(null);
    setStatus(BUSY);
    const done = (result: BuildOutcome) => {
      running.current = false;
      setStatus({ text: `week.build.${result}`, error: result !== 'built' });
    };
    buildWeek(view.days[0]!.date).then(
      (result) => {
        done(result);
        load();
      },
      () => done('failed'),
    );
  };

  /** Travar, destravar, propor de novo e aceitar: um passo cada, com "Desfazer" (RN-64). */
  const step = (change: AdjustChange, message: MessageKey) => {
    if (!view || running.current) return;
    running.current = true;
    setNotice(null);
    setStatus(null);
    applyAdjust(view.days[0]!.date, change).then(
      (outcome) => {
        running.current = false;
        if (outcome.status === 'saved') setNotice({ message, undo: outcome.undo });
        else if (outcome.status === 'error') setStatus(stepStatus(change.kind, outcome.code));
        load();
      },
      () => {
        running.current = false;
        setStatus(stepStatus(change.kind, 'DATA_ERROR'));
      },
    );
  };
  const lock = (block: WeekBlock) => {
    const locked = !block.marks.includes('locked');
    step({ kind: 'lock', sessionId: block.sessionId!, locked }, locked ? 'adjust.saved.lock' : 'adjust.saved.unlock');
  };
  const repropose = () => step({ kind: 'repropose' }, 'adjust.saved.repropose');
  const accept = () => step({ kind: 'accept' }, 'adjust.saved.accept');

  const saved = (kind: AdjustKind, undo: UndoStep) => {
    setSheet(null);
    setStatus(null);
    setNotice({ message: `adjust.saved.${kind}`, undo });
    load();
  };

  const shown = view ? filterBlocks(view.blocks, filter) : [];
  // só os tipos presentes na semana (e o escolhido, para poder desligar em outra semana)
  const types = view?.types.filter((x) => x.id === filter || view.blocks.some((b) => b.typeId === x.id)) ?? [];
  const filtered = types.find((x) => x.id === filter);

  // ação principal: montar enquanto falta montar (ou há o que encaixar); depois, aceitar. O resto vai para "Opções".
  const hasSessions = view?.blocks.some((b) => b.kind === 'session') ?? false;
  const canAccept = hasSessions && view?.acceptance === null;
  const primary = !hasSessions || (view?.pending ?? 0) > 0 ? 'build' : canAccept ? 'accept' : null;
  const options: Option[] = [{ label: 'week.repropose', hint: 'week.reproposeHint', run: repropose }];
  if (primary !== 'build') options.push({ label: 'week.build', hint: 'week.buildHint', run: build });
  if (primary !== 'accept' && canAccept) options.push({ label: 'week.accept', hint: 'week.acceptHint', run: accept });

  // na mesma semana, "Montar" vira "Aceitar" e "Aceitar" dá lugar a "Opções" sob o dedo de quem acabou de tocar
  const week = view?.days[0]!.date;
  useLayoutEffect(() => {
    const before = bar.current;
    bar.current = { week, primary };
    if (before.week !== week) return;
    const built = before.primary === 'build' && primary === 'accept';
    if (!built && !(before.primary === 'accept' && primary === null)) return;
    // o botão focado saiu da tela: o foco vai para o título, onde um segundo Enter não faz nada
    if (built && document.activeElement === document.body) title.current?.focus({ preventScroll: true });
    setSettling(true);
  }, [week, primary]);
  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(() => setSettling(false), SWAP_GUARD_MS);
    return () => clearTimeout(timer);
  }, [settling]);
  const unlessSettling = (run: () => void) => () => {
    if (!settling) run();
  };

  return (
    <>
      <header class="top">
        <h1 ref={title} tabIndex={-1}>
          {t('week.title')}
        </h1>
      </header>
      <main class="week-main">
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
        {!failed && !view && <p role="status">{t('week.loading')}</p>}
        {view && (
          <>
            <div class="week-nav">
              <button type="button" class="btn quiet" aria-label={t('week.previous')} onClick={() => go(-1)}>
                <span class="flip">
                  <Icon icon={faChevronRight} />
                </span>
              </button>
              <h2 aria-live="polite">{rangeLabel(view)}</h2>
              <button type="button" class="btn quiet" aria-label={t('week.next')} onClick={() => go(1)}>
                <Icon icon={faChevronRight} />
              </button>
            </div>
            {view.blocks.length === 0 && (
              <div class="week-empty">
                <p class="empty-message">{t('week.empty')}</p>
                <p class="hint">{t(view.notFit > 0 ? 'week.emptyNotFitHint' : view.canBuild ? 'week.emptyBuildHint' : 'week.emptyHint')}</p>
                <a class={view.canBuild ? 'btn' : 'btn primary'} href="#/adicionar">
                  {t('week.addLink')}
                </a>
              </div>
            )}
            {view.acceptance && (
              <p class="week-accepted">
                <Icon icon={faCircleCheck} />
                <span>
                  {t('week.accepted', { count: view.acceptance.adjustments })}
                  {view.acceptance.after > 0 && ` ${t('week.acceptedAfter', { count: view.acceptance.after })}`}
                </span>
              </p>
            )}
            {view.canBuild && view.pending > 0 && <p class="hint">{t('week.pending')}</p>}
            {types.length > 0 && <Filter types={types} selected={filter} onSelect={setFilter} />}
            <p class="hint filter-status" role="status">
              {filtered &&
                t(shown.length > 0 ? 'week.filtered' : 'week.filteredEmpty', { type: filtered.name })}
            </p>
            <Grid view={view} blocks={shown} range={gridRange(view.blocks, view.activeStart, view.activeEnd)} onOpen={(blocks) => setSheet({ kind: 'details', blocks })} />
            {view.blocks.length > 0 && (
              <ul class="legend">
                <li>
                  <span class="key fixed" />
                  {t('week.legendFixed')}
                </li>
                <li>
                  <span class="key session" />
                  {t('week.legendSession')}
                </li>
                <li>
                  <Icon icon={faLock} />
                  {t('week.legendLocked')}
                </li>
                <li>
                  <Icon icon={faTriangleExclamation} />
                  {t('week.legendConflict')}
                </li>
                <li>
                  <Icon icon={faClock} />
                  {t('week.legendOutside')}
                </li>
              </ul>
            )}
            {view.notFit > 0 && (
              <a class="not-fit-badge" href="#/nao-coube" onClick={() => focusWeek(view.days[0]!.date)}>
                <Icon icon={faTriangleExclamation} />
                <span>
                  <strong>{t(view.notFit === 1 ? 'week.notFitOne' : 'week.notFitMany', { count: view.notFit })}</strong> · {t('week.seeReasons')}
                </span>
              </a>
            )}
            {view.canBuild && (
              <button type="button" class="btn add-session" onClick={() => setSheet({ kind: 'add', activityId: null })}>
                <Icon icon={faPlus} />
                <span>{t('adjust.addSession')}</span>
              </button>
            )}
            {sheet && (
              <Sheet view={view} state={sheet} options={options} onChange={setSheet} onSaved={saved} onLock={lock} onClose={() => setSheet(null)} />
            )}
          </>
        )}
      </main>
      {view?.canBuild && (
        <div class="week-build">
          <UndoNotice
            notice={notice}
            onUndone={() => {
              setStatus(null);
              load();
            }}
            onFocusLost={() => title.current?.focus({ preventScroll: true })}
          />
          <div class="week-actions">
            {primary !== null && (
              <button
                key={primary}
                type="button"
                class="btn primary"
                aria-disabled={settling || status === BUSY}
                onClick={unlessSettling(primary === 'build' ? build : accept)}
              >
                {t(primary === 'build' ? 'week.build' : 'week.accept')}
              </button>
            )}
            {hasSessions && (
              <button
                type="button"
                class="btn"
                aria-label={t('week.optionsTitle')}
                aria-disabled={settling}
                onClick={unlessSettling(() => setSheet({ kind: 'options' }))}
              >
                {t('week.options')}
              </button>
            )}
          </div>
          <p class={status?.error ? 'error' : 'hint'} role="status">
            {status !== null && t(status.text)}
          </p>
        </div>
      )}
    </>
  );
}
