// T-068 (RF-20): o pedido de instalação só sai quando a pessoa toca, e uma vez.
import { describe, expect, it, vi } from 'vitest';
import { createInstall } from '../../src/platform/install';

const offer = () => Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: vi.fn(() => Promise.resolve()) });

describe('install', () => {
  it('guarda o pedido do navegador, sem mostrar, e usa uma vez só', async () => {
    const win = new EventTarget();
    const install = createInstall(win);
    const listener = vi.fn();
    install.subscribe(listener);
    install.watch();
    expect(install.state()).toEqual({ installed: false, canPrompt: false });

    const event = offer();
    win.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(event.prompt).not.toHaveBeenCalled();
    expect(install.state().canPrompt).toBe(true);

    await install.prompt();
    await install.prompt();
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(install.state().canPrompt).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('pedido recusado pelo navegador não vira erro', async () => {
    const win = new EventTarget();
    const install = createInstall(win);
    install.watch();
    win.dispatchEvent(Object.assign(offer(), { prompt: () => Promise.reject(new Error('não')) }));
    await expect(install.prompt()).resolves.toBeUndefined();
  });

  it('reconhece o app instalado: janela própria, iPhone pelo ícone e depois de instalar', () => {
    const media = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: true }) });
    expect(createInstall(media).state().installed).toBe(true);
    const iphone = Object.assign(new EventTarget(), { navigator: { standalone: true } });
    expect(createInstall(iphone).state().installed).toBe(true);
    const win = new EventTarget();
    const install = createInstall(win);
    install.watch();
    win.dispatchEvent(new Event('appinstalled'));
    expect(install.state()).toEqual({ installed: true, canPrompt: false });
  });
});
