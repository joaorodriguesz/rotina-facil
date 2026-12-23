// Aviso depois de importar (T-058) ou de apagar tudo (T-061), já na página recarregada.
import { useState } from 'preact/hooks';
import { faCircleCheck, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { takeImportNotice, type ImportNotice } from '../import-notice';
import { Icon } from './Icon';

const TEXT: Record<ImportNotice, MessageKey> = {
  ok: 'exchange.done',
  'backup-pending': 'exchange.error.BACKUP_DISCARD_FAILED',
  unverified: 'exchange.error.IMPORT_NOT_VERIFIED',
  erased: 'erase.done',
};

export function ImportedNotice() {
  const [notice, setNotice] = useState(takeImportNotice);
  if (!notice) return null;
  const bad = notice === 'unverified';
  return (
    <div class={bad ? 'storage-notice full' : 'storage-notice'} role={bad ? 'alert' : 'status'}>
      <Icon icon={bad ? faTriangleExclamation : faCircleCheck} />
      <div>
        <p>{t(TEXT[notice])}</p>
        <button type="button" class="btn" onClick={() => setNotice(null)}>
          {t('exchange.understood')}
        </button>
      </div>
    </div>
  );
}
