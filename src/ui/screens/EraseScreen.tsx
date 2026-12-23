// Tela 24 (T-061): a confirmação, e o andamento, que toma o app inteiro até terminar (SEC-28).
import { useEffect, useState } from 'preact/hooks';
import { eraseEverything, type EraseOutcome } from '../../app/erase';
import { EraseConfirm } from '../components/EraseConfirm';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faArrowLeft, faCircleXmark, faTriangleExclamation } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { reloadAfterImport } from '../import-notice';
import { useTapGuard } from '../tap-guard';

const toExchange = () => void (window.location.hash = '#/exportar');

export function EraseScreen() {
  return (
    <Screen title={t('erase.title')}>
      <div class="stack">
        <a class="btn quiet back" href="#/exportar">
          <Icon icon={faArrowLeft} />
          <span>{t('exchange.title')}</span>
        </a>
        <EraseConfirm onCancel={toExchange} />
      </div>
    </Screen>
  );
}

type Step = { readonly kind: 'erasing' | 'closing' } | Exclude<EraseOutcome, { kind: 'done' }>;

export function EraseProgress() {
  const [step, setStep] = useState<Step>({ kind: 'erasing' });
  const [attempt, setAttempt] = useState(0);
  useTapGuard(step.kind);

  useEffect(() => {
    let alive = true;
    setStep({ kind: 'erasing' });
    void eraseEverything({ onBlocked: () => alive && setStep({ kind: 'closing' }) }).then((outcome) => {
      if (!alive) return;
      if (outcome.kind === 'done') reloadAfterImport('erased', '#/inicio');
      else setStep(outcome);
    });
    return () => {
      alive = false;
    };
  }, [attempt]);

  return (
    <Screen title={t(step.kind === 'failed' ? 'erase.failedTitle' : 'erase.title')}>
      <div class="stack">
        {(step.kind === 'erasing' || step.kind === 'closing') && (
          <p role="status">{t(step.kind === 'closing' ? 'erase.closing' : 'erase.erasing')}</p>
        )}
        {step.kind === 'read-only' && (
          <>
            <p class="error" role="alert">
              <Icon icon={faTriangleExclamation} />
              <span>{t('erase.busyElsewhere')}</span>
            </p>
            {/* só uma recarga pergunta de novo quem é a janela principal */}
            <button type="button" class="btn primary" onClick={() => window.location.reload()}>
              {t('erase.retry')}
            </button>
          </>
        )}
        {step.kind === 'failed' && (
          <>
            <div class="stack" role="alert">
              <p class="error">
                <Icon icon={faCircleXmark} />
                <span>{t(step.blocked ? 'erase.failedBlocked' : 'erase.failedOther')}</span>
              </p>
              <p>{t(step.stage === 'copy' ? 'erase.leftCopy' : 'erase.leftData')}</p>
            </div>
            <p>{t('erase.locked')}</p>
            <button type="button" class="btn primary" onClick={() => setAttempt(attempt + 1)}>
              {t('erase.retry')}
            </button>
          </>
        )}
        {step.kind !== 'erasing' && step.kind !== 'closing' && <p>{t('erase.lastResort')}</p>}
      </div>
    </Screen>
  );
}
