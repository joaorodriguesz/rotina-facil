// "Sobre", em "Mais" (T-102): privacidade, releitura dos termos, instalação e créditos.
import { About } from '../components/About';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faArrowLeft } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';

export function AboutScreen() {
  return (
    <Screen title={t('about.menu')}>
      <div class="stack">
        <a class="btn quiet back" href="#/mais">
          <Icon icon={faArrowLeft} />
          <span>{t('more.title')}</span>
        </a>
        <About />
        <a class="btn" href="#/termos">
          {t('terms.title')}
        </a>
      </div>
      <p class="credit">{t('terms.credit')}</p>
      {/* Atribuição exigida pela licença CC BY 4.0 dos ícones (D-40). */}
      <p class="credit">{t('more.iconCredit')}</p>
      <p class="credit">{t('more.iconLicense')}</p>
    </Screen>
  );
}
