// Número no ícone do app instalado (T-079; RF-29, RN-82). Melhor esforço: a API pode não existir ou recusar (iPhone sem
// instalar ou sem permissão). Nunca pede permissão; a contagem dentro do app não depende disto.
type BadgeNavigator = {
  setAppBadge?: (count: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export function setIconBadge(count: number, nav: BadgeNavigator | undefined = globalThis.navigator as BadgeNavigator | undefined): void {
  try {
    void (count > 0 ? nav?.setAppBadge?.(count) : nav?.clearAppBadge?.())?.catch(() => undefined);
  } catch {
    // o navegador recusou na hora: fica só a contagem dentro do app
  }
}
