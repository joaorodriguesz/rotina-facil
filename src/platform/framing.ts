// Proteção anti-moldura (SEC-05): se a página estiver dentro de outra, o app não monta a interface.
// Mitigação PARCIAL de clickjacking: não substitui `frame-ancestors`, que não vale em CSP por <meta>.
export interface FrameWindow {
  readonly top: unknown;
  readonly self: unknown;
}

/** `true` quando não é a janela principal. Na dúvida (acesso bloqueado entre origens), também `true`. */
export function isFramed(win: FrameWindow): boolean {
  try {
    return win.top !== win.self;
  } catch {
    return true;
  }
}
