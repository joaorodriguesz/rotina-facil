// Apoio dos E2E com service worker (T-094, T-063, T-064): servidor próprio sob um subcaminho (opção `base`), que
// dá para desligar de verdade, e perfil persistente (em contexto anônimo o Chromium recusa a instalação). Requer `npm run build` antes.
// Cada spec precisa de `test.use({ serviceWorkers: 'allow' })`: os outros E2E bloqueiam (playwright.config.ts).
import { test as base, expect, chromium, type BrowserContext, type Page } from '@playwright/test';
import { startServer } from './subpath-server.mjs';

type Server = Awaited<ReturnType<typeof startServer>>;

export const test = base.extend<{ base: string; server: Server; app: BrowserContext }>({
  base: ['/rotina-facil/', { option: true }],
  server: async ({ base }, use) => {
    const server = await startServer(base);
    await use(server);
    await server.stop();
  },
  app: async ({ channel }, use) => {
    const context = await chromium.launchPersistentContext('', { channel, viewport: { width: 360, height: 640 } });
    await use(context);
    await context.close();
  },
});

/** Abre o app e espera o service worker ativar; o recarregamento o deixa no controle da página. */
export async function openControlled(page: Page, url: string) {
  // no contexto: vale também para as janelas abertas depois
  await page.context().addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective}`));
  });
  await page.goto(url);
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(new URL('sw.js', url).href);
}

export const cached = (page: Page) =>
  page.evaluate(async () => {
    const out: Record<string, string[]> = {};
    for (const name of await caches.keys()) {
      out[name] = (await (await caches.open(name)).keys()).map((request) => request.url).sort();
    }
    return out;
  });
