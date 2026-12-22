// T-043 (e T-042): o segundo toque de um toque duplo não "atravessa" a tela que trocou (folha, rota). Toques reais de
// ponteiro no mesmo ponto, com 80, 200 e 350 ms entre eles. Hoje é terça, 22/12/2026, 14:20. Dados fictícios.
import { test, expect, type Locator, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const title = (page: Page) => dialog(page).getByRole('heading', { level: 2 });
const lockButton = (page: Page) => dialog(page).getByRole('button', { name: /^Travar: / });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2026-12-22T14:20:00');
  await page.goto('/#/texto');
});

async function enter(page: Page, text: string, confirm: string) {
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill(text);
  await button(page, 'Entender').click();
  await button(page, confirm).click();
  await expect(page.getByRole('status')).toContainText('salvo');
}

async function center(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function doubleTap(page: Page, point: { x: number; y: number }, ms: number) {
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(ms);
  await page.mouse.click(point.x, point.y);
}

/** Ativa sem ponteiro e sem rolar a página. */
const activate = (target: Locator) => target.evaluate((el: HTMLElement) => el.click());

/** Rola até `target` ficar na altura em que o botão "Travar" aparece na folha aberta a partir de `session`. */
async function alignWithLock(page: Page, session: Locator, target: Locator) {
  // folga para poder rolar qualquer elemento até qualquer altura
  await page.evaluate(() => (document.body.style.padding = '640px 0'));
  await session.scrollIntoViewIfNeeded();
  await activate(session);
  const lock = await center(lockButton(page));
  await activate(dialog(page).getByRole('button', { name: 'Fechar', exact: true }));
  await expect(dialog(page)).toHaveCount(0);
  const from = await center(target);
  await page.evaluate((dy) => window.scrollBy(0, dy), from.y - lock.y);
  // um ponto que está no alvo e também no botão da folha (o cartão do Dia é largo; o bloco da Semana, estreito)
  const box = (await target.boundingBox())!;
  return { x: Math.min(Math.max(lock.x, box.x + 2), box.x + box.width - 2), y: box.y + box.height / 2 };
}

async function sessionOn(page: Page, screen: 'Dia' | 'Semana') {
  await enter(page, 'academia 1h, 7 vezes por semana, à noite', 'Confirmar 1 item');
  await nav(page, 'Semana').click();
  await button(page, 'Montar semana').click();
  await expect(button(page, 'Aceitar semana')).toBeVisible();
  if (screen === 'Semana') return page.locator('.blk.session').last();
  await nav(page, 'Dia').click();
  return page.locator('.day-card.session').first();
}

for (const ms of [80, 200, 350]) {
  for (const [from, to] of [['06:00', '09:00'], ['18:00', '22:00']] as const) {
    test(`toque duplo em "Adicionar aqui" ${from} (${ms} ms) não mexe no formulário`, async ({ page }) => {
      await enter(page, 'trabalho de segunda a sexta, 9h às 18h', 'Confirmar 1 item');
      await nav(page, 'Dia').click();
      await doubleTap(page, await center(button(page, new RegExp(`^Livre, ${from} a ${to} `))), ms);
      await expect(page).toHaveURL(/#\/novo$/);
      await expect(page.getByRole('radio', { name: 'Compromisso fixo' })).toBeChecked();
      await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1);
      await expect(page.getByRole('checkbox', { name: 'Ter' })).toBeChecked();
    });
  }

  for (const screen of ['Dia', 'Semana'] as const) {
    test(`${screen}: toque duplo na sessão (${ms} ms) só abre os detalhes`, async ({ page }) => {
      const session = await sessionOn(page, screen);
      const point = await alignWithLock(page, session, session);
      await doubleTap(page, point, ms);
      await expect(title(page)).toHaveText('Detalhes');
      // o ponto tocado é mesmo o de um botão da folha
      expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('dialog button') !== null, point)).toBe(true);
      await expect(lockButton(page)).toBeVisible();
    });

    test(`${screen}: toque duplo em "Travar" (${ms} ms) trava e não aciona o que está atrás`, async ({ page }) => {
      const session = await sessionOn(page, screen);
      const behind = screen === 'Dia' ? page.locator('button.day-card.gap').first() : session;
      await alignWithLock(page, session, behind);
      await activate(session);
      await doubleTap(page, await center(lockButton(page)), ms);
      await expect(page.getByRole('status').filter({ hasText: 'Sessão travada.' })).toBeVisible();
      await expect(dialog(page)).toHaveCount(0);
      await expect(button(page, 'Desfazer')).toBeVisible();
      await expect(page).toHaveURL(screen === 'Dia' ? /#\/dia$/ : /#\/semana$/);
    });
  }
}

for (const ms of [80, 200, 350]) {
  test(`toque duplo em "+ Adicionar" (${ms} ms) não mexe no formulário`, async ({ page }) => {
    await page.goto('/#/semana');
    await doubleTap(page, await center(nav(page, 'Adicionar')), ms);
    await expect(page).toHaveURL(/#\/adicionar$/);
    await expect(page.getByRole('radio', { name: 'Compromisso fixo' })).toBeChecked();
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

test('teclado não é atrasado: ativar logo depois de um toque que abriu a folha funciona', async ({ page }) => {
  const session = await sessionOn(page, 'Dia');
  await session.click();
  await lockButton(page).press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Sessão travada.' })).toBeVisible();
});
