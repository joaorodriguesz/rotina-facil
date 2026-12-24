// Folha dos blocos (T-041, T-042), usada pela Semana e pelo Dia (T-043): detalhes, travar, ajustar, remover e opções.
// Tela 11 (T-048; RF-16, RN-60, RN-61): remover pergunta "só esta ocorrência" ou "todas"; editar abre o formulário do item.
import { useEffect, useRef, useState } from 'preact/hooks';
import { removeItem, removeOccurrence, removeProblem, type ItemRef, type RemoveProblem } from '../../app/items';
import { applyAdjust, type UndoStep, type WeekErrorCode } from '../../app/week-adjust';
import type { Id } from '../../domain/model/types';
import type { BlockMark, WeekBlock, WeekDay, WeekView } from '../../app/week-view';
import { Icon } from '../components/Icon';
import { faClock, faLock, faShapes, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useTapGuard } from '../tap-guard';
import { AdjustForm, adjustError, ErrorLine, type AdjustKind, type AdjustMode } from './AdjustForm';
import { clockLabel, daysInWords } from './format';
import { TYPE_ICONS } from './ItemFields';
import { REMOVE_PROBLEMS } from './remove-problems';
import { SheetSteps } from './SheetSteps';

export const dayName = (day: WeekDay): string => t(`day.short.${day.day}` as MessageKey);

export const typeOf = (view: WeekView, block: WeekBlock) => view.types.find((x) => x.id === block.typeId);
export const iconOf = (view: WeekView, block: WeekBlock) => TYPE_ICONS[typeOf(view, block)?.iconId ?? 'shapes'] ?? faShapes;
export const titleOf = (block: WeekBlock): string => block.title ?? t('review.noName');

export const MARK_ICONS = { conflict: faTriangleExclamation, readjust: faTriangleExclamation, locked: faLock, outside: faClock, offday: faClock } as const;

/** Um ícone por símbolo: conflito e reajuste usam o mesmo triângulo. */
export const markIcons = (marks: readonly BlockMark[]) => [...new Set(marks.map((m) => MARK_ICONS[m]))];

export type SheetState =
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
  /** Remoção sem "Desfazer" (fixo, ou todas as ocorrências). */
  readonly onRemoved: (message: MessageKey) => void;
  readonly onEdit: (block: WeekBlock, item: ItemRef) => void;
  /** T-104: vai à tela da lista do tipo; a tela de origem guarda a semana ou o dia para a volta. */
  readonly onList: (block: WeekBlock, type: Id) => void;
  /** Um passo da subrotina foi marcado ou desfeito pela folha. */
  readonly onStepsChanged?: (() => void) | undefined;
  readonly options: readonly Option[];
}

export interface Option {
  readonly label: MessageKey;
  readonly hint: MessageKey;
  readonly run: () => void;
}

/** Uma só folha (diálogo): detalhes e, a partir deles, o ajuste; ou as opções da semana. */
export function Sheet({ view, state, options, onChange, onSaved, onClose, onLock, onRemoved, onEdit, onList, onStepsChanged }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  // `showModal`: foco preso, Esc fecha e o foco volta ao bloco que abriu.
  useEffect(() => dialog.current?.showModal(), []);
  const close = () => dialog.current?.close();
  // abrir, fechar e trocar o conteúdo da folha mudam o que está sob o dedo
  useTapGuard(state.kind);
  return (
    <dialog ref={dialog} class="sheet" aria-labelledby="sheet-title" onClose={onClose}>
      <h2 id="sheet-title">{t(state.kind === 'remove' && state.block.kind === 'fixed' ? 'items.removeFixedTitle' : SHEET_TITLES[state.kind])}</h2>
      {state.kind === 'details' ? (
        <Details view={view} blocks={state.blocks} onChange={onChange} onClose={close} onLock={onLock} onEdit={onEdit} onList={onList} onStepsChanged={onStepsChanged} />
      ) : state.kind === 'options' ? (
        <Options options={options} onClose={close} />
      ) : state.kind === 'remove' ? (
        <RemoveConfirm view={view} block={state.block} onSaved={onSaved} onRemoved={onRemoved} onCancel={close} />
      ) : (
        <AdjustForm key={state.kind} view={view} mode={state} onSaved={onSaved} onCancel={close} />
      )}
    </dialog>
  );
}

type RemoveProps = Pick<SheetProps, 'view' | 'onSaved' | 'onRemoved'> & { readonly block: WeekBlock; readonly onCancel: () => void };

/** RF-16, RN-61: remover pede o alcance e confirmação. "Cancelar" vem primeiro e recebe o foco: toque duplo ou Enter não apaga. */
function RemoveConfirm({ view, block, onSaved, onRemoved, onCancel }: RemoveProps) {
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const busy = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);
  const day = view.days[block.column]!;
  const fixed = block.kind === 'fixed';
  // dias desta atividade na semana mostrada, para quem vai apagar todas
  const sessionDays = fixed ? [] : view.blocks.filter((b) => b.activityId === block.activityId).map((b) => view.days[b.column]!.day);

  const refused = (problem: RemoveProblem) => {
    busy.current = false;
    setError(t(REMOVE_PROBLEMS[problem]));
  };
  const removeAll = () =>
    removeItem(fixed ? { kind: 'fixed', id: block.fixedId! } : { kind: 'activity', id: block.activityId! }).then(
      (result) => (result.ok ? onRemoved(fixed ? 'items.removedFixed' : 'items.removedActivity') : refused(removeProblem(result.error))),
      () => refused('failed'),
    );
  const removeThisFixed = () =>
    removeOccurrence(block.fixedId!, day.date).then(
      (result) => (result === 'removed' ? onRemoved('items.removedOnce') : refused(result)),
      () => refused('failed'),
    );
  // a sessão é o único caso com "Desfazer" (o dos demais é da T-082)
  const removeThisSession = () =>
    applyAdjust(view.days[0]!.date, { kind: 'remove', sessionId: block.sessionId! }).then(
      (outcome) => {
        busy.current = false;
        if (outcome.status === 'saved') onSaved('remove', outcome.undo);
        else if (outcome.status === 'error') setError(adjustError(outcome.code));
      },
      () => {
        busy.current = false;
        setError(adjustError('DATA_ERROR'));
      },
    );
  const remove = () => {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    void (all ? removeAll() : fixed ? removeThisFixed() : removeThisSession());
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
        {(block.continues || block.continued) && <p class="hint">{t('items.removeNight')}</p>}
      </div>
      <fieldset class="question">
        <legend>{t('items.scope')}</legend>
        <label class="chip">
          <input type="radio" name="scope" checked={!all} aria-describedby="scope-one" onChange={() => setAll(false)} />
          <span>{t('items.scopeOne')}</span>
        </label>
        <p class="hint" id="scope-one">
          {t(fixed ? 'items.scopeOneFixed' : 'items.scopeOneSession')}
        </p>
        <label class="chip">
          <input type="radio" name="scope" checked={all} aria-describedby="scope-all" onChange={() => setAll(true)} />
          <span>{t('items.scopeAll')}</span>
        </label>
        <p class="hint" id="scope-all">
          {fixed ? (
            t('items.scopeAllFixed', { days: daysInWords(block.itemDays) })
          ) : (
            <>
              {new Set(sessionDays).size > 1 && `${t('items.scopeAllDays', { days: daysInWords(sessionDays) })} `}
              {t('items.scopeAllActivity')}
            </>
          )}
        </p>
      </fieldset>
      {error !== null && <ErrorLine text={error} />}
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

type DetailsProps = Pick<SheetProps, 'view' | 'onChange' | 'onClose' | 'onLock' | 'onEdit' | 'onList' | 'onStepsChanged'> & { readonly blocks: readonly WeekBlock[] };

function Details({ view, blocks, onChange, onClose, onLock, onEdit, onList, onStepsChanged }: DetailsProps) {
  // blocos agrupados: uma lista por tipo, na ordem dos blocos
  const types = [...new Set(blocks.map((b) => typeOf(view, b)))].flatMap((type) => type ?? []);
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
                    {block.title !== null && action(block, t('review.edit'), () => onEdit(block, { kind: 'activity', id: block.activityId! }))}
                    {action(block, t('adjust.remove'), () => onChange({ kind: 'remove', block }), true)}
                  </div>
                )}
                {block.fixedId !== null && !view.frozen && (
                  <div class="actions">
                    {action(block, t('review.edit'), () => onEdit(block, { kind: 'fixed', id: block.fixedId! }))}
                    {action(block, t('adjust.remove'), () => onChange({ kind: 'remove', block }), true)}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <SheetSteps
        types={types}
        frozen={view.frozen}
        onList={(type) => onList(blocks.find((b) => b.typeId === type)!, type)}
        onChanged={onStepsChanged}
        onClose={onClose}
      />
    </>
  );
}
