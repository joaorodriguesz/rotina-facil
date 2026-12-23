// T-096 (D-81): mini tutorial só na primeira abertura, a 360 px e com a rede cortada. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

// aparelho vazio: sem a marca que os outros E2E recebem
test.use({ storageState: { cookies: [], origins: [] } });

const dialog = (page: Page) => page.getByRole('dialog');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const title = (page: Page) => dialog(page).getByRole('heading', { level: 2 });
const mark = (page: Page) => page.evaluate(() => localStorage.getItem('rf-tutorial-seen'));

/** O app já carregado e sem diálogo (a decisão de abrir lê o banco antes). */
async function reloadClean(page: Page) {
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(() => mark(page)).toBe('1');
  await expect(dialog(page)).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(dialog(page)).toBeVisible();
});

test('quatro passos: avança, volta, conclui sem rede e não abre mais ao recarregar', async ({ page, context }) => {
  await context.setOffline(true);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  const titles = ['Cadastre sua rotina', 'Monte a semana', 'Acompanhe o dia', 'No seu celular'];

  await expect(button(page, 'Próximo')).toBeFocused();
  await expect(button(page, 'Voltar')).toBeHidden();
  for (const [i, name] of titles.entries()) {
    await expect(title(page)).toHaveText(name);
    await expect(dialog(page)).toContainText(`Passo ${i + 1} de 4`);
    await expect(button(page, 'Pular')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await dialog(page).evaluate((el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)).toBe(true);
    for (const target of await dialog(page).getByRole('button').all()) {
      const box = (await target.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await expectAccessible(page);
    await page.screenshot({ path: `test-results/shots/t096-passo-${i + 1}.png` });
    if (i < titles.length - 1) await button(page, 'Próximo').click();
  }
  await button(page, 'Voltar').click();
  await expect(title(page)).toHaveText('Acompanhe o dia');
  await button(page, 'Próximo').click();
  expect(await mark(page)).toBeNull();
  await button(page, 'Começar').click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await mark(page)).toBe('1');
  expect(requests).toEqual([]);
  await context.setOffline(false);
  await reloadClean(page);
});

test('toques seguidos em "Próximo", no mesmo ponto, valem', async ({ page }) => {
  const box = (await button(page, 'Próximo').boundingBox())!;
  for (let i = 0; i < 3; i++) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(title(page)).toHaveText('No seu celular');
});

test('"Pular" marca como visto', async ({ page }) => {
  await button(page, 'Pular').click();
  await expect(dialog(page)).toHaveCount(0);
  await reloadClean(page);
});

// o evento `close` do <dialog> chega depois de o diálogo sumir: fechar o app nesse intervalo não pode reabri-lo
for (const [how, act] of [
  ['"Pular"', (page: Page) => button(page, 'Pular').click()],
  ['Esc', (page: Page) => page.keyboard.press('Escape')],
] as const) {
  test(`${how}: a marca já está gravada no instante em que o diálogo fecha`, async ({ page }) => {
    await dialog(page).evaluate((el) => {
      new MutationObserver(() => {
        document.body.dataset.markAtClose = String(localStorage.getItem('rf-tutorial-seen'));
      }).observe(el, { attributeFilter: ['open'] });
    });
    await act(page);
    await expect(page.locator('body')).toHaveAttribute('data-mark-at-close', '1');
  });
}

test('teclado: Enter avança, "Voltar" não perde o foco, Esc fecha e marca', async ({ page }) => {
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('Monte a semana');
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'Voltar')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('Cadastre sua rotina');
  await expect(button(page, 'Próximo')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await reloadClean(page);
});

test('rever em "Mais" começa do primeiro passo e devolve o foco', async ({ page }) => {
  await button(page, 'Pular').click();
  await page.getByRole('navigation').getByRole('link', { name: 'Mais', exact: true }).click();
  await button(page, 'Rever o tutorial').click();
  await expect(title(page)).toHaveText('Cadastre sua rotina');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(button(page, 'Rever o tutorial')).toBeFocused();
});

test('quem já tem itens cadastrados e não tem a marca não é interrompido', async ({ page }) => {
  await button(page, 'Pular').click();
  await page.evaluate(() => void (location.hash = '#/texto'));
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill('trabalho de segunda a sexta, 9h às 18h');
  await button(page, 'Entender').click();
  await button(page, 'Confirmar 1 item').click();
  await expect(page.getByRole('status')).toContainText('salvo');
  await page.evaluate(() => localStorage.clear());
  await reloadClean(page);
});
