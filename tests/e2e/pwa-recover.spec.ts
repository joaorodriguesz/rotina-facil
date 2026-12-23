// T-067 (E-08; SEC-13, SEC-28, SEC-35): app que não inicia cai na recuperação (pwa/recover.ts) e "Reparar o app" na
// tela 18, sem apagar dados. Requer `npm run build` antes. A versão "quebrada" é o mesmo pacote com o JS do app
// trocado por um erro. Os 8 s são avançados pelo relógio do Playwright. Dados fictícios.
import { expect, type Download, type Page } from '@playwright/test';
import { expectAccessible } from './axe';
import { addFixed, cached, openControlled, test } from './pwa';
import type { startServer } from './subpath-server.mjs';

type Server = Awaited<ReturnType<typeof startServer>>;

test.use({ serviceWorkers: 'allow' });
test.beforeEach(({ app }) => app.addInitScript(() => localStorage.setItem('rf-tutorial-seen', '1')));

const TITLE = 'Não foi possível iniciar o app';
const BROKEN = 'throw new Error("build quebrado (teste)");';

const panel = (page: Page) => page.locator('#recover-panel');
const tap = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
// por teclado onde o botão surge perto do dedo: não depende da guarda de toque duplo
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).press('Enter');

async function contents(download: Download): Promise<string> {
  const decoder = new TextDecoder();
  let out = '';
  for await (const chunk of await download.createReadStream()) out += decoder.decode(chunk as Uint8Array, { stream: true });
  return out;
}

const item = (page: Page) => page.getByRole('heading', { name: 'Curso', exact: true });

const sha256 = async (text: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};
const served = async (server: Server, file: string) => (await fetch(`${server.app}${file}`)).text();

/** Publica uma versão cujo app lança um erro ao iniciar. */
async function publishBroken(server: Server) {
  const script = /type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"/.exec(await served(server, 'index.html'))![1]!;
  const sw = await served(server, 'sw.js');
  const build = /[`"']([0-9a-f]{12})[`"']/.exec(sw)![1]!;
  const next = sw.replace(await sha256(await served(server, script)), await sha256(BROKEN)).replaceAll(build, 'bad0bad0bad0');
  server.override(script, BROKEN);
  server.override('sw.js', next);
}

/** Instala a versão boa, grava um item, publica a quebrada e a ativa: a tela de recuperação fica aberta. */
async function broken(page: Page, server: Server) {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.install();
  await openControlled(page, server.app);
  await addFixed(page, server.app, 'Curso');
  await publishBroken(server);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const registration = (await navigator.serviceWorker.getRegistration())!;
        await registration.update();
        return registration.waiting !== null;
      }),
    )
    .toBe(true);
  await tap(page, 'Atualizar');
  await expect(page.locator('#app')).toBeEmpty();
  await expect(panel(page)).toHaveCount(0);
  await page.clock.runFor(8000);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
}

async function opensWithData(page: Page, server: Server) {
  await expect(page.locator('#app > .app')).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await page.goto(`${server.app}#/itens`);
  await expect(item(page)).toBeVisible();
}

test('E-08: build que não inicia; o arquivo só sai no toque e "Tentar atualizar" traz a correção', async ({ app, server }) => {
  const page = await app.newPage();
  let downloads = 0;
  page.on('download', () => (downloads += 1));
  await broken(page, server);
  await expect(page.getByText('Seus dados continuam como estavam.')).toBeVisible();
  await expect(page.getByText('texto claro, sem cifra')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expectAccessible(page);
  expect(downloads).toBe(0);

  const keys = () => page.evaluate(() => Object.keys(localStorage).sort());
  const before = await keys();
  const [download] = await Promise.all([page.waitForEvent('download'), tap(page, 'Baixar meus dados')]);
  expect(download.suggestedFilename()).toMatch(/^rotinafacil-raw-\d{4}-\d{2}-\d{2}\.json$/);
  const raw = JSON.parse(await contents(download)) as Record<string, unknown>;
  expect(raw).toMatchObject({ format: 'rotinafacil-raw', database: { version: 1 }, backup: null });
  expect(JSON.stringify(raw['database'])).toContain('Curso');
  expect(await keys()).toEqual(before);

  // sem correção publicada: avisa, não troca nada
  await tap(page, 'Tentar atualizar');
  await expect(page.getByText('Ainda não há uma versão nova.')).toBeVisible();

  server.restore();
  await tap(page, 'Tentar atualizar');
  await opensWithData(page, server);
});

test('"Reparar o app" na recuperação: sem servidor não mexe em nada; com ele, baixa de novo e mantém os dados', async ({ app, server }) => {
  const page = await app.newPage();
  await broken(page, server);
  await page.evaluate(async () => void (await (await caches.open('rf-/outro-site/|abc')).put('/outro-site/x', new Response('x'))));
  const before = await cached(page);

  server.override('sw.js', ''); // o servidor local segue de pé: a queda é simulada no navegador
  await app.setOffline(true);
  await tap(page, 'Reparar o app');
  await tap(page, 'Sim, reparar');
  await expect(page.getByRole('alert')).toHaveText('Reparar precisa de internet.');
  expect(await cached(page)).toEqual(before);
  await app.setOffline(false);

  server.restore();
  await tap(page, 'Reparar o app');
  await tap(page, 'Sim, reparar');
  await opensWithData(page, server);
  expect(Object.keys(await cached(page))).toContain('rf-/outro-site/|abc');
});

test('recuperação: "Descartar cópia" e "Apagar" só com confirmação (SEC-28, SEC-34)', async ({ app, server }) => {
  const page = await app.newPage();
  await broken(page, server);
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const request = indexedDB.open('rf-rotinafacil-backup', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('backup').put({ teste: true }, 'state');
        request.onsuccess = () => {
          request.result.close();
          done();
        };
      }),
  );
  await page.reload();
  await page.clock.runFor(8000);
  const databases = () => page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).sort());

  await tap(page, 'Descartar cópia');
  expect(await databases()).toEqual(['rf-rotinafacil', 'rf-rotinafacil-backup']);
  await tap(page, 'Sim, descartar');
  await expect(page.getByText('Cópia descartada.')).toBeVisible();
  expect(await databases()).toEqual(['rf-rotinafacil']);

  await tap(page, 'Apagar todos os meus dados');
  await expect(page.getByText('o que o GitHub registrou de acesso')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apagar tudo' })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByLabel('Para confirmar, digite APAGAR').fill('apagar');
  await tap(page, 'Apagar tudo');
  await expect(page.getByText('Tudo foi apagado deste aparelho.')).toBeVisible();
  expect(await databases()).toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('rf-')))).toEqual([]);
});

test('tela 18: reparar não apaga dados e, só com uma janela, e o app volta a abrir sem internet', async ({ app, server }) => {
  const page = await app.newPage();
  await page.setViewportSize({ width: 320, height: 640 });
  await openControlled(page, server.app);
  await addFixed(page, server.app, 'Curso');
  const other = await app.newPage();
  await other.goto(`${server.app}#/tarefas`);
  await page.goto(`${server.app}#/uso`);

  // algo sem salvar na outra janela
  await other.getByRole('textbox', { name: 'Nova tarefa' }).fill('Comprar pão');
  await press(page, 'Reparar o app');
  await press(page, 'Sim, reparar');
  await expect(page.getByRole('alert')).toContainText('Há algo sem salvar');
  await other.getByRole('textbox', { name: 'Nova tarefa' }).fill('');

  // sem nada a salvar, mas a outra janela continua aberta: nada é mexido
  const before = await cached(page);
  await press(page, 'Reparar o app');
  await press(page, 'Sim, reparar');
  await expect(page.getByRole('alert')).toContainText('Feche as outras janelas');
  expect(await cached(page)).toEqual(before);
  await other.close();
  // o navegador solta o lock da janela fechada um instante depois
  await expect
    .poll(() => page.evaluate(async () => (await navigator.locks.query()).held!.filter((l) => l.name === 'rf-open').length))
    .toBe(1);

  await app.setOffline(true);
  await expect(page.getByRole('button', { name: 'Reparar o app' })).toBeDisabled();
  await expect(page.getByText('Reparar precisa de internet.')).toBeVisible();
  await app.setOffline(false);
  await expectAccessible(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await press(page, 'Reparar o app');
  await Promise.all([page.waitForEvent('load'), press(page, 'Sim, reparar')]);
  // o pacote volta inteiro para o cache
  await expect.poll(async () => Object.values(await cached(page)).flat()).toContain(`${server.app}index.html`);
  // só com o service worker ativo dá para derrubar o servidor
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await server.stop();
  await page.reload();
  await page.goto(`${server.app}#/itens`);
  await expect(item(page)).toBeVisible();
});

test('app lento não fica preso: a tela sai quando ele inicia', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/assets/index-*.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.clock.install();
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('script[type="module"]')).toHaveCount(1);
  await page.clock.runFor(8000);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
  release();
  await expect(page.getByRole('navigation')).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

test('app que inicia não mostra a recuperação', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await expect(page.getByRole('navigation')).toBeVisible();
  await page.clock.runFor(20_000);
  await expect(panel(page)).toHaveCount(0);
});
