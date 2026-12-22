// Folha dos blocos (T-041, T-042), usada pela Semana e pelo Dia (T-043): detalhes, travar, ajustar, remover e opções.
import { useEffect, useRef, useState } from 'preact/hooks';
import { applyAdjust, type UndoStep, type WeekErrorCode } from '../../app/week-adjust';
import type { BlockMark, WeekBlock, WeekDay, WeekView } from '../../app/week-view';
import { Icon } from '../components/Icon';
import { faClock, faLock, faShapes, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useTapGuard } from '../tap-guard';
import { AdjustForm, adjustError, ErrorLine, type AdjustKind, type AdjustMode } from './AdjustForm';
import { clockLabel } from './format';
import { TYPE_ICONS } from './ItemFields';

export const dayName = (day: WeekDay): string => t(`day.short.${day.day}` as MessageKey);

export const typeOf = (view: WeekView, block: WeekBlock) => view.types.find((x) => x.id === block.typeId);
export const iconOf = (view: WeekView, block: WeekBlock) => TYPE_ICONS[typeOf(view, block)?.iconId ?? 'shapes'] ?? faShapes;
export const titleOf = (block: WeekBlock): string => block.title ?? t('review.noName');

export const MARK_ICONS = { conflict: faTriangleExclamation, readjust: faTriangleExclamation, locked: faLock, outside: faClock } as const;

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
  readonly options: readonly Option[];
}

export interface Option {
  readonly label: MessageKey;
  readonly hint: MessageKey;
  readonly run: () => void;
}

/** Uma só folha (diálogo): detalhes e, a partir deles, o ajuste; ou as opções da semana. */
export function Sheet({ view, state, options, onChange, onSaved, onClose, onLock }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  // `showModal`: foco preso, Esc fecha e o foco volta ao bloco que abriu.
  useEffect(() => dialog.current?.showModal(), []);
  const close = () => dialog.current?.close();
  // abrir, fechar e trocar o conteúdo da folha mudam o que está sob o dedo
  useTapGuard(state.kind);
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
