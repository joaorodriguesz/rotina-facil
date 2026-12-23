// "Reparar o app" (T-067; UX 18): tela "Meu uso" e tela de recuperação. Só arquivos do app; os dados ficam.
import { useEffect, useState } from 'preact/hooks';
import { repairApp } from '../../app/repair';
import { faCircleCheck, faCircleXmark } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useTapGuard } from '../tap-guard';
import { Icon } from './Icon';

const PROBLEM: Partial<Record<string, MessageKey>> = {
  offline: 'repair.offline',
  'other-window': 'repair.otherWindow',
  unsaved: 'repair.unsaved',
  failed: 'repair.failed',
};

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    sync();
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  return online;
}

export function Repair() {
  const [step, setStep] = useState('idle');
  const online = useOnline();
  useTapGuard(step);
  const problem = PROBLEM[step];
  const confirming = step === 'confirm';
  const busy = step === 'running' || step === 'done';

  async function run() {
    setStep('running');
    const result = await repairApp().catch(() => 'failed' as const);
    setStep(result);
    if (result === 'done') window.location.reload();
  }

  return (
    <>
      <h2>{t('repair.button')}</h2>
      <p>{t('repair.text')}</p>
      {!online && <p class="hint">{t('repair.offline')}</p>}
      {problem && online && (
        <p class="error" role="alert">
          <Icon icon={faCircleXmark} />
          <span>{t(problem)}</span>
        </p>
      )}
      {busy && (
        <p class={step === 'done' ? 'success' : 'status-line'} role="status">
          {step === 'done' && <Icon icon={faCircleCheck} />}
          <span>{t(step === 'done' ? 'repair.done' : 'repair.running')}</span>
        </p>
      )}
      {!confirming && !busy && (
        <button type="button" class="btn" disabled={!online} onClick={() => setStep('confirm')}>
          {t('repair.button')}
        </button>
      )}
      {confirming && (
        <>
          <p>{t('repair.confirm')}</p>
          <button type="button" class="btn primary" disabled={!online} onClick={() => void run()}>
            {t('repair.yes')}
          </button>
          <button type="button" class="btn" onClick={() => setStep('idle')}>
            {t('repair.cancel')}
          </button>
        </>
      )}
    </>
  );
}
