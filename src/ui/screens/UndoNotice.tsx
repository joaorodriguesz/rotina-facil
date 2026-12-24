// Aviso com "Desfazer" (T-041; RF-17): 10 s na tela; com o foco do teclado nele, só sai quando o foco sair.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { UndoStep, WeekErrorCode } from '../../app/week-adjust';
import { t, type MessageKey } from '../i18n/pt-BR';

const UNDO_MS = 10_000;

export interface Notice {
  readonly message: MessageKey;
  readonly undo: UndoStep;
  /** O foco fica onde está (reordenar pelo teclado segue na alça); o "Desfazer" continua alcançável. */
  readonly keepFocus?: boolean;
}

const undoMessage = (code: WeekErrorCode): MessageKey => {
  if (code === 'UNDO_CONFLICT') return 'undo.conflict';
  if (code === 'ACTIVITY_NOT_FOUND') return 'undo.activityGone';
  if (code === 'SESSION_OVER_FIXED') return 'undo.overFixed';
  return code === 'WEEK_FROZEN' ? 'undo.frozen' : 'undo.failed';
};

interface Props {
  readonly notice: Notice | null;
  readonly onUndone: () => void;
  /** O botão vai sair da tela com o foco nele: quem chama leva o foco a um alvo estável, para não cair no `body`. */
  readonly onFocusLost: () => void;
}

export function UndoNotice({ notice, onUndone, onFocusLost }: Props) {
  const [state, setState] = useState<{ readonly of: Notice; readonly result: MessageKey | 'gone' } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const expired = useRef(false);
  const busy = useRef(false);
  const current = state !== null && state.of === notice ? state.result : null;

  useEffect(() => {
    if (!notice) return;
    expired.current = false;
    busy.current = false;
    // o botão é fixo na tela: sem rolar, senão o `scroll-padding` tira da vista o que a pessoa tocou
    if (!notice.keepFocus) button.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => {
      expired.current = true;
      if (button.current?.matches(':focus-visible')) return;
      if (button.current && document.activeElement === button.current) onFocusLost();
      setState((s) => (s?.of === notice ? s : { of: notice, result: 'gone' }));
    }, UNDO_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const undo = () => {
    if (!notice || busy.current) return;
    busy.current = true;
    void notice.undo().then((result) => {
      // o toque pode não focar o botão: aí o foco já está no `body`
      if (document.activeElement === button.current || document.activeElement === document.body) {
        expired.current = false; // o `blur` da saída não pode apagar o resultado
        onFocusLost();
      }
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
