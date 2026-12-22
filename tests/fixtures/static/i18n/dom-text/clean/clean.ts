import { t } from './i18n/pt-BR';
export function f(el: HTMLElement, name: string) {
  el.textContent = name;
  el.textContent = '';
  el.setAttribute('aria-label', t('nav.label'));
  el.setAttribute('data-state', 'open');
  document.documentElement.dataset.framed = 'true';
}
