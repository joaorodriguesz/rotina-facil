// T-051 (revisão de QA, G1): o aviso com "Desfazer" recebe o foco sem rolar a página, a 320 px, no Dia, em Tarefas e na
// subrotina. Compara só o `scrollY` de antes e de depois: não depende da largura da fonte. Dados fictícios.
import { test, expect, type Locator, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);
/** Passa a guarda de toque duplo (tap-guard.ts). */
const settle = (page: Page) => page.waitForTimeout(600);

/** Leva o alvo ao meio da tela (longe das barras fixas), age e confere que a página não saiu do lugar. */
async function keepsPlace(page: Page, target: Locator, act: () => Promise<void> = () => target.click()) {
  await settle(page);
  // precondição: há o que rolar
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeGreaterThan(100);
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const before = await scrollY(page);
  await act();
  await expect(button(page, 'Desfazer')).toBeFocused();
  await expect(button(page, 'Desfazer')).toBeInViewport();
  expect(await scrollY(page)).toBe(before);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime('2026-12-22T14:20:00');
});

test('subrotina: marcar um item não rola a página', async ({ page }) => {
  await page.goto('/#/tipos');
  await page.getByRole('link').filter({ has: page.getByText('Trabalho', { exact: true }) }).click();
  const field = page.getByRole('textbox', { name: 'Novo item' });
  for (let i = 1; i <= 12; i++) {
    await field.fill(`Item ${i}`);
    await field.press('Enter');
    await expect(page.getByRole('checkbox', { name: `Item ${i}`, exact: true })).toBeVisible();
  }
  await keepsPlace(page, page.getByRole('checkbox', { name: 'Item 3', exact: true }));
});

test('tarefas: remover uma tarefa não rola a página', async ({ page }) => {
  await page.goto('/#/tarefas');
  const field = page.getByRole('textbox', { name: 'Nova tarefa' });
  for (let i = 1; i <= 12; i++) {
    await field.fill(`Tarefa ${i}`);
    await field.press('Enter');
    await expect(page.getByRole('main').locator('.task-name').nth(i - 1)).toHaveText(`Tarefa ${i}`);
  }
  // outra ação antes: tira o "Salvo." do topo, cuja saída mudaria o `scrollY` sem mexer no que se vê
  await settle(page);
  await page.getByRole('checkbox', { name: 'Tarefa 1', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Tarefa 1', exact: true })).toBeChecked();
  await expect(page.getByRole('status').filter({ hasText: /\S/ })).toHaveCount(0);
  await keepsPlace(page, button(page, 'Remover Tarefa 3'));
});

test('dia: travar uma sessão não rola a página', async ({ page }) => {
  await page.goto('/#/texto');
  await page
    .getByRole('textbox', { name: 'Sua rotina com as suas palavras' })
    .fill('trabalho de segunda a sexta, 9h às 18h; academia 1h, 1 vez por semana, só à noite');
  await button(page, 'Entender').click();
  await button(page, 'Confirmar 2 itens').click();
  await nav(page, 'Semana').click();
  await button(page, 'Montar semana').click();
  const slot = button(page, /^academia, .*sessão/);
  const [, date] = (await slot.getAttribute('aria-label'))!.match(/, \p{L}+ (\d+),/u)!;
  await nav(page, 'Dia').click();
  const steps = Number(date) - 22;
  for (let n = 0; n < Math.abs(steps); n += 1) await button(page, steps > 0 ? 'Próximo dia' : 'Dia anterior').click();
  const session = page.locator('.day-card.session');
  await keepsPlace(page, session, async () => {
    await session.click();
    await page.getByRole('dialog').getByRole('button', { name: /^Travar: / }).click();
  });
});
