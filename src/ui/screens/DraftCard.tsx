// Cartão de um item da revisão e o seu formulário (tela 06 e cadastro manual mínimo; RF-05, RF-06).
// Seletores só com múltiplos de 15 min (RN-02). Nomes de tipo e trechos são dados da pessoa: só como texto (SEC-01).
import { useState } from 'preact/hooks';
import {
  cleanTitle,
  crossesMidnight,
  draftErrors,
  editDraft,
  PERIODS,
  PRIORITIES,
  splitMismatch,
  type Draft,
  type DraftNote,
  type DraftPatch,
  type Period,
} from '../../app/review';
import type { IconId } from '../../domain/model/type-catalog';
import type { RoutineType } from '../../domain/model/types';
import { Icon } from '../components/Icon';
import { faBookOpen, faBriefcase, faDumbbell, faShapes, faTriangleExclamation, faUser } from '../icons/fa-solid';
import type { IconDef } from '../icons/types';
import { t } from '../i18n/pt-BR';
import { clockLabel, durationLabel } from './format';

const TYPE_ICONS: Record<IconId, IconDef> = {
  briefcase: faBriefcase,
  'book-open': faBookOpen,
  dumbbell: faDumbbell,
  user: faUser,
  shapes: faShapes,
};

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
const START_TIMES = Array.from({ length: 96 }, (_, i) => i * 15);
const END_TIMES = Array.from({ length: 96 }, (_, i) => (i + 1) * 15);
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

function summary(draft: Draft): string {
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

function noteText(note: DraftNote, draft: Draft, typeName: string): string | null {
  switch (note.code) {
    case 'rounded':
      return note.field === 'minutes'
        ? t('review.note.rounded', { from: durationLabel(note.from), to: durationLabel(note.to) })
        : t('review.note.rounded', { from: clockLabel(note.from), to: clockLabel(note.to) });
    case 'deduced':
      return t(note.field === 'start' ? 'review.note.start' : 'review.note.end', { value: clockLabel(note.value) });
    case 'type-deduced':
      return t('review.note.type', { type: typeName });
    case 'default-priority':
      return t('review.note.priority');
    default: {
      const found = splitMismatch(draft);
      if (!found) return null;
      return t(found.sessions === 1 ? 'review.note.splitOne' : 'review.note.splitMany', {
        requested: durationLabel(found.requested),
        sessions: found.sessions,
        minutes: durationLabel(found.minutes),
        total: durationLabel(found.total),
      });
    }
  }
}

function Select<T extends number | string>(props: {
  label: string;
  value: T | null;
  options: readonly T[];
  text: (value: T) => string;
  empty?: string;
  onChange: (value: T | null) => void;
}) {
  const { label, value, options, text, empty, onChange } = props;
  return (
    <label class="stacked">
      <span>{label}</span>
      <select
        value={value ?? ''}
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

function Editor({ draft, types, onPatch }: { draft: Draft; types: readonly RoutineType[]; onPatch: (patch: DraftPatch) => void }) {
  return (
    <div class="editor">
      <label class="stacked">
        <span>{t('review.field.title')}</span>
        <input class="text-input" type="text" value={draft.title} onInput={(e) => onPatch({ title: e.currentTarget.value })} />
      </label>
      <Select
        label={t('review.field.type')}
        value={draft.typeId}
        options={types.map((x) => x.id)}
        text={(id) => types.find((x) => x.id === id)?.name ?? ''}
        onChange={(typeId) => typeId !== null && onPatch({ typeId })}
      />
      {draft.kind === 'fixed' ? (
        <>
          <fieldset class="question">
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
          <Select label={t('review.field.start')} value={draft.start} options={START_TIMES} text={clockLabel} onChange={(start) => onPatch({ start })} />
          <Select label={t('review.field.end')} value={draft.end} options={END_TIMES} text={clockLabel} onChange={(end) => onPatch({ end })} />
        </>
      ) : (
        <>
          <Select label={t('review.field.minutes')} value={draft.minutes} options={DURATIONS} text={durationLabel} onChange={(minutes) => onPatch({ minutes })} />
          <Select label={t('review.field.sessions')} value={draft.sessions} options={SESSIONS} text={(count) => t('count.times', { count })} onChange={(sessions) => onPatch({ sessions })} />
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

export interface DraftCardProps {
  readonly draft: Draft;
  readonly types: readonly RoutineType[];
  readonly warning: 'conflict' | 'duplicate' | undefined;
  readonly disabled: boolean;
  readonly onChange: (draft: Draft) => void;
  readonly onDiscard: () => void;
}

export function DraftCard({ draft, types, warning, disabled, onChange, onDiscard }: DraftCardProps) {
  // cadastro manual nasce aberto
  const [open, setOpen] = useState(() => draft.title === '' && draft.notes.length === 0);
  const type = types.find((x) => x.id === draft.typeId);
  const typeName = type?.name ?? '';
  const name = cleanTitle(draft.title) || t('review.noName');
  const errors = draftErrors(draft);
  const mismatch = splitMismatch(draft);
  const warn = (message: string) => (
    <p class="warn">
      <Icon icon={faTriangleExclamation} />
      <span>{message}</span>
    </p>
  );

  return (
    <li class="card">
      <div class="card-head">
        <span class={`swatch c-${type?.colorId ?? 'slate'}`}>
          <Icon icon={TYPE_ICONS[type?.iconId ?? 'shapes']} />
        </span>
        <div>
          <h2>{name}</h2>
          <p class="hint">
            {typeName} · {t(`review.kind.${draft.kind}`)}
          </p>
        </div>
      </div>
      <p>{summary(draft)}</p>
      {draft.notes.map((note) => {
        const message = noteText(note, draft, typeName);
        return message === null ? null : <div key={`${note.field}-${note.code}`}>{warn(message)}</div>;
      })}
      {mismatch && draft.kind === 'activity' && (
        <label class="chip">
          <input
            type="checkbox"
            checked={draft.splitAccepted}
            disabled={disabled}
            onChange={(e) => onChange(editDraft(draft, { splitAccepted: e.currentTarget.checked }))}
          />
          <span>{t('review.acceptSplit', { total: durationLabel(mismatch.total) })}</span>
        </label>
      )}
      {warning && warn(t(warning === 'duplicate' ? 'review.warn.duplicate' : 'review.warn.conflict'))}
      {errors.map((code) => (
        <p class="error" key={code}>
          <Icon icon={faTriangleExclamation} />
          <span>{t(`review.error.${code}`)}</span>
        </p>
      ))}
      {draft.excerpt !== '' && (
        <p class="hint">
          <span>{t('review.from')}</span> <mark>{draft.excerpt}</mark>
        </p>
      )}
      <div class="actions">
        <button
          type="button"
          class="btn"
          disabled={disabled}
          aria-expanded={open}
          aria-label={t(open ? 'review.closeItem' : 'review.editItem', { name })}
          onClick={() => setOpen(!open)}
        >
          {t(open ? 'review.close' : 'review.edit')}
        </button>
        <button type="button" class="btn quiet" disabled={disabled} aria-label={t('review.discardItem', { name })} onClick={onDiscard}>
          {t('review.discard')}
        </button>
      </div>
      {open && !disabled && <Editor draft={draft} types={types} onPatch={(patch) => onChange(editDraft(draft, patch))} />}
    </li>
  );
}
