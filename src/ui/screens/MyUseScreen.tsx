// Tela 18, "Meu uso", (T-045, T-049; RF-18, RF-23, RN-76, R-19, SEC-30). Sem a taxa H3 (D-81). Nada é enviado.
import { useEffect, useState } from 'preact/hooks';
import { loadStorageReport, loadUseStats, type StorageReport } from '../../app/my-use';
import type { UseStats } from '../../domain/rules/use-stats';
import { BackupCopy } from '../components/BackupCopy';
import { Icon } from '../components/Icon';
import { Repair } from '../components/Repair';
import { Screen } from '../components/Screen';
import { UseStatsSection } from '../components/UseStatsSection';
import { faArrowLeft, faCircleCheck, faCircleInfo, faCircleXmark, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';

const PERSIST: Record<StorageReport['persist'], { title: MessageKey; text: MessageKey; icon: typeof faCircleInfo; tone: string }> = {
  granted: { title: 'myUse.granted', text: 'myUse.grantedText', icon: faCircleCheck, tone: 'success' },
  denied: { title: 'myUse.denied', text: 'myUse.deniedText', icon: faCircleXmark, tone: 'error' },
  'not-asked': { title: 'myUse.notAsked', text: 'myUse.notAskedText', icon: faCircleInfo, tone: 'status-line' },
  unavailable: { title: 'myUse.unavailable', text: 'myUse.unavailableText', icon: faCircleInfo, tone: 'status-line' },
};

function usedLabel(bytes: number): string {
  const megabytes = bytes / 1_000_000;
  if (megabytes < 0.1) return t('myUse.usedSmall');
  return t('myUse.usedValue', { value: megabytes.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) });
}

export function MyUseScreen() {
  // `undefined` = carregando; `null` = erro
  const [report, setReport] = useState<StorageReport | null | undefined>(undefined);
  const [stats, setStats] = useState<UseStats | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setReport(undefined);
    setStats(undefined);
    void Promise.all([loadStorageReport(), loadUseStats()]).then(([loaded, use]) => {
      if (!alive) return;
      setReport(loaded);
      setStats(use);
    });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const persist = report ? PERSIST[report.persist] : null;

  return (
    <Screen title={t('myUse.title')}>
      <div class="stack">
        <a class="btn quiet back" href="#/mais">
          <Icon icon={faArrowLeft} />
          <span>{t('more.title')}</span>
        </a>
        {report === undefined && (
          <p class="hint" role="status">
            {t('items.loading')}
          </p>
        )}
        {report === null && (
          <>
            <p class="error" role="alert">
              <Icon icon={faTriangleExclamation} />
              <span>{t('myUse.loadFailed')}</span>
            </p>
            <button type="button" class="btn" onClick={() => setAttempt(attempt + 1)}>
              {t('review.retry')}
            </button>
          </>
        )}
        {report && persist && (
          <>
            {stats ? (
              <UseStatsSection stats={stats} />
            ) : (
              <p class="error" role="alert">
                <Icon icon={faTriangleExclamation} />
                <span>{t('myUse.statsFailed')}</span>
              </p>
            )}
            <h2>{t('myUse.protection')}</h2>
            <p class={persist.tone}>
              <Icon icon={persist.icon} />
              <span>{t(persist.title)}</span>
            </p>
            <p>{t(persist.text)}</p>
            <p>{t('myUse.notBackup')}</p>
            <p>{t('myUse.iphone')}</p>
            <a class="btn" href="#/exportar">
              {t('exchange.title')}
            </a>
            {report.usedBytes !== null && (
              <>
                <h2>{t('myUse.used')}</h2>
                <p>{usedLabel(report.usedBytes)}</p>
              </>
            )}
          </>
        )}
        <Repair />
        <BackupCopy />
        <p class="hint">{t('myUse.local')}</p>
      </div>
    </Screen>
  );
}
