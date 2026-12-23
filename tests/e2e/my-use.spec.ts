// T-045 (RF-18, RN-76, SEC-30, SEC-32): tela 18 "Meu uso" e seus estados. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const text = (page: Page, value: string) => page.getByText(value, { exact: true });

/** O navegador de teste decidiria sozinho: a resposta é fixada aqui. */
const answerPersist = (page: Page, granted: boolean) =>
  page.addInitScript((value) => {
    navigator.storage.persist = async () => value;
  }, granted);

async function addFixed(page: Page) {
  await page.goto('/#/novo');
  await page.getByRole('textbox', { name: 'Nome' }).fill('Curso');
  await page.getByRole('group', { name: 'Dias' }).getByText('Seg', { exact: true }).click();
  await page.getByLabel('Início').fill('09:00');
  await page.getByLabel('Fim').fill('10:00');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Curso', exact: true })).toBeVisible();
}

test('acesso por "Mais", ainda sem resposta; nada sai do aparelho e não há botão de cópia', async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== new URL(baseURL!).origin || request.method() !== 'GET') outside.push(request.url());
  });
  await page.goto('/#/mais');
  await page.getByRole('main').getByRole('link', { name: 'Meu uso' }).click();
  await expect(heading(page)).toHaveText('Meu uso');
  await expect(text(page, 'Ainda sem resposta do navegador')).toBeVisible();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Mais' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('main').getByRole('button')).toHaveText(['Reparar o app']);
  await expectAccessible(page);
  expect(outside).toEqual([]);
});

for (const [granted, title] of [
  [true, 'Proteção concedida'],
  [false, 'Proteção negada'],
] as const) {
  test(`depois de salvar um item: ${title}`, async ({ page }) => {
    await answerPersist(page, granted);
    await addFixed(page);
    // a resposta é gravada depois do item; reabrir a tela lê de novo
    await expect(async () => {
      await page.goto('/#/mais');
      await page.goto('/#/uso');
      await expect(text(page, title)).toBeVisible({ timeout: 1000 });
    }).toPass();
    await expect(page.getByText('os dados não têm cópia')).toBeVisible();
    await expectAccessible(page);
  });
}

test('navegador sem o pedido: diz que não há como pedir', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.storage, 'persist', { value: undefined });
  });
  await page.goto('/#/uso');
  await expect(text(page, 'Este navegador não oferece a proteção')).toBeVisible();
});

test('carregando: enquanto o banco não abre, só o aviso', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => ({}) as IDBOpenDBRequest; // nunca responde
  });
  await page.goto('/#/uso');
  await expect(text(page, 'Abrindo…')).toBeVisible();
});

test('erro: avisa e "Tentar de novo" recupera', async ({ page }) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = () => {
      throw new DOMException('falha', 'UnknownError');
    };
    (window as unknown as { repair(): void }).repair = () => void (IDBFactory.prototype.open = open);
  });
  await page.goto('/#/uso');
  await expect(page.getByRole('alert')).toHaveText('Não foi possível ler os dados deste aparelho.');
  await expectAccessible(page);
  await page.evaluate(() => (window as unknown as { repair(): void }).repair());
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(text(page, 'Ainda sem resposta do navegador')).toBeVisible();
});
