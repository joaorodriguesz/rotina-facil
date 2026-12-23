// Tela 17 (T-062; RF-24, RN-72, RN-76): faixa discreta no Início e na Semana. Não bloqueia o uso; some ao exportar.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { loadExportReminder, snoozeExportReminder, SNOOZE_DAYS, type ExportReminder as Reminder } from '../../app/export-reminder';
import { getStorageStatus, subscribeStorageStatus } from '../../app/storage-status';
import { faCircleCheck, faTriangleExclamation } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { useTapGuard } from '../tap-guard';
import { Icon } from './Icon';

function title(days: number | null): string {
  if (days === null) return t('reminder.never');
  return days === 1 ? t('reminder.oneDay') : t('reminder.days', { days });
}

export function ExportReminder() {
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [step, setStep] = useState<'ask' | 'snoozed' | 'failed'>('ask');
  const [readOnly, setReadOnly] = useState(() => getStorageStatus().readOnly);
  const done = useRef<HTMLParagraphElement>(null);
  useTapGuard(`${reminder !== null} ${step}`);

  useEffect(() => {
    const unsubscribe = subscribeStorageStatus((status) => setReadOnly(status.readOnly));
    setReadOnly(getStorageStatus().readOnly);
    return unsubscribe;
  }, []);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      void loadExportReminder()
        .then((next) => {
          if (!alive) return;
          setReminder(next);
          // releitura: a confirmação do adiamento anterior não vale para o lembrete seguinte
          setStep('ask');
        })
        .catch(() => undefined);
    };
    load();
    // app que ficou aberto de um dia para o outro: relê ao voltar
    document.addEventListener('visibilitychange', load);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', load);
    };
  }, []);
  // o botão "Depois" sai da tela: o foco vai para o que aconteceu
  useLayoutEffect(() => {
    if (step === 'snoozed') done.current?.focus({ preventScroll: true });
  }, [step]);

  // aba só para leitura já tem o próprio aviso e não consegue adiar
  if (reminder === null || readOnly) return null;

  async function later() {
    const saved = await snoozeExportReminder().catch(() => null);
    setStep(saved?.ok ? 'snoozed' : 'failed');
  }

  if (step === 'snoozed') {
    return (
      <div class="storage-notice">
        <Icon icon={faCircleCheck} />
        <p role="status" tabIndex={-1} ref={done}>
          {t('reminder.snoozed', { days: SNOOZE_DAYS })}
        </p>
      </div>
    );
  }
  return (
    <section class="storage-notice export-reminder" aria-label={t('reminder.label')}>
      <Icon icon={faTriangleExclamation} />
      <div>
        <p>
          <strong>{title(reminder.days)}</strong>
        </p>
        <p>{t('reminder.text')}</p>
        {reminder.ios && <p>{t('reminder.iphone')}</p>}
        {step === 'failed' && (
          <p class="error" role="alert">
            {t('reminder.snoozeFailed')}
          </p>
        )}
        <div class="reminder-actions">
          <a class="btn primary" href="#/exportar">
            {t('reminder.export')}
          </a>
          <button type="button" class="btn" onClick={() => void later()}>
            {t('reminder.later')}
          </button>
        </div>
      </div>
    </section>
  );
}
