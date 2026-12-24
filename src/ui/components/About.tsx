// "Sobre e privacidade", em "Mais" (T-084; D-52, SEC-33). O passo a passo de instalação fica na tela "Instalar no celular".
import { t } from '../i18n/pt-BR';

export function About() {
  return (
    <section class="stack about" aria-labelledby="about-title">
      <h2 id="about-title">{t('about.title')}</h2>
      <p>{t('about.stage')}</p>
      <ul class="steps">
        <li>{t('about.local')}</li>
        <li>{t('about.github')}</li>
        <li>{t('about.storage')}</li>
        <li>{t('about.files')}</li>
        <li>{t('about.sensitive')}</li>
      </ul>
      <p>{t('about.install')}</p>
      <a class="btn" href="#/instalar">
        {t('about.installLink')}
      </a>
    </section>
  );
}
