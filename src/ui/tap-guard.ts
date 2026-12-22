// Guarda contra o toque duplo que "atravessa" uma troca de tela (T-042, T-043). Quando algo aparece ou some sob o dedo
// (folha, rota, botões), o segundo toque no MESMO ponto é ignorado por um instante. Só vale para ponteiro (`detail > 0`):
// Enter, Espaço e a ativação por leitor de tela chegam com `detail` 0 e passam. Tocar em outro ponto também passa e encerra a guarda.
import { useLayoutEffect } from 'preact/hooks';

const GUARD_MS = 500;
/** Distância (px) até onde o segundo toque conta como repetição do primeiro. */
const RADIUS_PX = 40;
/** Só há o que proteger se o toque veio pouco antes da troca (gravar pode demorar um pouco). */
const RECENT_MS = 1500;

let last: { readonly x: number; readonly y: number; readonly at: number } | null = null;
let guard: { readonly x: number; readonly y: number; readonly until: number } | null = null;

/** Chamar quando o que está sob o dedo acabou de trocar. */
export function armTapGuard(): void {
  const now = performance.now();
  if (last && now - last.at < RECENT_MS) guard = { x: last.x, y: last.y, until: now + GUARD_MS };
}

/** Arma ao montar, ao desmontar e a cada mudança de `key`. */
export function useTapGuard(key: string): void {
  useLayoutEffect(() => {
    armTapGuard();
    return armTapGuard;
  }, [key]);
}

function filter(event: MouseEvent): void {
  if (event.detail === 0) return;
  const now = performance.now();
  if (guard && now < guard.until && Math.hypot(event.clientX - guard.x, event.clientY - guard.y) <= RADIUS_PX) {
    // `mousedown` também: sem isso o segundo toque ainda focaria um campo ou abriria uma lista
    event.preventDefault();
    event.stopImmediatePropagation();
  } else if (event.type === 'click') {
    // um toque aceito em outro lugar encerra a guarda: o próximo no ponto antigo já não é repetição (Desfazer, Aceitar)
    guard = null;
    last = { x: event.clientX, y: event.clientY, at: now };
  }
}

/** Um ouvinte só, na captura: vale para o app inteiro, sem tratar botão por botão. */
export function installTapGuard(): () => void {
  const types = ['mousedown', 'click'] as const;
  types.forEach((type) => window.addEventListener(type, filter, true));
  return () => types.forEach((type) => window.removeEventListener(type, filter, true));
}
