// Instalação na tela inicial (T-068; RF-20). O Chromium oferece o pedido por `beforeinstallprompt`, que é guardado e só
// é mostrado quando a pessoa toca no botão. Sem o evento (iPhone e outros), valem as instruções da tela. Nada é gravado.
export interface InstallState {
  /** Aberto pelo ícone (ou acabou de instalar). */
  readonly installed: boolean;
  /** O navegador ofereceu o pedido e ele ainda não foi usado. */
  readonly canPrompt: boolean;
}

interface PromptEvent extends Event {
  prompt(): Promise<unknown>;
}

export interface InstallWindow extends EventTarget {
  matchMedia?: (query: string) => { readonly matches: boolean };
  navigator?: object;
}

export function createInstall(win: InstallWindow | undefined) {
  let pending: PromptEvent | null = null;
  let installedNow = false;
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((listener) => listener());
  const standalone = () =>
    win?.matchMedia?.('(display-mode: standalone)').matches === true || (win?.navigator as { standalone?: boolean } | undefined)?.standalone === true;
  return {
    /** Chamar ao abrir o app: o evento pode chegar antes de qualquer tela. */
    watch(): void {
      win?.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault(); // sem o convite automático do navegador: só ao toque
        pending = event as PromptEvent;
        changed();
      });
      win?.addEventListener('appinstalled', () => {
        pending = null;
        installedNow = true;
        changed();
      });
    },
    state: (): InstallState => ({ installed: installedNow || standalone(), canPrompt: pending !== null }),
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Só dentro de um toque. O pedido vale uma vez. */
    async prompt(): Promise<void> {
      const event = pending;
      if (!event) return;
      pending = null;
      try {
        await event.prompt();
      } catch {
        // o navegador recusou: ficam as instruções pelo menu
      }
      changed();
    },
  };
}

export const install = createInstall(typeof window === 'undefined' ? undefined : window);
