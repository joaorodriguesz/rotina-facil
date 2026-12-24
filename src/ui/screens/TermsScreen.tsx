// Termos de uso e privacidade (T-102): o aceite, antes de qualquer tela, e a releitura em "Mais". Sem aceitar, a única
// saída com os dados é exportar; nada é apagado.
import { useState } from 'preact/hooks';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faArrowLeft } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useTapGuard } from '../tap-guard';
import { ExportSection } from './ExchangeScreen';

/** Linhas `terms.1` a `terms.N`. */
const LINES = 12;

function TermsText() {
  return (
    <>
      <ul class="steps">
        {Array.from({ length: LINES }, (_, i) => (
          <li key={i}>{t(`terms.${i + 1}` as MessageKey)}</li>
        ))}
      </ul>
      <p class="credit">{t('terms.credit')}</p>
    </>
  );
}

export function TermsGate({ onAccept }: { onAccept: () => void }) {
  const [exporting, setExporting] = useState(false);
  useTapGuard(exporting ? 'export' : 'terms');
  if (exporting) {
    return (
      <Screen title={t('terms.export')}>
        <div class="stack exchange">
          <button type="button" class="btn quiet back" onClick={() => setExporting(false)}>
            <Icon icon={faArrowLeft} />
            <span>{t('terms.back')}</span>
          </button>
          <ExportSection withInterval={false} />
        </div>
      </Screen>
    );
  }
  return (
    <Screen title={t('terms.title')}>
      <div class="stack">
        <TermsText />
      </div>
      {/* presos embaixo: o texto rola e os botões continuam ao alcance */}
      <div class="terms-actions">
        <button type="button" class="btn primary" onClick={onAccept}>
          {t('terms.accept')}
        </button>
        <button type="button" class="btn quiet" onClick={() => setExporting(true)}>
          {t('terms.export')}
        </button>
      </div>
    </Screen>
  );
}

export function TermsScreen() {
  return (
    <Screen title={t('terms.title')}>
      <div class="stack">
        <a class="btn quiet back" href="#/sobre">
          <Icon icon={faArrowLeft} />
          <span>{t('about.menu')}</span>
        </a>
        <TermsText />
      </div>
    </Screen>
  );
}
