// T-096 (D-81): mini tutorial só na primeira abertura, a 360 px e com a rede cortada. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';
import { TERMS_ACCEPTED } from './seen';

// aparelho vazio, com os termos já aceitos (terms.spec.ts): sem a marca do tutorial que os outros E2E recebem
test.use({ storageState: { cookies: [], origins: [{ origin: 'http://127.0.0.1:4173', localStorage: [TERMS_ACCEPTED] }] } });

const TITLES = [
  'Início: o seu hoje',
  'Semana: os 7 dias',
  'Adicionar: algo novo',
  'Dia: hora por hora',
  'Mais: o resto',
  'Subrotina: sua lista',
  'Marque o que fez',
  'Lembretes e dados',
  'Primeiro cadastro',
  'Encaixe o resto',
];
const FIRST = 'Cadastrar minha primeira rotina';
/** Toca em "Próximo" até o passo com o título dado. */
async function advanceTo(page: Page, name: string) {
  for (let i = 0; i < TITLES.indexOf(name); i++) await button(page, 'Próximo').click();
  await expect(title(page)).toHaveText(name);
}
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

test('todos os passos: avança, volta, conclui sem rede no formulário e não abre mais', async ({ page, context }) => {
  await context.setOffline(true);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));

  await expect(button(page, 'Próximo')).toBeFocused();
  await expect(button(page, 'Voltar')).toBeHidden();
  for (const [i, name] of TITLES.entries()) {
    await expect(title(page)).toHaveText(name);
    await expect(dialog(page)).toContainText(`Passo ${i + 1} de ${TITLES.length}`);
    await expect(button(page, 'Pular')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    for (const target of await dialog(page).getByRole('button').all()) {
      const box = (await target.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await expectAccessible(page);
    await page.screenshot({ path: `test-results/shots/t097-passo-${i + 1}.png` });
    if (i < TITLES.length - 1) await button(page, 'Próximo').click();
  }
  await button(page, 'Voltar').click();
  await expect(title(page)).toHaveText(TITLES.at(-2)!);
  await button(page, 'Próximo').click();
  expect(await mark(page)).toBeNull();
  await button(page, FIRST).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await mark(page)).toBe('1');
  await expect(page.getByRole('heading', { level: 1, name: 'Adicionar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salvar' })).toBeVisible();
  expect(requests).toEqual([]);
  await context.setOffline(false);
  await reloadClean(page);
});

// tela estreita e baixa: nada cortado na largura, o meio rola e os botões continuam à vista
for (const height of [640, 480]) {
  test(`320 x ${height}: todos os passos com botões visíveis e sem corte`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height });
    for (const [i, name] of TITLES.entries()) {
      await expect(title(page)).toHaveText(name);
      expect(await dialog(page).evaluate((el) => [el, ...el.querySelectorAll('.tutorial-scroll, .pv, .pv-body')].every((x) => x.scrollWidth <= x.clientWidth))).toBe(true);
      const action = button(page, i === TITLES.length - 1 ? FIRST : 'Próximo');
      await expect(action).toBeInViewport({ ratio: 1 });
      await expect(button(page, 'Pular')).toBeInViewport({ ratio: 1 });
      await dialog(page).locator('.pv').scrollIntoViewIfNeeded();
      await expectAccessible(page);
      await page.screenshot({ path: `test-results/shots/t097-320x${height}-${i + 1}.png` });
      if (i < TITLES.length - 1) await action.click();
    }
  });
}

// os caminhos e nomes citados no passo da Subrotina (T-097) existem na tela
test('o que o passo da Subrotina ensina funciona', async ({ page }) => {
  await button(page, 'Pular').click();
  await page.getByRole('navigation').getByRole('link', { name: 'Mais', exact: true }).click();
  await page.getByRole('link', { name: 'Tipos de rotina' }).click();
  await page.getByRole('link', { name: /^Trabalho/ }).click();
  await page.getByRole('textbox', { name: 'Novo item' }).fill('Separar o material');
  await button(page, 'Adicionar item').click();
  await page.getByRole('checkbox', { name: 'Separar o material' }).check();
  await expect(button(page, 'Desfazer')).toBeVisible();
  await button(page, 'Editar').click();
  await expect(button(page, 'Desmarcar todos')).toBeEnabled();
});

test('o primeiro cadastro ensinado funciona, e nada é criado antes de "Salvar"', async ({ page }) => {
  await advanceTo(page, 'Encaixe o resto');
  await button(page, FIRST).click();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Adicionar' })).toBeVisible();
  await page.getByRole('radio', { name: 'Compromisso fixo' }).check();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Trabalho');
  await page.getByRole('combobox', { name: 'Tipo' }).selectOption({ label: 'Trabalho' });
  for (const day of ['Seg', 'Ter', 'Qua', 'Qui', 'Sex']) await page.getByRole('checkbox', { name: day }).check();
  await page.getByLabel('Início', { exact: true }).fill('09:00');
  await page.getByLabel('Fim', { exact: true }).fill('18:00');
  await button(page, 'Salvar').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Semana' })).toBeVisible();
});

test('toques seguidos em "Próximo", no mesmo ponto, valem', async ({ page }) => {
  const box = (await button(page, 'Próximo').boundingBox())!;
  for (let i = 0; i < TITLES.length - 1; i++) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(title(page)).toHaveText(TITLES.at(-1)!);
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
  await expect(title(page)).toHaveText(TITLES[1]!);
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'Voltar')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText(TITLES[0]!);
  await expect(button(page, 'Próximo')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await reloadClean(page);
});

test('rever em "Mais" começa do primeiro passo e devolve o foco', async ({ page }) => {
  await button(page, 'Pular').click();
  await page.getByRole('navigation').getByRole('link', { name: 'Mais', exact: true }).click();
  await button(page, 'Rever o tutorial').click();
  await expect(title(page)).toHaveText(TITLES[0]!);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(button(page, 'Rever o tutorial')).toBeFocused();
});

test.describe('iPhone sem o app instalado (simulado pelo user agent)', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' });
  const WARNING = 'instale antes de cadastrar a rotina';

  test('avisa nos passos de dados e final, e o botão principal leva a instalar', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 480 });
    await advanceTo(page, 'Lembretes e dados');
    await expect(dialog(page)).toContainText(WARNING);
    await button(page, 'Próximo').click();
    await expect(dialog(page)).not.toContainText(WARNING);
    await button(page, 'Próximo').click();
    await expect(dialog(page)).toContainText(WARNING);
    const primary = button(page, 'Instalar no celular');
    await expect(primary).toHaveClass(/primary/);
    await expect(primary).toBeInViewport({ ratio: 1 });
    await expect(button(page, FIRST)).toBeInViewport({ ratio: 1 });
    await expect(button(page, FIRST)).not.toHaveClass(/primary/);
    await expectAccessible(page);
    await page.screenshot({ path: 'test-results/shots/t097-iphone-final.png' });
    await primary.click();
    await expect(dialog(page)).toHaveCount(0);
    expect(await mark(page)).toBe('1');
    await expect(page.getByRole('heading', { level: 1, name: 'Instalar no celular' })).toBeVisible();
  });

  test('o cadastro continua disponível como ação secundária', async ({ page }) => {
    await advanceTo(page, 'Encaixe o resto');
    await button(page, FIRST).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Adicionar' })).toBeVisible();
  });
});

test('quem já tem itens cadastrados e não tem a marca não é interrompido', async ({ page }) => {
  await button(page, 'Pular').click();
  await page.evaluate(() => void (location.hash = '#/texto'));
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill('trabalho de segunda a sexta, 9h às 18h');
  await button(page, 'Entender').click();
  await button(page, 'Confirmar 1 item').click();
  await expect(page.getByRole('status')).toContainText('salvo');
  await page.evaluate(() => localStorage.removeItem('rf-tutorial-seen'));
  await reloadClean(page);
  // ao rever, o último botão não fala em "primeira rotina"
  await page.getByRole('navigation').getByRole('link', { name: 'Mais', exact: true }).click();
  await button(page, 'Rever o tutorial').click();
  await advanceTo(page, 'Encaixe o resto');
  await expect(button(page, 'Adicionar item à rotina')).toBeVisible();
});
