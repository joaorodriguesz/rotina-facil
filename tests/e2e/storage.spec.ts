// T-044 (RF-18, RN-75, RN-76, SEC-32; E-08 parte): segunda aba só lê, falta de espaço, `persist()` e dados que continuam
// depois de fechar. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const READ_ONLY = 'Aberto em outra aba: esta fica só para leitura.';

async function addFixed(page: Page, title: string, day = 'Seg') {
  await page.goto('/#/novo');
  await page.getByRole('textbox', { name: 'Nome' }).fill(title);
  await page.getByRole('group', { name: 'Dias' }).getByText(day, { exact: true }).click();
  await page.getByLabel('Início').fill('09:00');
  await page.getByLabel('Fim').fill('10:00');
  await button(page, 'Salvar').click();
}

const item = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

/** Conta os pedidos de `persist()`; o navegador de teste decidiria sozinho. */
const spyPersist = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { persistCalls: number };
    w.persistCalls = 0;
    navigator.storage.persist = async () => {
      w.persistCalls += 1;
      return false;
    };
  });
const persistCalls = (page: Page) => page.evaluate(() => (window as unknown as { persistCalls: number }).persistCalls);

test('segunda aba só lê; fechada a primeira, recarregar volta a gravar', async ({ context }) => {
  const first = await context.newPage();
  await addFixed(first, 'Curso');
  await expect(item(first, 'Curso')).toBeVisible();

  const second = await context.newPage();
  await second.goto('/#/itens');
  await expect(second.getByText(READ_ONLY)).toBeVisible();
  await expect(item(second, 'Curso')).toBeVisible();
  await expect(first.getByText(READ_ONLY)).toHaveCount(0);
  await expectAccessible(second);
  await addFixed(second, 'Outro', 'Ter');
  await expect(second.getByRole('alert').filter({ hasText: 'Esta aba está só para leitura. Nada foi gravado.' })).toBeVisible();

  // recarregar a escritora não a transforma em leitora
  await first.reload();
  await expect(item(first, 'Curso')).toBeVisible();
  await expect(first.getByText(READ_ONLY)).toHaveCount(0);

  await first.close();
  await second.goto('/#/itens');
  await button(second, 'Recarregar').click();
  await expect(item(second, 'Curso')).toBeVisible();
  await expect(second.getByText(READ_ONLY)).toHaveCount(0);
  await expect(item(second, 'Outro')).toHaveCount(0);
  await addFixed(second, 'Outro', 'Ter');
  await expect(item(second, 'Outro')).toBeVisible();
});

test('persist() só depois de gravar um item; os dados continuam após fechar e reabrir', async ({ context }) => {
  const first = await context.newPage();
  await spyPersist(first);
  await first.goto('/#/tipos');
  await expect(first.getByRole('link', { name: 'Novo tipo' })).toBeVisible();
  expect(await persistCalls(first)).toBe(0);
  await addFixed(first, 'Curso');
  await expect.poll(() => persistCalls(first)).toBe(1);
  await first.close();

  const again = await context.newPage();
  await again.goto('/#/itens');
  await expect(item(again, 'Curso')).toBeVisible();
});

test('sem espaço: avisa, não apaga nada e leva à exportação', async ({ page }) => {
  await addFixed(page, 'Curso');
  await expect(item(page, 'Curso')).toBeVisible();
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('cheio', 'QuotaExceededError');
    };
  });
  await page.goto('/#/novo'); // só muda o hash: a página (e o put trocado) continua
  await page.getByRole('textbox', { name: 'Nome' }).fill('Outro');
  await page.getByRole('group', { name: 'Dias' }).getByText('Ter', { exact: true }).click();
  await page.getByLabel('Início').fill('11:00');
  await page.getByLabel('Fim').fill('12:00');
  await button(page, 'Salvar').click();

  const notice = page.getByRole('alert').filter({ hasText: 'nada foi apagado' });
  await expect(button(page, 'Exportar dados')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nome' })).toHaveValue('Outro');
  await expectAccessible(page);
  await button(page, 'Exportar dados').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Exportar e importar');
  await expect(button(page, 'Exportar dados')).toHaveCount(0);
  await page.reload();
  await page.goto('/#/itens');
  await expect(item(page, 'Curso')).toBeVisible();
  await expect(item(page, 'Outro')).toHaveCount(0);
});
