// T-066 (E-08; SEC-12, SEC-13, RF-20, RN-74): versão nova só ao toque em "Atualizar", em uma e em duas janelas, sem
// perder dados; e a passagem do service worker publicado antes desta tarefa para o atual. Requer `npm run build` antes.
// A "v2" é o mesmo pacote com outra versão escrita no JS e o `sw.js` refeito com o hash novo. Dados fictícios.
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { expectAccessible } from './axe';
import { addFixed, cached, openControlled, test } from './pwa';
import type { startServer } from './subpath-server.mjs';
import { markSeen } from './seen';

type Server = Awaited<ReturnType<typeof startServer>>;

test.use({ serviceWorkers: 'allow' });
test.beforeEach(({ app }) => markSeen(app));

const V2 = '9.9.9+abcdef0';
const NEW_VERSION = 'Há uma versão nova do app.';
const UNSAVED = 'Há algo sem salvar, aqui ou em outra aba.';
const RETIRED = 'O app foi atualizado.';

const updateButton = (page: Page) => page.getByRole('button', { name: 'Atualizar', exact: true });
const taskField = (page: Page) => page.getByRole('textbox', { name: 'Nova tarefa' });

const sha256 = async (text: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const served = async (server: Server, file: string) => (await fetch(`${server.app}${file}`)).text();

/** Publica a v2 e devolve a versão que a v1 mostra (lida numa janela à parte). */
async function publishV2(server: Server, app: BrowserContext): Promise<string> {
  const about = await app.newPage();
  await about.goto(`${server.app}#/mais`);
  const v1 = (await about.getByText(/^Versão /).textContent())!.replace('Versão ', '');
  await about.close();
  const script = /src="\.\/(assets\/[^"]+\.js)"/.exec(await served(server, 'index.html'))![1]!;
  const code = await served(server, script);
  const next = code.replaceAll(v1, V2);
  const sw = await served(server, 'sw.js');
  const build = /[`"']([0-9a-f]{12})[`"']/.exec(sw)![1]!;
  const nextSw = sw.replace(await sha256(code), await sha256(next)).replaceAll(build, 'v2v2v2v2v2v2');
  expect(nextSw).toContain(await sha256(next));
  server.override(script, next);
  server.override('sw.js', nextSw);
  return v1;
}

/** Procura até achar: uma procura já em andamento (de uma navegação) pode ter lido o `sw.js` de antes da publicação. */
const checkForUpdate = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(async () => {
        const registration = (await navigator.serviceWorker.getRegistration())!;
        await registration.update();
        return Boolean(registration.installing ?? registration.waiting);
      }),
    )
    .toBe(true);

async function expectVersion(page: Page, app: string, version: string) {
  await page.goto(`${app}#/mais`);
  await expect(page.getByText(`Versão ${version}`, { exact: true })).toBeVisible();
}

const registrationState = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/rotina-facil/');
    return [registration?.active?.state, registration?.waiting?.state ?? null, registration?.updateViaCache];
  });

/** Faz o que troca a versão e espera o recarregamento: navegar antes dele poderia cancelá-lo. */
const reloads = (pages: Page[], act: () => Promise<unknown>) =>
  Promise.all([...pages.map((page) => page.waitForEvent('load')), act()]);

/** Conta os carregamentos da página (cada um é um documento novo). */
function countLoads(page: Page): () => number {
  let loads = 0;
  page.on('load', () => (loads += 1));
  return () => loads;
}

test('E-08: a versão nova espera o toque, e o que foi gravado continua lá (320 px)', async ({ app, server }) => {
  const page = await app.newPage();
  await page.setViewportSize({ width: 320, height: 640 });
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await openControlled(page, server.app);
  await addFixed(page, server.app, 'Curso');
  const v1Cache = await cached(page);
  const v1 = await publishV2(server, app);
  await expectVersion(page, server.app, v1);
  const loads = countLoads(page);

  await checkForUpdate(page);
  await expect(page.getByText(NEW_VERSION)).toBeVisible();
  await expectAccessible(page); // 19: aviso de versão nova (T-085)
  expect(await registrationState(page)).toEqual(['activated', 'installed', 'none']);
  await expectVersion(page, server.app, v1);
  expect(Object.keys(await cached(page))).toEqual(expect.arrayContaining(Object.keys(v1Cache)));
  expect(loads()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // recarregar não troca: continua a v1, com o aviso
  await page.reload();
  await expect(page.getByText(NEW_VERSION)).toBeVisible();
  await expect(page.getByText(`Versão ${v1}`, { exact: true })).toBeVisible();

  await updateButton(page).click();
  await expect(page.getByText(`Versão ${V2}`, { exact: true })).toBeVisible();
  await expect(page.getByText(NEW_VERSION)).toHaveCount(0);
  await page.goto(`${server.app}#/itens`);
  await expect(page.getByRole('heading', { name: 'Curso', exact: true })).toBeVisible();
  expect(Object.keys(await cached(page))).toEqual(['rf-/rotina-facil/|v2v2v2v2v2v2']);
  expect(problems).toEqual([]);
});

test('duas abas: com algo sem salvar em uma, o toque na outra não troca; salvo, as duas passam para a v2', async ({ app, server }) => {
  const writer = await app.newPage();
  await openControlled(writer, `${server.app}#/tarefas`);
  const reader = await app.newPage();
  await reader.goto(`${server.app}#/mais`);
  const v1 = await publishV2(server, app);
  await checkForUpdate(writer);
  await expect(writer.getByText(NEW_VERSION)).toBeVisible();
  await expect(reader.getByText(NEW_VERSION)).toBeVisible();

  await taskField(writer).fill('Comprar pão');
  await updateButton(reader).click();
  await expect(reader.getByText(UNSAVED)).toBeVisible();
  // na própria aba também
  await updateButton(writer).click();
  await expect(writer.getByText(UNSAVED)).toBeVisible();
  expect(await registrationState(writer)).toEqual(['activated', 'installed', 'none']);
  await expect(taskField(writer)).toHaveValue('Comprar pão');
  await expectVersion(reader, server.app, v1);

  await writer.getByRole('button', { name: 'Adicionar tarefa' }).click();
  await expect(taskField(writer)).toHaveValue('');
  await reloads([reader, writer], () => updateButton(reader).click());
  await expectVersion(reader, server.app, V2);
  await expectVersion(writer, server.app, V2);
  await writer.goto(`${server.app}#/tarefas`);
  await expect(writer.getByText('Comprar pão')).toBeVisible();
});

test('troca pedida por fora do aviso: a aba com texto não recarrega nem grava; a outra recarrega', async ({ app, server }) => {
  const dirty = await app.newPage();
  await openControlled(dirty, `${server.app}#/tarefas`);
  const clean = await app.newPage();
  await clean.goto(`${server.app}#/mais`);
  await publishV2(server, app);
  await checkForUpdate(dirty);
  await expect(dirty.getByText(NEW_VERSION)).toBeVisible();
  await taskField(dirty).fill('Comprar pão');
  const dirtyLoads = countLoads(dirty);

  await reloads([clean], () =>
    clean.evaluate(async () => {
      (await navigator.serviceWorker.getRegistration())!.waiting!.postMessage({ type: 'SKIP_WAITING' });
    }),
  );
  await expectVersion(clean, server.app, V2);
  await expect(dirty.getByText(RETIRED)).toBeVisible();
  await expect(taskField(dirty)).toHaveValue('Comprar pão');
  await dirty.getByRole('button', { name: 'Adicionar tarefa' }).click();
  await expect(dirty.getByRole('alert')).toContainText('só para leitura');
  await expect(taskField(dirty)).toHaveValue('Comprar pão');
  expect(dirtyLoads()).toBe(0);

  await dirty.getByRole('button', { name: 'Recarregar' }).click();
  await expectVersion(dirty, server.app, V2);
  await dirty.goto(`${server.app}#/tarefas`);
  await expect(taskField(dirty)).toBeVisible();
  await expect(dirty.getByText('Comprar pão')).toHaveCount(0);
});

test('SEC-12: só `SKIP_WAITING` exato, de uma janela do app, ativa a versão em espera', async ({ app, server }) => {
  const page = await app.newPage();
  await openControlled(page, server.app);
  await publishV2(server, app);
  await checkForUpdate(page);
  await expect(page.getByText(NEW_VERSION)).toBeVisible();

  const other = await app.newPage();
  await other.goto(`${server.origin}/outro-site/`);
  // outro site da mesma origem alcança o registro, mas é ignorado
  await other.evaluate(async () => {
    (await navigator.serviceWorker.getRegistration('/rotina-facil/'))!.waiting!.postMessage({ type: 'SKIP_WAITING' });
  });
  await page.evaluate(async () => {
    const waiting = (await navigator.serviceWorker.getRegistration())!.waiting!;
    for (const message of ['SKIP_WAITING', null, { type: 'skip_waiting' }, { type: 'SKIP_WAITING', extra: 1 }]) {
      waiting.postMessage(message);
    }
  });
  // uma ida e volta pelo service worker ativo dá tempo às mensagens antes da conferência
  await page.evaluate(() => fetch('./manifest.webmanifest').then((r) => r.text()));
  await checkForUpdate(page);
  expect(await registrationState(page)).toEqual(['activated', 'installed', 'none']);

  await reloads([page], () => updateButton(page).click());
  await expectVersion(page, server.app, V2);
});

test('quem tem o service worker anterior recebe o atual ao fechar e abrir, sem perder dados', async ({ app, server }) => {
  // v1 = o `sw.js` publicado antes da T-066, com um index.html marcado
  const index = (await served(server, 'index.html')).replace('</head>', '<meta name="rf-teste" content="antigo"></head>');
  const files = await Promise.all(
    (await server.files()).map(async (file) => {
      const bytes = file === 'index.html' ? new TextEncoder().encode(index) : new Uint8Array(await (await fetch(`${server.app}${file}`)).arrayBuffer());
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return [file, Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')];
    }),
  );
  const template = await server.previousWorker();
  server.override('index.html', index);
  server.override('sw.js', template.replace('__RF_FILES__', () => JSON.stringify(files)).replace('__RF_BUILD__', '"aaaaaaaaaaaa"'));

  const first = await app.newPage();
  await openControlled(first, server.app);
  await expect(first.locator('meta[name="rf-teste"]')).toHaveCount(1);
  await addFixed(first, server.app, 'Curso');
  expect(Object.keys(await cached(first))).toEqual(['rf-/rotina-facil/|aaaaaaaaaaaa']);

  server.restore();
  await checkForUpdate(first);
  await expect.poll(async () => (await registrationState(first))[1]).toBe('installed');
  // com o app aberto nada muda, nem recarregando
  await first.reload();
  await expect(first.locator('meta[name="rf-teste"]')).toHaveCount(1);
  await expect(first.getByRole('heading', { name: 'Curso', exact: true })).toBeVisible();

  const next = await app.newPage();
  // fora do escopo: olha a troca sem segurar a v1 aberta
  await next.goto(`${server.origin}/outro-site/`);
  await first.close();
  await expect.poll(async () => (await registrationState(next)).slice(0, 2)).toEqual(['activated', null]);
  await next.goto(`${server.app}#/itens`);
  await expect(next.locator('meta[name="rf-teste"]')).toHaveCount(0);
  await expect(next.getByRole('heading', { name: 'Curso', exact: true })).toBeVisible();
  await expect(next.getByText(NEW_VERSION)).toHaveCount(0);
  const names = Object.keys(await cached(next));
  expect(names).toHaveLength(1);
  expect(names[0]).not.toContain('aaaaaaaaaaaa');
});
