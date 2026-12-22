// Cartão de um item da revisão (tela 06; RF-05, RF-06). Os campos e o resumo vêm de `ItemFields` (comuns à tela 12).
// Nomes de tipo e trechos são dados da pessoa: só como texto (SEC-01).
import { useState } from 'preact/hooks';
import { cleanTitle, draftErrors, editDraft, splitMismatch, type Draft, type DraftNote } from '../../app/review';
import type { RoutineType } from '../../domain/model/types';
import { Icon } from '../components/Icon';
import { faShapes, faTriangleExclamation } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { clockLabel, durationLabel } from './format';
import { Editor, summary, TYPE_ICONS } from './ItemFields';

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
