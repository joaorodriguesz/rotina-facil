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

/** Semanas gravadas direto no banco, depois que o app o criou. */
const seedWeeks = (page: Page, weeks: readonly (readonly [string, number | null])[]) =>
  page.evaluate(
    (input) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('weeks', 'readwrite');
          for (const [weekStart, adjustments] of input) {
            tx.objectStore('weeks').put({
              weekStart, weekStartDay: 0, seed: 0, accepted: adjustments === null ? null : 1795000000, adjustments: adjustments ?? 0,
              adjustmentsAtAcceptance: adjustments, fixedCopy: [], suppressed: [], sessions: [], createdAt: 1795000000, updatedAt: 1795000000,
            });
          }
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
    weeks,
  );

test('semanas aceitas: vazio, depois a janela, a proporção e os ajustes, sem taxa de frases', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-23T10:00:00');
  await page.goto('/#/uso');
  await expect(text(page, 'Ainda sem dados. Aceite sua primeira semana.')).toBeVisible();
  await seedWeeks(page, [['2026-11-23', 5], ['2026-12-07', 2], ['2026-12-14', 3], ['2026-12-21', null]]);
  await page.reload();
  await expect(text(page, 'Total: 3')).toBeVisible();
  await expect(page.getByText('3 de 4 aceitas')).toBeVisible();
  await expect(text(page, 'Dentro da meta (ao menos 3 de 4)')).toBeVisible();
  await expect(text(page, 'Semanas dentro da meta: 2 de 3 (67%)')).toBeVisible();
  await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: 'Ajustes:' })).toHaveText([
    /Ajustes: 3, na meta/,
    /Ajustes: 2, na meta/,
    /Ajustes: 5, acima da meta/,
  ]);
  await expect(page.getByText(/frases/i)).toHaveCount(0);
  await expectAccessible(page);
});
