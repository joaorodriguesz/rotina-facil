// "Reparar o app" (T-067; SEC-13): troca só os arquivos do app (service worker e caches). NUNCA o IndexedDB.
// O app que não inicia tem a sua própria cópia disto em pwa/recover.ts, que não pode importar nada.

export interface RepairEnvironment {
  /** Endereço completo da página aberta. */
  readonly page: string;
  readonly fetch: typeof fetch;
  readonly serviceWorker: Pick<ServiceWorkerContainer, 'getRegistration'> | undefined;
  readonly caches: Pick<CacheStorage, 'keys' | 'delete'> | undefined;
  readonly locks: Pick<LockManager, 'query'> | undefined;
}

/**
 * `offline`: o servidor não respondeu (sem ele, apagar os arquivos deixaria a pessoa sem app). `other-window`: com outra
 * janela aberta o navegador reaproveita o registro antigo, com o cache já vazio. Nos dois casos nada foi mexido.
 */
export type RepairResult = 'done' | 'offline' | 'other-window' | 'failed';

const current = (): RepairEnvironment => ({
  page: window.location.href,
  fetch: (input, init) => window.fetch(input, init),
  serviceWorker: navigator.serviceWorker,
  caches: globalThis.caches,
  locks: navigator.locks,
});

/**
 * `cachePrefix`: começo do nome dos caches do app (os do app são `<prefixo><caminho>|<versão>`). `openLock`: o lock que
 * cada janela aberta segura (pwa/recover.ts).
 */
export async function repairAppFiles(cachePrefix: string, openLock: string, env: RepairEnvironment = current()): Promise<RepairResult> {
  const held = (await env.locks?.query().catch(() => undefined))?.held ?? [];
  if (held.filter((lock) => lock.name === openLock).length > 1) return 'other-window';
  const base = new URL('./', env.page);
  // `sw.js` fica fora do pré-cache: a resposta vem mesmo do servidor
  const reachable = await env.fetch(new URL('sw.js', base), { cache: 'no-store' }).then((r) => r.ok, () => false);
  if (!reachable) return 'offline';
  try {
    const registration = await env.serviceWorker?.getRegistration(base.href);
    // a origem é compartilhada com outros sites: só o registro deste app
    if (registration?.scope === base.href) await registration.unregister();
    const prefix = `${cachePrefix}${base.pathname}|`;
    for (const name of (await env.caches?.keys()) ?? []) if (name.startsWith(prefix)) await env.caches!.delete(name);
  } catch {
    return 'failed';
  }
  // o recarregamento não pode pegar a página antiga do cache do navegador
  await env.fetch(env.page.split('#')[0]!, { cache: 'reload' }).catch(() => undefined);
  return 'done';
}
