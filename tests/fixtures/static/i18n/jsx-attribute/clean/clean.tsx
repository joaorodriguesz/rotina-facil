import { t } from './i18n/pt-BR';
declare const Card: (p: { variant: string; class: string; title: string }) => null;
export const A = () => (
  <div id="main" class="app" data-kind="box">
    <a href="#/semana" rel="noopener" aria-current="page" aria-label={t('nav.week')}>
      <svg viewBox="0 0 1 1" aria-hidden="true">
        <path d="M0 0h1z" />
      </svg>
    </a>
    <input type="hidden" name="token" value="abc" />
    <input type="radio" value="semana" />
    <option value="dia">{t('nav.day')}</option>
    <img alt="" />
    <Card variant="primary" class="card" title={t('nav.day')} />
  </div>
);
