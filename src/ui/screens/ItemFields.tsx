// Campos de um fixo ou atividade e o resumo do item: usados pela revisão (tela 06) e pelo formulário (tela 12).
// Início e fim no seletor de hora nativo (D-82); só múltiplos de 15 min são aceitos (RN-02). Nomes de tipo são dados da pessoa: só como texto (SEC-01).
import { crossesMidnight, PERIODS, PRIORITIES, type Draft, type DraftError, type DraftPatch, type Period } from '../../app/review';
import type { IconId } from '../../domain/model/type-catalog';
import type { RoutineType } from '../../domain/model/types';
import { Icon } from '../components/Icon';
import { faBookOpen, faBriefcase, faDumbbell, faShapes, faTriangleExclamation, faUser } from '../icons/fa-solid';
import type { IconDef } from '../icons/types';
import { t } from '../i18n/pt-BR';
import { clockLabel, durationLabel, timeMinutes, timeValue } from './format';

export const TYPE_ICONS: Record<IconId, IconDef> = {
  briefcase: faBriefcase,
  'book-open': faBookOpen,
  dumbbell: faDumbbell,
  user: faUser,
  shapes: faShapes,
};

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
const DURATIONS = Array.from({ length: 32 }, (_, i) => (i + 1) * 15);
const SESSIONS = [1, 2, 3, 4, 5, 6, 7];

function daysLabel(days: readonly number[]): string {
  if (days.length === 0) return t('review.noDays');
  if (days.length === 7) return t('review.everyDay');
  const sorted = [...days].sort((a, b) => a - b);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  if (sorted.length >= 3 && last - first === sorted.length - 1) {
    return t('review.range', { from: t(`day.short.${first as 0}`), to: t(`day.short.${last as 0}`) });
  }
  return sorted.map((d) => t(`day.short.${d as 0}`)).join(', ');
}

export function summary(draft: Draft): string {
  if (draft.kind === 'fixed') {
    const { start, end } = draft;
    const time = start === null || end === null ? t('review.noTime') : `${clockLabel(start)}–${clockLabel(end)}`;
    const night = start !== null && end !== null && crossesMidnight(start, end) ? ` (${t('review.nextDay')})` : '';
    return `${daysLabel(draft.days)}, ${time}${night}`;
  }
  const window = draft.period === null ? [] : [t(draft.strict ? 'review.only' : 'review.prefers', { period: t(`review.period.${draft.period}`) })];
  return [
    draft.minutes === null ? t('review.noDuration') : durationLabel(draft.minutes),
    draft.sessions === null ? t('review.noSessions') : t('review.perWeek', { count: draft.sessions }),
    ...window,
    t(`review.priority.${draft.priority}`),
  ].join(', ');
}

function Select<T extends number | string>(props: {
  label: string;
  value: T | null;
  options: readonly T[];
  text: (value: T) => string;
  empty?: string;
  onChange: (value: T | null) => void;
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
}) {
  const { label, value, options, text, empty, onChange, invalid, describedBy } = props;
  return (
    <label class="stacked">
      <span>{label}</span>
      <select
        value={value ?? ''}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onChange={(e) => onChange(options.find((o) => String(o) === e.currentTarget.value) ?? null)}
      >
        {(value === null || empty !== undefined) && <option value="">{empty ?? t('ask.choose')}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {text(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

type Field = 'title' | 'days' | 'start' | 'end' | 'minutes' | 'sessions';
const FIELD_OF: Record<DraftError, Field> = {
  'title-empty': 'title',
  'title-too-long': 'title',
  'title-chars': 'title',
  'days-empty': 'days',
  'start-empty': 'start',
  'start-grid': 'start',
  'end-empty': 'end',
  'end-grid': 'end',
  'end-not-after-start': 'end',
  'minutes-empty': 'minutes',
  'minutes-range': 'minutes',
  'sessions-empty': 'sessions',
};

/** Mensagens junto do campo, ligadas a ele por `aria-describedby`. */
function FieldErrors({ name, errors }: { name: Field; errors: readonly DraftError[] }) {
  const own = errors.filter((code) => FIELD_OF[code] === name);
  if (own.length === 0) return null;
  return (
    <div id={`error-${name}`}>
      {own.map((code) => (
        <p class="error" role="alert" key={code}>
          <Icon icon={faTriangleExclamation} />
          <span>{t(`review.error.${code}`)}</span>
        </p>
      ))}
    </div>
  );
}

/** Seletor nativo de hora. `step` não impede digitar 09:07: quem recusa é `draftErrors` (RN-02). */
function TimeField(props: {
  label: string;
  value: number | null;
  isEnd?: boolean;
  onChange: (value: number | null) => void;
  onBlur?: (() => void) | undefined;
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
}) {
  const { label, value, isEnd, onChange, onBlur, invalid, describedBy } = props;
  // como fim, 24:00 aparece como 00:00: o texto na tela explica
  const midnight = isEnd === true && value === 1440;
  return (
    <>
      <label class="stacked">
        <span>{label}</span>
        <input
          class="text-input"
          type="time"
          step={900}
          value={timeValue(value)}
          aria-invalid={invalid}
          aria-describedby={[describedBy, midnight && 'note-midnight'].filter(Boolean).join(' ') || undefined}
          onInput={(e) => onChange(timeMinutes(e.currentTarget.value, isEnd ? 'end' : 'start'))}
          onBlur={onBlur}
        />
      </label>
      {midnight && (
        <p class="hint" id="note-midnight">
          {t('form.endMidnight')}
        </p>
      )}
    </>
  );
}

export interface EditorProps {
  readonly draft: Draft;
  readonly types: readonly RoutineType[];
  readonly onPatch: (patch: DraftPatch) => void;
  /** Erros a mostrar junto de cada campo (formulário). A revisão não passa: lista no cartão. */
  readonly errors?: readonly DraftError[];
  /** Saiu do campo de hora: é quando o formulário pode apontar o horário fora da grade. */
  readonly onLeaveTime?: (field: 'start' | 'end') => void;
}

export function Editor({ draft, types, onPatch, errors = [], onLeaveTime }: EditorProps) {
  const marks = (field: Field, also?: DraftError) => {
    const own = errors.some((code) => FIELD_OF[code] === field);
    const other = also !== undefined && errors.includes(also) ? also : undefined;
    const source = own ? field : other && FIELD_OF[other];
    return { invalid: source !== undefined, describedBy: source && `error-${source}` };
  };
  return (
    <div class="editor">
      <label class="stacked">
        <span>{t('review.field.title')}</span>
        <input class="text-input" type="text" value={draft.title} aria-invalid={marks('title').invalid} aria-describedby={marks('title').describedBy} onInput={(e) => onPatch({ title: e.currentTarget.value })} />
      </label>
      <FieldErrors name="title" errors={errors} />
      <Select
        label={t('review.field.type')}
        value={draft.typeId}
        options={types.map((x) => x.id)}
        text={(id) => types.find((x) => x.id === id)?.name ?? ''}
        onChange={(typeId) => typeId !== null && onPatch({ typeId })}
      />
      {draft.kind === 'fixed' ? (
        <>
          <fieldset class="question" aria-describedby={marks('days').describedBy}>
            <legend>{t('review.field.days')}</legend>
            <div class="choices">
              {WEEKDAYS.map((day) => (
                <label class="chip" key={day}>
                  <input
                    type="checkbox"
                    checked={draft.days.includes(day)}
                    onChange={() =>
                      onPatch({
                        days: draft.days.includes(day) ? draft.days.filter((d) => d !== day) : [...draft.days, day].sort((a, b) => a - b),
                      })
                    }
                  />
                  <span>{t(`day.short.${day}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <FieldErrors name="days" errors={errors} />
          <TimeField label={t('review.field.start')} value={draft.start} onChange={(start) => onPatch({ start })} onBlur={() => onLeaveTime?.('start')} {...marks('start', 'end-not-after-start')} />
          <FieldErrors name="start" errors={errors} />
          <TimeField
            label={t('review.field.end')}
            value={draft.end}
            isEnd
            onChange={(end) => onPatch({ end })}
            onBlur={() => onLeaveTime?.('end')}
            invalid={marks('end').invalid}
            describedBy={marks('end').describedBy}
          />
          <FieldErrors name="end" errors={errors} />
          {draft.start !== null && draft.end !== null && crossesMidnight(draft.start, draft.end) && (
            <p class="hint" role="status">
              {t('form.overnight')}
            </p>
          )}
        </>
      ) : (
        <>
          <Select label={t('review.field.minutes')} value={draft.minutes} options={DURATIONS} text={durationLabel} onChange={(minutes) => onPatch({ minutes })} {...marks('minutes')} />
          <FieldErrors name="minutes" errors={errors} />
          <Select label={t('review.field.sessions')} value={draft.sessions} options={SESSIONS} text={(count) => t('count.times', { count })} onChange={(sessions) => onPatch({ sessions })} {...marks('sessions')} />
          <FieldErrors name="sessions" errors={errors} />
          <Select
            label={t('review.field.priority')}
            value={draft.priority}
            options={PRIORITIES}
            text={(p) => t(`review.priority.${p}`)}
            onChange={(priority) => priority !== null && onPatch({ priority })}
          />
          <Select<Period>
            label={t('review.field.period')}
            value={draft.period}
            options={PERIODS}
            text={(p) => t(`review.period.${p}`)}
            empty={t('review.field.anyPeriod')}
            onChange={(period) => onPatch({ period, strict: period !== null && draft.strict })}
          />
          {draft.period !== null && (
            <label class="chip">
              <input type="checkbox" checked={draft.strict} onChange={(e) => onPatch({ strict: e.currentTarget.checked })} />
              <span>{t('review.field.strict')}</span>
            </label>
          )}
        </>
      )}
    </div>
  );
}
