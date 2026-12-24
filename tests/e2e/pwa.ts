// Apoio dos E2E com service worker (T-094, T-063, T-064): servidor próprio sob um subcaminho (opção `base`), que
// dá para desligar de verdade, e perfil persistente (em contexto anônimo o Chromium recusa a instalação). Requer `npm run build` antes.
// `openOffline`, `reopen` e `addFixed` servem pwa-offline (T-063) e pwa-flows (T-065).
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

/**
 * Instala o service worker, aceita os termos, pula o tutorial, desliga o servidor DE VERDADE e liga o modo sem rede do navegador
 * (modo avião): daqui em diante tudo sai do aparelho. Relógio fixo, terça 01/12/2026 por padrão.
 * `problems` reúne erros de console, violações de CSP e exceções; `outside`, pedidos a outra origem.
 */
export async function openOffline(
  app: BrowserContext,
  server: { app: string; origin: string; stop: () => Promise<unknown> },
  now = '2026-12-01T12:00:00',
) {
  await app.clock.setFixedTime(now);
  const page = await app.newPage();
  const problems: string[] = [];
  const outside: string[] = [];
  // no contexto, e não na página: a janela aberta depois também é vigiada
  app.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
  app.on('weberror', (e) => problems.push(e.error().message));
  app.on('request', (r) => r.url().startsWith(`${server.origin}/`) || r.url().startsWith('blob:') || outside.push(r.url()));
  await openControlled(page, server.app);
  // por teclado em todo o teste: não depende da guarda de toque duplo
  await page.getByRole('button', { name: 'Aceito os termos' }).press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Pular' }).press('Enter');
  // o diálogo some da tela na hora, mas só sai do DOM no evento `close`, que o Chromium entrega num quadro seguinte
  await expect(page.locator('dialog.tutorial')).toHaveCount(0);
  const before = await cached(page);
  await server.stop();
  // prova de que o servidor caiu (antes de cortar a rede do navegador): o que não está no pré-cache falha
  expect(await page.evaluate(() => fetch('./manifest.webmanifest?x=1').then(() => 'respondeu', () => 'falhou'))).toBe(
    'falhou',
  );
  await app.setOffline(true);
  problems.length = 0; // o erro desse pedido é esperado
  return { page, before, problems, outside };
}

/** Recarrega de verdade (trocar só o `#` não recarrega): quem entrega o app é o service worker. */
export async function reopen(page: Page, url: string) {
  await page.goto(url);
  await page.reload();
  await expect(page.getByRole('navigation')).toBeVisible();
}

/** Compromisso fixo pelo formulário; termina em "Meus itens". */
export async function addFixed(page: Page, app: string, name: string, days = ['Seg'], start = '09:00', end = '10:00') {
  await page.goto(`${app}#/novo`);
  await page.getByRole('textbox', { name: 'Nome' }).fill(name);
  for (const day of days) await page.getByRole('group', { name: 'Dias' }).getByRole('checkbox', { name: day }).press('Space');
  await page.getByLabel('Início', { exact: true }).fill(start);
  await page.getByLabel('Fim', { exact: true }).fill(end);
  await page.getByRole('button', { name: 'Salvar', exact: true }).press('Enter');
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}
