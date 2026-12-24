// T-099: o título (e, na Semana, a linha dos dias) só fica fixo se couber. Com texto grande, nome longo ou tela baixa, o
// que ficaria fixo tomaria a tela: aí rola junto com o conteúdo. As alturas são medidas, não supostas.
import { useLayoutEffect } from 'preact/hooks';

/** Parte máxima da altura da tela que pode ficar fixa em cima. */
const MAX_SHARE = 0.3;

export function useFixedTop(): void {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const height = (selector: string) => document.querySelector<HTMLElement>(selector)?.offsetHeight ?? 0;
    const measure = () => {
      const title = height('.top');
      const total = title + height('.week-day');
      const fixed = total <= window.innerHeight * MAX_SHARE;
      root.toggleAttribute('data-loose-top', !fixed);
      root.style.setProperty('--header-height', `${title}px`);
      root.style.setProperty('--fixed-top', `${fixed ? total : 0}px`);
    };
    const sizes = new ResizeObserver(measure);
    // título e dias aparecem e mudam depois da leitura do banco e na troca de tela
    const watch = () => {
      sizes.disconnect();
      document.querySelectorAll('.top, .week-day').forEach((el) => sizes.observe(el));
      measure();
    };
    const content = new MutationObserver(watch);
    content.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', measure);
    watch();
    return () => {
      content.disconnect();
      sizes.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
}
