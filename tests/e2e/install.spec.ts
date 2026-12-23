// T-094: app instalável e uso sem internet (RF-20, SEC-12, SEC-13). Requer `npm run build` antes.
// Servidor próprio sob /rotina-facil/, desligado DE VERDADE. Perfil persistente: em contexto anônimo o
// Chromium recusa a instalação. Dados fictícios.
import { test as base, expect, chromium, type BrowserContext, type Page } from '@playwright/test';
import { startServer } from './subpath-server.mjs';

// os outros E2E bloqueiam o service worker (playwright.config.ts)
base.use({ serviceWorkers: 'allow' });

type Server = Awaited<ReturnType<typeof startServer>>;

const test = base.extend<{ server: Server; app: BrowserContext }>({
  server: async ({}, use) => {
    const server = await startServer();
    await use(server);
    await server.stop();
  },
  app: async ({ channel }, use) => {
    const context = await chromium.launchPersistentContext('', { channel, viewport: { width: 360, height: 640 } });
    // T-096: tutorial já visto
    await context.addInitScript(() => localStorage.setItem('rf-tutorial-seen', '1'));
    await use(context);
    await context.close();
  },
});

/** Abre o app e espera o service worker ativar; o recarregamento o deixa no controle da página. */
async function openControlled(page: Page, url: string) {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective}`));
  });
  await page.goto(url);
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toMatch(/\/rotina-facil\/sw\.js$/);
}

const cached = (page: Page) =>
  page.evaluate(async () => {
    const out: Record<string, string[]> = {};
    for (const name of await caches.keys()) {
      out[name] = (await (await caches.open(name)).keys()).map((request) => request.url).sort();
    }
    return out;
  });

test('critérios de instalação: manifesto válido no subcaminho, ícones e service worker no controle', async ({ app, server }) => {
  const page = await app.newPage();
  const problems: string[] = [];
  // o único recurso ausente conhecido é o favicon.ico (como nos outros E2E)
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await openControlled(page, server.app);

  const cdp = await app.newCDPSession(page);
  const manifest = await cdp.send('Page.getAppManifest');
  expect(manifest.url).toBe(`${server.app}manifest.webmanifest`);
  expect(manifest.errors).toEqual([]);
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);

  const data = JSON.parse(manifest.data ?? '{}') as {
    name: string;
    start_url: string;
    scope: string;
    display: string;
    icons: { src: string; sizes: string; purpose: string }[];
  };
  expect([data.name, data.start_url, data.scope, data.display]).toEqual(['RotinaFácil', './', './', 'standalone']);
  expect(data.icons.map((i) => `${i.purpose} ${i.sizes}`).sort()).toEqual([
    'any 192x192',
    'any 512x512',
    'maskable 192x192',
    'maskable 512x512',
  ]);
  // o tamanho declarado é o tamanho real do PNG
  for (const icon of data.icons) {
    const size = await page.evaluate(async (src) => {
      const image = await createImageBitmap(await (await fetch(src)).blob());
      return `${image.width}x${image.height}`;
    }, icon.src);
    expect(size).toBe(icon.sizes);
  }
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(server.app);
  expect(problems).toEqual([]);
});

test('SEC-12: cache só com o pacote, restrito ao subcaminho, sem apagar caches de outros sites', async ({ app, server }) => {
  const page = await app.newPage();
  // outro site na mesma origem, com caches próprios (inclusive um `rf-` de outro caminho), e um nosso antigo
  await page.goto(`${server.origin}/outro-site/`);
  await page.evaluate(async () => {
    for (const name of ['outro-site-v1', 'rf-/outro-site/|abc', 'rf-/rotina-facil/|antigo']) {
      await (await caches.open(name)).put('/outro-site/dado', new Response('x'));
    }
  });
  await openControlled(page, server.app);

  const all = await cached(page);
  const own = Object.keys(all).filter((name) => name.startsWith('rf-/rotina-facil/|'));
  expect(own).toHaveLength(1);
  expect(own[0]).toMatch(/\|[0-9a-f]{12}$/);
  expect(Object.keys(all).sort()).toEqual(['outro-site-v1', 'rf-/outro-site/|abc', ...own].sort());
  const urls = all[own[0]!]!;
  expect(urls).toContain(`${server.app}index.html`);
  expect(urls).toContain(`${server.app}manifest.webmanifest`);
  expect(urls.every((url) => url.startsWith(server.app))).toBe(true);

  // nada é acrescentado em uso: nem arquivo do app fora da lista, nem de fora do escopo
  await page.evaluate(async () => {
    await fetch('./nao-existe.json');
    await fetch('/outro-site/');
    await fetch('./manifest.webmanifest?x=1');
  });
  // mensagens são ignoradas (não há `skipWaiting`)
  await page.evaluate(() => navigator.serviceWorker.controller?.postMessage({ type: 'QUALQUER' }));
  expect(await cached(page)).toEqual(all);
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
});

/** Pede a versão nova e devolve como a instalação terminou: `installed` ou `redundant` (falhou). */
const update = (page: Page) =>
  page.evaluate(async () => {
    const registration = (await navigator.serviceWorker.getRegistration())!;
    return new Promise<string>((done, fail) => {
      registration.addEventListener(
        'updatefound',
        () => {
          const worker = registration.installing!;
          worker.addEventListener('statechange', () => done(worker.state), { once: true });
        },
        { once: true },
      );
      registration.update().catch(fail);
    });
  });

const sha256 = async (text: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

test('versão nova com index.html velho (200) não é instalada; com os arquivos certos, instala', async ({ app, server }) => {
  const page = await app.newPage();
  await openControlled(page, server.app);
  const v1 = await cached(page);
  const build = Object.keys(v1)[0]!.split('|')[1]!;

  // v2 = v1 com outro index.html; o servidor publica o sw.js novo, mas ainda entrega o index.html velho
  const index = await (await fetch(`${server.app}index.html`)).text();
  const nextIndex = index.replace('</head>', '<meta name="rf-teste" content="v2"></head>');
  expect(nextIndex).not.toBe(index);
  const sw = await (await fetch(`${server.app}sw.js`)).text();
  const nextSw = sw.replace(await sha256(index), await sha256(nextIndex)).replaceAll(build, 'v2v2v2v2v2v2');
  expect(nextSw).not.toContain(await sha256(index));
  server.override('sw.js', nextSw);
  expect(await update(page)).toBe('redundant');
  expect(await cached(page)).toEqual(v1);

  // o arquivo certo chega: a tentativa seguinte instala e a v2 entra quando o app é reaberto
  server.override('index.html', nextIndex);
  expect(await update(page)).toBe('installed');
  const next = await app.newPage();
  // fora do escopo: olha a troca sem segurar a v1 aberta
  await next.goto(`${server.origin}/outro-site/`);
  await page.close();
  await expect
    .poll(() =>
      next.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration('/rotina-facil/');
        return !registration?.waiting && registration?.active?.state;
      }),
    )
    .toBe('activated');
  await next.goto(server.app);
  await expect(next.locator('meta[name="rf-teste"]')).toHaveCount(1);
  await expect(next.getByRole('navigation')).toBeVisible();
  expect(Object.keys(await cached(next))).toEqual(['rf-/rotina-facil/|v2v2v2v2v2v2']);
});

test('com o servidor desligado, o app reabre e mostra os dados gravados', async ({ app, server }) => {
  const first = await app.newPage();
  await openControlled(first, `${server.app}#/texto`);
  await first.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill('trabalho de segunda a sexta, 9h às 18h');
  await first.getByRole('button', { name: 'Entender' }).click();
  await first.getByRole('button', { name: 'Confirmar 1 item' }).click();
  await expect(first.getByRole('status')).toHaveText(/salvo/);
  await first.goto(`${server.app}#/itens`);
  const item = first.getByRole('heading', { level: 3 });
  await expect(item).toHaveCount(1);
  const name = (await item.textContent()) ?? '';

  await server.stop();
  const page = await app.newPage();
  await first.close();
  // prova de que o servidor caiu: o que não está no pré-cache falha
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  for (const url of [server.app, `${server.app}index.html`]) {
    await page.goto(url);
    await expect(page.getByRole('navigation')).toBeVisible();
  }
  expect(await page.evaluate(() => fetch('./nao-existe.json').then(() => 'respondeu', () => 'falhou'))).toBe('falhou');
  await page.goto(`${server.app}#/itens`);
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(name);
  expect(problems).toEqual([]);
});
