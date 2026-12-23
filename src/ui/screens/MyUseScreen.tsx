// Tela 18, "Meu uso", base (T-045; RF-18, RN-76, R-19, SEC-30). Sem estatísticas (T-049). Nada é enviado.
import { useEffect, useState } from 'preact/hooks';
import { loadStorageReport, type StorageReport } from '../../app/my-use';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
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

/** T-067: aqui entra "Reparar o app". Nada aparece até a função existir. */
const RepairSection = () => null;
/** T-060: aqui entra "Descartar cópia", só quando houver cópia de segurança. */
const BackupSection = () => null;

export function MyUseScreen() {
  // `undefined` = carregando; `null` = erro
  const [report, setReport] = useState<StorageReport | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setReport(undefined);
    void loadStorageReport().then((loaded) => alive && setReport(loaded));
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
        <RepairSection />
        <BackupSection />
        <p class="hint">{t('myUse.local')}</p>
      </div>
    </Screen>
  );
}
