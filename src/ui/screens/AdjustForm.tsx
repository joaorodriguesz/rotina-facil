// Tela 10, ajustar sessão (T-041; RF-10, RN-05..07, D-25, D-35): mover, mudar a duração ou adicionar, só por toque e teclado
// (botões e listas; nada depende de arrastar). Cada salvamento é uma operação. Nomes são dados da pessoa: só texto (SEC-01).
import { useEffect, useRef, useState } from 'preact/hooks';
import { applyAdjust, assessTarget, freeStarts, loadAdjust, type AdjustData, type PlacementConfirmation, type UndoStep, type WeekErrorCode } from '../../app/week-adjust';
import type { WeekBlock, WeekView } from '../../app/week-view';
import type { Id } from '../../domain/model/types';
import type { DayOfWeek } from '../../domain/time/calendar';
import { Icon } from '../components/Icon';
import { faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useUnsaved } from '../useUnsaved';
import { clockLabel, durationLabel } from './format';

export type AdjustMode =
  | { readonly kind: 'move' | 'duration'; readonly block: WeekBlock }
  /** `column`: dia sugerido (tela Dia); sem ele, hoje. */
  | { readonly kind: 'add'; readonly activityId: Id | null; readonly column?: number };

export type AdjustKind = AdjustMode['kind'] | 'remove';

const STARTS = Array.from({ length: 96 }, (_, i) => i * 15);
const DURATIONS = Array.from({ length: 32 }, (_, i) => (i + 1) * 15);

const KNOWN: readonly WeekErrorCode[] = [
  'SESSION_OVER_FIXED',
  'INVALID_PLACEMENT',
  'NO_CHANGE',
  'SESSION_NOT_FOUND',
  'ACTIVITY_NOT_FOUND',
  'LIMIT_REACHED',
  'WEEK_FROZEN',
  'STALE_WEEK',
  'READ_ONLY',
];
/** Erros que pertencem a um campo; os demais valem para o formulário inteiro. */
const FIELD: readonly WeekErrorCode[] = ['SESSION_OVER_FIXED', 'INVALID_PLACEMENT', 'NO_CHANGE'];

export const adjustError = (code: WeekErrorCode): string => t(`adjust.error.${KNOWN.includes(code) ? code : 'failed'}` as MessageKey);

export function ErrorLine({ id, text }: { id?: string; text: string }) {
  return (
    <p class="error" role="alert" id={id}>
      <Icon icon={faTriangleExclamation} />
      <span>{text}</span>
    </p>
  );
}

interface StepperProps {
  readonly label: string;
  readonly less: string;
  readonly more: string;
  readonly value: number;
  readonly options: readonly number[];
  readonly text: (value: number) => string;
  readonly error: string | null;
  readonly id: string;
  readonly onChange: (value: number) => void;
}

/** −15 / lista / +15: passo por toque, salto pela lista; tudo alcançável pelo teclado. */
function Stepper({ label, less, more, value, options, text, error, id, onChange }: StepperProps) {
  const at = options.indexOf(value);
  const step = (to: number) => {
    const next = options[to];
    if (next !== undefined) onChange(next);
  };
  return (
    <div class="adjust-field">
      <label for={id}>{label}</label>
      <div class="stepper">
        <button type="button" class="btn" aria-label={less} aria-disabled={at <= 0} onClick={() => step(at - 1)}>
          {t('adjust.less')}
        </button>
        <select
          id={id}
          class="text-input"
          value={value}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : `${id}-error`}
          onChange={(e) => onChange(Number(e.currentTarget.value))}
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {text(o)}
            </option>
          ))}
        </select>
        <button type="button" class="btn" aria-label={more} aria-disabled={at >= options.length - 1} onClick={() => step(at + 1)}>
          {t('adjust.more')}
        </button>
      </div>
      {error !== null && <ErrorLine id={`${id}-error`} text={error} />}
    </div>
  );
}

interface Props {
  readonly view: WeekView;
  readonly mode: AdjustMode;
  readonly onSaved: (kind: AdjustKind, undo: UndoStep) => void;
  readonly onCancel: () => void;
}

export function AdjustForm({ view, mode, onSaved, onCancel }: Props) {
  const date = view.ref;
  const block = mode.kind === 'add' ? null : mode.block;
  const [data, setData] = useState<AdjustData | null>(null);
  const [failed, setFailed] = useState(false);
  const [activityId, setActivityId] = useState<Id | null>(mode.kind === 'add' ? mode.activityId : block!.activityId);
  const own = view.days.filter((d) => !d.away);
  const [day, setDay] = useState<DayOfWeek>(() => {
    const wanted = view.days[block?.column ?? (mode.kind === 'add' ? mode.column : undefined) ?? Math.max(0, view.days.findIndex((d) => d.today))]!;
    return (wanted.away ? own[0]! : wanted).day;
  });
  const [start, setStart] = useState(block?.start ?? view.activeStart);
  const [minutes, setMinutes] = useState(block ? block.end - block.start : 60);
  const [confirm, setConfirm] = useState<readonly PlacementConfirmation[] | null>(null);
  const [error, setError] = useState<WeekErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  // T-066: o ajuste aberto ainda não foi salvo nem cancelado
  useUnsaved(true);

  const pick = (loaded: AdjustData, id: Id | null) => {
    const activity = loaded.activities.find((a) => a.id === id) ?? loaded.activities[0];
    if (!activity) return;
    setActivityId(activity.id);
    setMinutes(activity.sessionMinutes);
    const free = freeStarts(loaded, { sessionId: null, day, minutes: activity.sessionMinutes })[0];
    if (free !== undefined) setStart(free);
  };

  useEffect(() => {
    let alive = true;
    loadAdjust(date).then(
      (result) => {
        if (!alive) return;
        if (!result.ok) return setFailed(true);
        setData(result.value);
        if (mode.kind === 'add') pick(result.value, mode.activityId);
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, []);
  // foco na ação segura: ao abrir o formulário, quando a confirmação aparece e ao voltar dela
  const ready = data !== null;
  useEffect(() => {
    if (ready) cancel.current?.focus();
  }, [ready]);
  useEffect(() => {
    if (confirm) back.current?.focus();
    else if (returning.current) cancel.current?.focus();
    returning.current = false;
  }, [confirm]);

  if (failed) return <ErrorLine text={t('review.loadFailed')} />;
  if (!data || activityId === null) return <p role="status">{t('items.loading')}</p>;

  const target = { sessionId: block?.sessionId ?? null, day, start, minutes };
  const assessment = assessTarget(data, target);
  const free = mode.kind === 'duration' ? [] : freeStarts(data, target);
  const shownError = assessment.blocked ?? error;
  const fieldError = shownError !== null && FIELD.includes(shownError) ? adjustError(shownError) : null;

  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setConfirm(null);
    setError(null);
  };

  const save = (confirmed: readonly PlacementConfirmation[]) => {
    if (busy || assessment.blocked !== null) return;
    setBusy(true);
    setError(null);
    const step =
      mode.kind === 'move'
        ? { kind: mode.kind, sessionId: target.sessionId!, day, start }
        : mode.kind === 'duration'
          ? { kind: mode.kind, sessionId: target.sessionId!, minutes }
          : { kind: mode.kind, activityId, day, start, minutes };
    applyAdjust(date, step, confirmed).then(
      (outcome) => {
        setBusy(false);
        if (outcome.status === 'saved') return onSaved(mode.kind, outcome.undo);
        if (outcome.status === 'confirm') return setConfirm(outcome.confirm);
        setConfirm(null);
        setError(outcome.code);
      },
      () => {
        setBusy(false);
        setError('DATA_ERROR');
      },
    );
  };

  const dayText = (d: WeekView['days'][number]) => t('week.dayHeader', { day: t(`day.short.${d.day}` as MessageKey), date: d.dayOfMonth });

  return (
    <div class="adjust">
      {mode.kind === 'add' ? (
        <label class="stacked">
          <span>{t('adjust.activity')}</span>
          <select class="text-input" value={activityId} onChange={(e) => change((id: number) => pick(data, id))(Number(e.currentTarget.value))}>
            {data.activities.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>
          <b>{block!.title ?? t('review.noName')}</b>
          {`, ${dayText(view.days[block!.column]!)}, ${clockLabel(block!.start)}–${clockLabel(block!.end)}`}
        </p>
      )}
      {mode.kind !== 'duration' && (
        <>
          <div class="adjust-field" role="group" aria-labelledby="adjust-day">
            <span id="adjust-day">{t('adjust.day')}</span>
            <div class="day-picker">
              {own.map((d) => (
                <button key={d.date} type="button" aria-pressed={d.day === day} aria-label={dayText(d)} onClick={() => change(setDay)(d.day)}>
                  <span>{t(`day.short.${d.day}` as MessageKey)}</span>
                  {' '}
                  <span>{d.dayOfMonth}</span>
                </button>
              ))}
            </div>
          </div>
          <Stepper id="adjust-start" label={t('adjust.start')} less={t('adjust.startEarlier')} more={t('adjust.startLater')} value={start} options={STARTS} text={clockLabel} error={fieldError} onChange={change(setStart)} />
        </>
      )}
      {mode.kind !== 'move' && (
        <Stepper id="adjust-minutes" label={t('adjust.duration')} less={t('adjust.shorter')} more={t('adjust.longer')} value={minutes} options={DURATIONS} text={durationLabel} error={mode.kind === 'duration' ? fieldError : null} onChange={change(setMinutes)} />
      )}
      {mode.kind !== 'duration' && (
        <div class="adjust-field" role="group" aria-labelledby="adjust-free">
          <span id="adjust-free">{t('adjust.free')}</span>
          <div class="choices">
            {free.map((s) => (
              <button key={s} type="button" class="chip free" aria-pressed={s === start} onClick={() => change(setStart)(s)}>
                {clockLabel(s)}
              </button>
            ))}
          </div>
          {free.length === 0 && <p class="hint">{t('adjust.noFree')}</p>}
        </div>
      )}
      <div role="status">
        {assessment.warnings.includes('min_gap') && (
          <p class="adjust-warn">
            <Icon icon={faTriangleExclamation} />
            <span>{t('adjust.minGap')}</span>
          </p>
        )}
      </div>
      <p class="hint">{t(mode.kind === 'add' ? 'adjust.locksNew' : 'adjust.locks')}</p>
      {shownError !== null && fieldError === null && <ErrorLine text={adjustError(shownError)} />}
      {confirm ? (
        <div class="confirm" role="group" aria-labelledby="adjust-question">
          <div id="adjust-question" role="alert">
            {confirm.includes('overlap_session') &&
              assessment.overlaps.map((o) => (
                <p key={`${o.title}${o.start}`}>{t('adjust.confirm.overlap', { title: o.title || t('review.noName'), time: clockLabel(o.start) })}</p>
              ))}
            {confirm.includes('outside_day') && (
              <p>{t('adjust.confirm.outside', { from: clockLabel(data.context.week.activeStart), to: clockLabel(data.context.week.activeEnd) })}</p>
            )}
          </div>
          <button ref={back} type="button" class="btn" onClick={() => {
            returning.current = true;
            setConfirm(null);
          }}>
            {t('adjust.confirm.back')}
          </button>
          <button type="button" class="btn primary" aria-disabled={busy} onClick={() => save(confirm)}>
            {t('adjust.confirm.yes')}
          </button>
        </div>
      ) : (
        <div class="confirm">
          <button type="button" class="btn primary" aria-disabled={busy || assessment.blocked !== null} onClick={() => save([])}>
            {t('adjust.save')}
          </button>
          <button ref={cancel} type="button" class="btn" onClick={onCancel}>
            {t('items.cancel')}
          </button>
        </div>
      )}
    </div>
  );
}
