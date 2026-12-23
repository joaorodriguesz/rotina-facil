// T-067 (SEC-13): "Reparar" só mexe no service worker e nos caches deste app, e só com o servidor respondendo.
import { describe, expect, it, vi } from 'vitest';
import { repairAppFiles, type RepairEnvironment } from '../../src/platform/repair';

function setup(reachable = true, scope = 'https://exemplo.invalid/rotina-facil/', windows = 1) {
  const unregister = vi.fn(async () => true);
  const deleted: string[] = [];
  const names = ['rf-/rotina-facil/|a', 'rf-/rotina-facil/|b', 'rf-/outro/|a', 'outro-site'];
  const env = {
    page: 'https://exemplo.invalid/rotina-facil/#/uso',
    fetch: vi.fn(async () => {
      if (!reachable) throw new TypeError('sem rede');
      return new Response('ok');
    }),
    serviceWorker: { getRegistration: async () => ({ scope, unregister }) },
    caches: { keys: async () => names, delete: async (name: string) => Boolean(deleted.push(name)) },
    locks: { query: async () => ({ held: Array.from({ length: windows }, () => ({ name: 'rf-open' })) }) },
  } as unknown as RepairEnvironment;
  return { env, unregister, deleted };
}

describe('repairAppFiles', () => {
  it('desregistra o service worker e apaga só os caches do app', async () => {
    const { env, unregister, deleted } = setup();
    expect(await repairAppFiles('rf-', 'rf-open', env)).toBe('done');
    expect(unregister).toHaveBeenCalledOnce();
    expect(deleted).toEqual(['rf-/rotina-facil/|a', 'rf-/rotina-facil/|b']);
  });

  it('sem servidor não mexe em nada', async () => {
    const { env, unregister, deleted } = setup(false);
    expect(await repairAppFiles('rf-', 'rf-open', env)).toBe('offline');
    expect(unregister).not.toHaveBeenCalled();
    expect(deleted).toEqual([]);
  });

  it('com outra janela aberta não mexe em nada', async () => {
    const { env, unregister, deleted } = setup(true, undefined, 2);
    expect(await repairAppFiles('rf-', 'rf-open', env)).toBe('other-window');
    expect(unregister).not.toHaveBeenCalled();
    expect(deleted).toEqual([]);
  });

  it('não desregistra o service worker de outro site da mesma origem', async () => {
    const { env, unregister } = setup(true, 'https://exemplo.invalid/');
    await repairAppFiles('rf-', 'rf-open', env);
    expect(unregister).not.toHaveBeenCalled();
  });
});
