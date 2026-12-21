export const a = () => <a href="#/hoje">Hoje</a>;
export const b = () => <img src='icons/check.svg' alt="" />;
export function c(el: HTMLAnchorElement) { el.href = '#/semana'; }
export function d(el: Element) { el.setAttribute('href', '#/mais'); el.setAttribute('aria-label', 'Mais'); }
export const e = () => window.open('https://exemplo.invalid/');
export const hrefAsName = 'href'; // nome de variável/texto: não é atributo
export const f = (src: string) => src.length;
export const g = () => <a href = "#/hoje">Hoje</a>;
export function h(el: HTMLAnchorElement) { el['href'] = '#/semana'; }
export function i(valor: string) { const src = valor; return src; }
