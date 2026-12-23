// T-060 (N5, R-15; RN-74, D-50, D-63, SEC-34, SEC-35): abertura e migração em Chromium real. O app publicado fica na
// v1 (127.0.0.1:4173); a v2 é fictícia e só existe no harness (127.0.0.1:4175, ver harness/server.mjs). Dados fictícios.
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

test.skip(({ browserName }) => browserName !== 'chromium', 'usa o processo e o IndexedDB do Chromium (CDP)');

const HARNESS = 'http://127.0.0.1:4175';
const MAIN = 'rf-rotinafacil';
const COPY = 'rf-rotinafacil-backup';

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

const databases = (page: Page) =>
  page.evaluate(async () => Object.fromEntries((await indexedDB.databases()).map((d) => [d.name!, d.version!])));

/** Todos os registros de um store, na versão em que o banco estiver. A página precisa não estar segurando o upgrade. */
const records = (page: Page, database: string, store: string) =>
  page.evaluate(
    ([name, storeName]) =>
      new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const open = indexedDB.open(name!);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const all = db.transaction(storeName!).objectStore(storeName!).getAll();
          all.onsuccess = () => {
            db.close();
            resolve(all.result as Record<string, unknown>[]);
          };
        };
      }),
    [database, store],
  );

async function addTask(page: Page, url: string, name: string) {
  await page.goto(url);
  await page.getByRole('textbox', { name: 'Nova tarefa' }).fill(name);
  await page.getByRole('textbox', { name: 'Nova tarefa' }).press('Enter');
  await expect(page.getByRole('main').getByText(name, { exact: true })).toBeVisible();
}

/** Dados v1 gravados pelo app publicado, na origem do harness; a falha escolhida vale para a próxima abertura da v2. */
async function seedV1(context: BrowserContext, fault: string | null = null): Promise<Page> {
  const old = await context.newPage();
  await addTask(old, `${HARNESS}/v1/#/tarefas`, 'Comprar pão');
  await old.close();
  const page = await context.newPage();
  await page.goto(`${HARNESS}/blank.html`);
  if (fault !== null) await page.evaluate((value) => localStorage.setItem('rf-harness-fault', value), fault);
  return page;
}

const clearFault = (page: Page) => page.evaluate(() => localStorage.removeItem('rf-harness-fault'));

async function expectStillV1(page: Page) {
  expect((await databases(page))[MAIN]).toBe(1);
  expect(await records(page, MAIN, 'tasks')).toMatchObject([{ title: 'Comprar pão' }]);
}

async function expectMigrated(page: Page) {
  await expect.poll(() => databases(page)).toEqual({ [MAIN]: 2 });
  const tasks = await records(page, MAIN, 'tasks');
  expect(tasks).toMatchObject([{ label: 'Comprar pão' }]);
  expect(tasks[0]).not.toHaveProperty('title');
}

/** Encerra o processo da página, sem dar ao app chance de fazer nada. */
async function kill(page: Page) {
  const session = await page.context().newCDPSession(page);
  const crashed = page.waitForEvent('crash');
  void session.send('Page.crash').catch(() => undefined);
  await crashed;
  await page.close();
}

async function downloadRaw(page: Page) {
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Baixar meus dados').click()]);
  expect(file.suggestedFilename()).toMatch(/^rotinafacil-raw-\d{4}-\d{2}-\d{2}\.json$/);
  const chunks: Uint8Array[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk as Uint8Array);
  const decoder = new TextDecoder();
  return JSON.parse(chunks.map((c) => decoder.decode(c, { stream: true })).join('') + decoder.decode()) as {
    format: string;
    database: { version: number; data: Record<string, { value: Record<string, unknown> }[]> };
    backup: { fromVersion: number; data: Record<string, unknown[]> } | null;
  };
}

test.describe('app publicado (v1)', () => {
  test('banco inexistente: nasce na v1, sem cópia', async ({ page }) => {
    await page.goto('/#/uso');
    await expect(page.getByText('Ainda sem resposta do navegador')).toBeVisible();
    expect(await databases(page)).toEqual({ [MAIN]: 1 });
  });

  test('banco v1 existente: reabre com os dados, sem cópia', async ({ page }) => {
    await addTask(page, '/#/tarefas', 'Comprar pão');
    await page.reload();
    await expect(page.getByText('Comprar pão', { exact: true })).toBeVisible();
    await expectStillV1(page);
    expect(await databases(page)).toEqual({ [MAIN]: 1 });
  });

  test('D-63: banco mais novo mostra a mensagem, não altera nada e deixa baixar os dados', async ({ page }) => {
    await page.goto('/manifest.webmanifest'); // mesma origem, sem o app
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const open = indexedDB.open('rf-rotinafacil', 7);
          open.onupgradeneeded = () => open.result.createObjectStore('futuro', { keyPath: 'id' }).put({ id: 1, nome: 'x' });
          open.onsuccess = () => {
            open.result.close();
            resolve();
          };
        }),
    );
    await page.goto('/');
    await expect(title(page)).toHaveText('Não foi possível iniciar o app');
    await expect(page.getByRole('alert')).toContainText('versão mais nova do app. Nada foi alterado.');
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expectAccessible(page);
    const raw = await downloadRaw(page);
    expect(raw).toMatchObject({ format: 'rotinafacil-raw', database: { version: 7 }, backup: null });
    expect(raw.database.data['futuro']).toEqual([{ key: 1, value: { id: 1, nome: 'x' } }]);
    await button(page, 'Tentar de novo').click();
    await expect(title(page)).toHaveText('Não foi possível iniciar o app');
    expect(await databases(page)).toEqual({ [MAIN]: 7 });
  });

  test('D-50: "Descartar cópia" em Meu uso avisa, pede confirmação e apaga a cópia', async ({ page }) => {
    await page.goto('/manifest.webmanifest');
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const open = indexedDB.open('rf-rotinafacil-backup', 1);
          open.onupgradeneeded = () => open.result.createObjectStore('backup');
          open.onsuccess = () => {
            const tx = open.result.transaction('backup', 'readwrite');
            const record = { id: 'ficticia', fromVersion: 1, targetVersion: 1, takenAt: 1_766_200_000, status: 'ready', data: {} };
            tx.objectStore('backup').put(record, 'state');
            tx.oncomplete = () => {
              open.result.close();
              resolve();
            };
          };
        }),
    );
    await page.goto('/#/uso');
    await expect(page.getByText(/cópia dos seus dados em \d{2}\/\d{2}\/\d{4}\./)).toBeVisible();
    await expect(page.getByText('Ela contém dados que você pode já ter apagado.')).toBeVisible();
    await expectAccessible(page);
    await button(page, 'Descartar cópia').click();
    await page.waitForTimeout(600); // guarda de toque duplo
    await button(page, 'Cancelar').click();
    expect(await databases(page)).toHaveProperty(COPY);
    await page.waitForTimeout(600);
    await button(page, 'Descartar cópia').click();
    await page.waitForTimeout(600);
    await expectAccessible(page);
    await button(page, 'Sim, descartar').click();
    await expect(page.getByText('Cópia descartada.')).toBeVisible();
    expect(await databases(page)).toEqual({ [MAIN]: 1 });
  });

  test('o pacote publicado não leva o harness nem o esquema fictício', async ({ page, request }) => {
    await page.goto('/');
    const scripts = await page.locator('script[src]').evaluateAll((all) => all.map((s) => (s as HTMLScriptElement).src));
    expect(scripts.length).toBeGreaterThan(0);
    for (const url of scripts) expect(await (await request.get(url)).text()).not.toContain('rf-harness');
  });
});

test.describe('migração v1 -> v2 sintética (harness)', () => {
  test('sucesso: migra, confere e apaga a cópia', async ({ context }) => {
    const page = await seedV1(context);
    await page.goto(`${HARNESS}/#/mais`);
    await expectMigrated(page);
    await expect(title(page)).toHaveText('Mais');
  });

  for (const [fault, label] of [
    ['throw', 'falha injetada na etapa'],
    ['abort', 'aborto do upgrade'],
  ] as const) {
    test(`${label}: fica na v1, com a cópia e as saídas; tentar de novo conclui`, async ({ context }) => {
      const page = await seedV1(context, fault);
      await page.goto(`${HARNESS}/#/mais`);
      await expect(title(page)).toHaveText('Não foi possível iniciar o app');
      await expect(page.getByRole('alert')).toContainText('Seus dados continuam como estavam.');
      await expect(page.getByRole('heading', { name: 'Cópia de segurança guardada' })).toBeVisible();
      await expectAccessible(page);
      const raw = await downloadRaw(page);
      expect(raw.database.version).toBe(1);
      expect(raw.backup).toMatchObject({ fromVersion: 1 });
      await expectStillV1(page);
      expect(await databases(page)).toHaveProperty(COPY);
      await clearFault(page);
      await button(page, 'Tentar de novo').click();
      await expectMigrated(page);
      await expect(title(page)).toHaveText('Mais');
    });
  }

  test('verificação que falha: a cópia fica e só sai por "Descartar cópia"', async ({ context }) => {
    const page = await seedV1(context, 'verify-fail');
    await page.goto(`${HARNESS}/#/mais`);
    await expect(page.getByRole('alert')).toContainText('não conseguiu conferir');
    expect(await databases(page)).toEqual({ [MAIN]: 2, [COPY]: 1 });
    await button(page, 'Tentar de novo').click();
    await expect(page.getByRole('alert')).toContainText('não conseguiu conferir');
    expect((await records(page, COPY, 'backup'))[0]).toMatchObject({ fromVersion: 1, data: { tasks: [{ value: { title: 'Comprar pão' } }] } });
    await button(page, 'Descartar cópia').click();
    await page.waitForTimeout(600);
    await button(page, 'Sim, descartar').click();
    await expect(page.getByText('Cópia descartada.')).toBeVisible();
    expect(await databases(page)).toEqual({ [MAIN]: 2 });
  });

  test('morte no meio do upgrade: nada é confirmado, a cópia fica e a abertura seguinte conclui', async ({ context }) => {
    const page = await seedV1(context, 'hang');
    await page.goto(`${HARNESS}/#/mais`);
    await page.waitForFunction(() => (window as unknown as { rfUpgrading?: boolean }).rfUpgrading === true);
    await kill(page);
    const next = await context.newPage();
    await next.goto(`${HARNESS}/blank.html`);
    await expectStillV1(next);
    expect(await databases(next)).toHaveProperty(COPY);
    await clearFault(next);
    await next.goto(`${HARNESS}/#/mais`);
    await expectMigrated(next);
  });

  test('morte depois de confirmar: a abertura seguinte confere e só então apaga a cópia', async ({ context }) => {
    const page = await seedV1(context, 'verify-hang');
    await page.goto(`${HARNESS}/#/mais`);
    await page.waitForFunction(() => (window as unknown as { rfVerifying?: boolean }).rfVerifying === true);
    await kill(page);
    const next = await context.newPage();
    await next.goto(`${HARNESS}/blank.html`);
    expect(await databases(next)).toEqual({ [MAIN]: 2, [COPY]: 1 });
    await clearFault(next);
    await next.goto(`${HARNESS}/#/mais`);
    await expectMigrated(next);
  });

  test('blocked: outra janela segura o banco; avisa "Feche as outras janelas" e continua sozinho', async ({ context }) => {
    const page = await seedV1(context);
    // versão antiga que não fecha a conexão quando pedem
    const other = await context.newPage();
    await other.goto(`${HARNESS}/blank.html`);
    await other.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const open = indexedDB.open('rf-rotinafacil');
          open.onsuccess = () => resolve();
        }),
    );
    await page.goto(`${HARNESS}/#/mais`);
    await expect(title(page)).toHaveText('Feche as outras janelas');
    await expectAccessible(page);
    await other.close();
    await expect(title(page)).toHaveText('Mais');
    await expectMigrated(page);
  });

  test('outra janela do app é a que grava: pede para fechar e tentar de novo', async ({ context }) => {
    const seeded = await seedV1(context);
    await seeded.close();
    const old = await context.newPage();
    await old.goto(`${HARNESS}/v1/#/tarefas`);
    await expect(old.getByText('Comprar pão', { exact: true })).toBeVisible();
    const page = await context.newPage();
    await page.goto(`${HARNESS}/#/mais`);
    await expect(page.getByRole('alert')).toContainText('feche as outras janelas e abas');
    await expect(button(page, 'Descartar cópia')).toHaveCount(0);
    await expectStillV1(page);
    await old.close();
    await button(page, 'Tentar de novo').click();
    await expectMigrated(page);
  });
});
