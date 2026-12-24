// Tela 24, confirmação (T-061; D-32, SEC-05, SEC-29): o que apaga, o que não apaga, a palavra digitada e "Cancelar" em foco.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { setStartup } from '../../app/startup';
import { claimWriterRole } from '../../app/storage-status';
import { faTrashCan, faTriangleExclamation } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { BackupCopy } from './BackupCopy';
import { Icon } from './Icon';

interface Props {
  readonly onCancel: () => void;
  /** Dentro da tela de recuperação: os dados não abriram, então não há exportar nem o bloco da cópia (já está lá). */
  readonly recovery?: boolean;
}

export function EraseConfirm({ onCancel, recovery = false }: Props) {
  // `undefined` = ainda perguntando se esta aba pode gravar
  const [writer, setWriter] = useState<boolean | undefined>(undefined);
  const [word, setWord] = useState('');
  const cancel = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => cancel.current?.focus(), []);
  useEffect(() => {
    let alive = true;
    void claimWriterRole().then((answer) => alive && setWriter(answer));
    return () => {
      alive = false;
    };
  }, []);

  const typed = word.trim().toUpperCase() === t('erase.word');

  return (
    <>
      <p>
        <strong>{t('erase.what')}</strong>
      </p>
      <p>{t('erase.limits')}</p>
      <p>{t('erase.otherWindows')}</p>
      <p>{t('erase.lastResort')}</p>
      {!recovery && (
        <>
          <BackupCopy />
          <a class="btn primary" href="#/exportar">
            {t('erase.exportFirst')}
          </a>
        </>
      )}
      <label class="field">
        {t('erase.confirmLabel')}
        <input
          type="text"
          class="erase-word"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck={false}
          value={word}
          onInput={(event) => setWord(event.currentTarget.value)}
        />
      </label>
      {writer === false && (
        <>
          <p class="error" role="alert">
            <Icon icon={faTriangleExclamation} />
            <span>{t('erase.readOnly')}</span>
          </p>
          <button type="button" class="btn" onClick={() => window.location.reload()}>
            {t('storage.reload')}
          </button>
        </>
      )}
      <button type="button" class="btn danger" disabled={!typed || writer !== true} onClick={() => setStartup({ kind: 'erase' })}>
        <Icon icon={faTrashCan} />
        <span>{t('erase.confirm')}</span>
      </button>
      <button ref={cancel} type="button" class="btn" onClick={onCancel}>
        {t('erase.cancel')}
      </button>
    </>
  );
}
