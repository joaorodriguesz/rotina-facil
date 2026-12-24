// T-102: aceite dos termos antes de usar, sem apagar nada e com o caminho de exportar. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

// aparelho sem nenhuma marca
test.use({ storageState: { cookies: [], origins: [] } });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const mark = (page: Page) => page.evaluate(() => localStorage.getItem('rf-terms-accepted'));
const TITLE = 'Termos de uso e privacidade';
const ACCEPT = 'Aceito os termos';

test('sem aceitar não há app, em nenhuma rota; aceitar leva ao tutorial e não pergunta de novo', async ({ page }) => {
  await page.goto('/#/semana');
  await expect(heading(page)).toHaveText(TITLE);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.evaluate(() => void (location.hash = '#/apagar'));
  await expect(heading(page)).toHaveText(TITLE);
  await page.evaluate(() => void (location.hash = '#/convidar'));
  await expect(heading(page)).toHaveText(TITLE);
  await expect(button(page, 'Enviar convite')).toHaveCount(0);
  await page.reload();
  await expect(heading(page)).toHaveText(TITLE);
  expect(await mark(page)).toBeNull();
  await button(page, ACCEPT).press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible(); // o tutorial vem depois
  const stored = JSON.parse((await mark(page))!) as { version: string; at: string };
  expect(stored.version).toBe('1');
  expect(new Date(stored.at).toISOString()).toBe(stored.at);
  await page.getByRole('dialog').getByRole('button', { name: 'Pular' }).press('Enter');
  await page.reload();
  await expect(page.getByRole('navigation')).toBeVisible();
  await expect(button(page, ACCEPT)).toHaveCount(0);
});

test('quem já usa vê os termos uma vez; nada é apagado e dá para exportar sem aceitar', async ({ page }) => {
  await page.goto('/');
  await button(page, ACCEPT).press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Pular' }).press('Enter');
  await page.evaluate(() => void (location.hash = '#/novo'));
  await page.getByRole('textbox', { name: 'Nome' }).fill('Curso fictício');
  await page.getByRole('group', { name: 'Dias' }).getByRole('checkbox', { name: 'Seg' }).check();
  await page.getByLabel('Início', { exact: true }).fill('09:00');
  await page.getByLabel('Fim', { exact: true }).fill('10:00');
  await button(page, 'Salvar').press('Enter');
  await expect(page.getByRole('heading', { name: 'Curso fictício' })).toBeVisible();

  // como na versão anterior do app: dados gravados, sem a marca do aceite
  await page.evaluate(() => localStorage.removeItem('rf-terms-accepted'));
  await page.reload();
  await expect(heading(page)).toHaveText(TITLE);
  await button(page, 'Exportar meus dados').press('Enter');
  await expect(heading(page)).toHaveText('Exportar meus dados');
  await expect(page.getByRole('combobox')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await button(page, 'Baixar arquivo').press('Enter');
  const stream = await (await download).createReadStream();
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) chunks.push(chunk as Uint8Array);
  expect(chunks.map((c) => new TextDecoder().decode(c)).join('')).toContain('Curso fictício');
  await expectAccessible(page);
  await button(page, 'Voltar aos termos').press('Enter');
  expect(await mark(page)).toBeNull();

  await button(page, ACCEPT).press('Enter');
  await expect(page.getByRole('heading', { name: 'Curso fictício' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

for (const height of [640, 480]) {
  test(`320 x ${height}: texto rola, "Aceito os termos" sempre ao alcance`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height });
    await page.goto('/');
    await expect(button(page, ACCEPT)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.screenshot({ path: `test-results/shots/t102-320x${height}.png` });
    const last = page.getByRole('listitem').last();
    await last.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(button(page, ACCEPT)).toBeInViewport({ ratio: 1 });
    // o último item não fica atrás dos botões
    const text = (await last.boundingBox())!;
    const action = (await button(page, ACCEPT).boundingBox())!;
    expect(text.y + text.height).toBeLessThanOrEqual(action.y);
    await expectAccessible(page);
  });
}

test('o toque duplo em "Aceito os termos" não atravessa para o tutorial', async ({ page }) => {
  await page.goto('/');
  const box = (await button(page, ACCEPT).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.mouse.click(x, y);
  await expect(page.getByRole('dialog')).toContainText('Passo 1 de');
});

test('aceite em outra aba libera esta; reler em Mais > Sobre', async ({ page, context }) => {
  await page.goto('/');
  const other = await context.newPage();
  await other.goto('/');
  await button(other, ACCEPT).press('Enter');
  await expect(button(page, ACCEPT)).toHaveCount(0);
  await other.close();
  await page.getByRole('dialog').getByRole('button', { name: 'Pular' }).press('Enter');
  await page.getByRole('navigation').getByRole('link', { name: 'Mais', exact: true }).click();
  await page.getByRole('main').getByRole('link', { name: 'Sobre', exact: true }).press('Enter');
  await page.getByRole('main').getByRole('link', { name: TITLE }).press('Enter');
  await expect(heading(page)).toHaveText(TITLE);
  await expect(page.getByRole('listitem')).toHaveCount(12);
  await expect(page.getByRole('main')).toContainText('Responsável: RotinaFácil Corp. Contato: rotinafacil@gmail.com');
  await expect(page.getByRole('main')).toContainText('Criado por RotinaFácil Corp');
  await expect(button(page, ACCEPT)).toHaveCount(0);
  await expectAccessible(page);
});

test('versão antiga do texto pede o aceite de novo', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('rf-terms-accepted', '{"version":"0","at":"2026-01-01T00:00:00.000Z"}'));
  await page.reload();
  await expect(heading(page)).toHaveText(TITLE);
  await expect(button(page, ACCEPT)).toBeVisible();
});

// promessas do texto: nada vai a terceiros e o caminho de apagar existe
test('nenhum pedido a outra origem; apagar fica em Mais, Exportar e importar', async ({ page, context, baseURL }) => {
  const outside: string[] = [];
  context.on('request', (r) => r.url().startsWith(`${new URL(baseURL!).origin}/`) || !/^https?:/.test(r.url()) || outside.push(r.url()));
  await page.goto('/');
  await button(page, 'Exportar meus dados').press('Enter');
  const download = page.waitForEvent('download');
  await button(page, 'Baixar arquivo').press('Enter');
  await download;
  await button(page, 'Voltar aos termos').press('Enter');
  await button(page, ACCEPT).press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Pular' }).press('Enter');
  await page.getByRole('navigation').getByRole('link', { name: 'Mais', exact: true }).press('Enter');
  await page.getByRole('main').getByRole('link', { name: 'Exportar e importar' }).press('Enter');
  await page.getByRole('link', { name: 'Apagar todos os meus dados' }).press('Enter');
  await expect(button(page, 'Apagar tudo')).toBeVisible();
  expect(outside).toEqual([]);
});

// para revisão visual
test('captura a 360 px', async ({ page }) => {
  await page.goto('/');
  await expect(button(page, ACCEPT)).toBeVisible();
  await page.screenshot({ path: 'test-results/shots/t102-termos.png' });
});
