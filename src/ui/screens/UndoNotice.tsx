// Aviso com "Desfazer" (T-041; RF-17): 10 s na tela; com o foco do teclado nele, só sai quando o foco sair.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { UndoStep, WeekErrorCode } from '../../app/week-adjust';
import { t, type MessageKey } from '../i18n/pt-BR';

const UNDO_MS = 10_000;

export interface Notice {
  readonly message: MessageKey;
  readonly undo: UndoStep;
}

const undoMessage = (code: WeekErrorCode): MessageKey => {
  if (code === 'UNDO_CONFLICT') return 'undo.conflict';
  if (code === 'ACTIVITY_NOT_FOUND') return 'undo.activityGone';
  if (code === 'SESSION_OVER_FIXED') return 'undo.overFixed';
  return code === 'WEEK_FROZEN' ? 'undo.frozen' : 'undo.failed';
};

export function UndoNotice({ notice, onUndone }: { notice: Notice | null; onUndone: () => void }) {
  const [state, setState] = useState<{ readonly of: Notice; readonly result: MessageKey | 'gone' } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const expired = useRef(false);
  const busy = useRef(false);
  const current = state !== null && state.of === notice ? state.result : null;

  useEffect(() => {
    if (!notice) return;
    expired.current = false;
    busy.current = false;
    button.current?.focus();
    const timer = setTimeout(() => {
      expired.current = true;
      if (!button.current?.matches(':focus-visible')) setState((s) => (s?.of === notice ? s : { of: notice, result: 'gone' }));
    }, UNDO_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const undo = () => {
    if (!notice || busy.current) return;
    busy.current = true;
    void notice.undo().then((result) => {
      setState({ of: notice, result: result === 'undone' ? 'undo.done' : undoMessage(result) });
      onUndone();
    });
  };

  const text = !notice || current === 'gone' ? null : t(current ?? notice.message);
  return (
    <div class={text === null ? 'notice' : 'notice on'}>
      <p role="status">{text}</p>
      {text !== null && current === null && (
        <button
          ref={button}
          type="button"
          class="btn"
          onClick={undo}
          onBlur={() => expired.current && setState({ of: notice!, result: 'gone' })}
        >
          {t('undo.action')}
        </button>
      )}
    </div>
  );
}
