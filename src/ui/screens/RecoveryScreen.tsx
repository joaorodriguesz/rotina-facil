// Tela de recuperação (T-060; UX 18, DATA_MODEL "despejo bruto", SEC-34, SEC-35, D-63): o que houve e as saídas.
import { useState } from 'preact/hooks';
import { downloadRawData } from '../../app/recovery';
import type { Startup, StartupCause } from '../../app/startup';
import { BackupCopy } from '../components/BackupCopy';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faCircleCheck, faCircleXmark, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';

const CAUSE: Record<StartupCause, MessageKey> = {
  migration: 'recovery.migration',
  'not-verified': 'recovery.notVerified',
  newer: 'recovery.newer',
  'other-window': 'recovery.otherWindow',
};

export function RecoveryScreen({ startup }: { startup: Exclude<Startup, { kind: 'ok' }> }) {
  // `undefined` = ainda não baixou; `null` = falhou
  const [file, setFile] = useState<string | null | undefined>(undefined);

  if (startup.kind === 'blocked') {
    return (
      <Screen title={t('recovery.blockedTitle')}>
        <div class="stack">
          <p role="status">{t('recovery.blockedText')}</p>
        </div>
      </Screen>
    );
  }

  return (
    <Screen title={t('recovery.title')}>
      <div class="stack">
        <p class="error" role="alert">
          <Icon icon={faTriangleExclamation} />
          <span>{t(CAUSE[startup.cause])}</span>
        </p>
        <button type="button" class="btn primary" onClick={() => window.location.reload()}>
          {t('recovery.retry')}
        </button>
        <h2>{t('recovery.dataTitle')}</h2>
        <p>{t('recovery.dataWarning')}</p>
        <p>{t('recovery.dataNoImport')}</p>
        <button type="button" class="btn" onClick={() => void downloadRawData().then(setFile, () => setFile(null))}>
          {t('recovery.download')}
        </button>
        {file === null && (
          <p class="error" role="alert">
            <Icon icon={faCircleXmark} />
            <span>{t('recovery.downloadFailed')}</span>
          </p>
        )}
        {file && (
          <p class="success" role="status">
            <Icon icon={faCircleCheck} />
            <span>{t('recovery.downloaded', { name: file })}</span>
          </p>
        )}
        <BackupCopy />
      </div>
    </Screen>
  );
}
