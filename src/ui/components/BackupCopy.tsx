// "Descartar cópia" (T-060; D-50, SEC-34): só aparece quando há cópia de segurança. Tela 18 e tela de recuperação.
import { useEffect, useState } from 'preact/hooks';
import { discardSafetyCopy, loadSafetyCopy, type SafetyCopy } from '../../app/recovery';
import { faCircleCheck, faCircleXmark, faTriangleExclamation } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { useTapGuard } from '../tap-guard';
import { Icon } from './Icon';

/** `AAAA-MM-DD` -> `DD/MM/AAAA`. */
const shown = (date: string): string => date.split('-').reverse().join('/');

/** `downloadable`: há "Baixar meus dados" (o despejo que leva a cópia) na mesma tela. */
export function BackupCopy({ downloadable = false }: { downloadable?: boolean }) {
  const [copy, setCopy] = useState<SafetyCopy | null>(null);
  const [step, setStep] = useState<'idle' | 'confirm' | 'discarding' | 'done' | 'failed'>('idle');
  useTapGuard(step);

  useEffect(() => {
    let alive = true;
    void loadSafetyCopy()
      .then((loaded) => alive && setCopy(loaded))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  async function discard() {
    setStep('discarding');
    const gone = await discardSafetyCopy().catch(() => false);
    setStep(gone ? 'done' : 'failed');
  }

  if (step === 'done') {
    return (
      <p class="success" role="status">
        <Icon icon={faCircleCheck} />
        <span>{t('backup.discarded')}</span>
      </p>
    );
  }
  if (copy === null) return null;
  const confirming = step === 'confirm' || step === 'discarding';

  return (
    <>
      <h2>{t('backup.title')}</h2>
      <p>{copy.date === null ? t('backup.undated') : t('backup.dated', { date: shown(copy.date) })}</p>
      <p>{t('backup.warning')}</p>
      {step === 'failed' && (
        <p class="error" role="alert">
          <Icon icon={faCircleXmark} />
          <span>{t('backup.failed')}</span>
        </p>
      )}
      {!copy.canDiscard && <p class="hint">{t('backup.readOnly')}</p>}
      {copy.canDiscard && !confirming && (
        <button type="button" class="btn" onClick={() => setStep('confirm')}>
          {t('backup.discard')}
        </button>
      )}
      {confirming && (
        <>
          <p class="error">
            <Icon icon={faTriangleExclamation} />
            <span>{t(downloadable ? 'backup.confirmTextDownload' : 'backup.confirmText')}</span>
          </p>
          <button type="button" class="btn" disabled={step === 'discarding'} onClick={() => setStep('idle')}>
            {t('backup.cancel')}
          </button>
          <button type="button" class="btn danger" disabled={step === 'discarding'} onClick={() => void discard()}>
            {t('backup.confirm')}
          </button>
        </>
      )}
    </>
  );
}
