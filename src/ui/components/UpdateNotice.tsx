// Tela 19, "nova versão" (T-066; RF-20, RN-74): a troca só acontece ao toque em "Atualizar".
import { useEffect, useState } from 'preact/hooks';
import { getUpdateStatus, requestUpdate, subscribeUpdate } from '../../app/update';
import { faCircleInfo } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { Icon } from './Icon';

export function UpdateNotice() {
  const [status, setStatus] = useState(getUpdateStatus);
  useEffect(() => {
    const unsubscribe = subscribeUpdate(setStatus);
    setStatus(getUpdateStatus()); // pode ter mudado entre o primeiro desenho e a assinatura
    return unsubscribe;
  }, []);
  if (status === 'none') return null;
  return (
    <div class="storage-notice" role="status">
      <Icon icon={faCircleInfo} />
      <div>
        <p>{t(`update.${status}`)}</p>
        {status !== 'applying' && (
          <button type="button" class="btn" onClick={() => void requestUpdate()}>
            {t('update.button')}
          </button>
        )}
      </div>
    </div>
  );
}
