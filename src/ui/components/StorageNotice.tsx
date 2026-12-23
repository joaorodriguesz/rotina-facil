// Tela 19, estados de erro do armazenamento (T-044; RF-18, RN-75): aparecem onde a pessoa está, sem tirar o que ela digitou.
import { useEffect, useState } from 'preact/hooks';
import { getStorageStatus, subscribeStorageStatus } from '../../app/storage-status';
import { faTriangleExclamation } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { Icon } from './Icon';

interface Props {
  /** Gancho da exportação (T-054/T-058). Sem ele não há botão: a mensagem diz que ainda não dá para exportar. */
  readonly onExport?: () => void;
}

export function StorageNotice({ onExport }: Props) {
  const [status, setStatus] = useState(getStorageStatus);
  useEffect(() => {
    const unsubscribe = subscribeStorageStatus(setStatus);
    setStatus(getStorageStatus()); // pode ter mudado entre o primeiro desenho e a assinatura
    return unsubscribe;
  }, []);
  return (
    <>
      {status.readOnly && (
        <div class="storage-notice" role="status">
          <Icon icon={faTriangleExclamation} />
          <div>
            <p>{t('storage.readOnly')}</p>
            <button type="button" class="btn" onClick={() => window.location.reload()}>
              {t('storage.reload')}
            </button>
          </div>
        </div>
      )}
      {status.full && (
        <div class="storage-notice full" role="alert">
          <Icon icon={faTriangleExclamation} />
          <div>
            <p>{t('storage.full')}</p>
            {onExport ? (
              <button type="button" class="btn" onClick={onExport}>
                {t('storage.export')}
              </button>
            ) : (
              <p>{t('storage.noExport')}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
