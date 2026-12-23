// T-062 (RF-24, RN-72, RN-76): lembrete de exportar com o relógio simulado do navegador. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const reminder = (page: Page) => page.getByRole('region', { name: 'Lembrete de exportar' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Passa a guarda de toque duplo (tap-guard.ts). */
const settle = (page: Page) => page.waitForTimeout(600);

async function addFixed(page: Page) {
  await page.goto('/#/novo');
  await page.getByRole('textbox', { name: 'Nome' }).fill('Curso');
  await page.getByRole('group', { name: 'Dias' }).getByText('Seg', { exact: true }).click();
  await page.getByLabel('Início').fill('09:00');
  await page.getByLabel('Fim').fill('10:00');
  await button(page, 'Salvar').click();
  await expect(page.getByRole('heading', { name: 'Curso', exact: true })).toBeVisible();
}

/** Abre a rota e espera a tela ler o banco, para "não há lembrete" valer alguma coisa. */
async function home(page: Page) {
  await page.goto('/#/inicio');
  await page.reload();
  await expect(page.getByRole('link', { name: 'Ver o dia' })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2026-12-01T12:00:00');
  await page.setViewportSize({ width: 320, height: 640 });
});

test('aparece 14 dias depois, adia por 3 e some ao exportar', async ({ page }) => {
  await addFixed(page);
  await page.clock.setFixedTime('2026-12-14T12:00:00');
  await home(page);
  await expect(reminder(page)).toHaveCount(0);

  await page.clock.setFixedTime('2026-12-15T12:00:00');
  await home(page);
  await expect(reminder(page)).toContainText('Você ainda não exportou seus dados');
  await expect(reminder(page)).not.toContainText('iPhone');
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: 'test-results/shots/lembrete-320.png' });

  await settle(page);
  await button(page, 'Depois').click();
  await expect(page.getByText('Certo. Lembro de novo em 3 dias.')).toBeFocused();
  await page.clock.setFixedTime('2026-12-17T12:00:00');
  await home(page);
  await expect(reminder(page)).toHaveCount(0);

  await page.clock.setFixedTime('2026-12-18T12:00:00');
  await page.goto('/#/semana');
  await settle(page);
  await reminder(page).getByRole('link', { name: 'Exportar agora' }).click();
  await settle(page);
  await Promise.all([page.waitForEvent('download'), button(page, 'Baixar arquivo').click()]);
  await expect(page.getByText('Última exportação: hoje.')).toBeVisible();
  await home(page);
  await expect(reminder(page)).toHaveCount(0);

  await page.clock.setFixedTime('2027-01-01T12:00:00');
  await home(page);
  await expect(reminder(page)).toContainText('Faz 14 dias desde a última exportação');
});

test('o intervalo se altera na tela de exportar', async ({ page }) => {
  await addFixed(page);
  await page.goto('/#/exportar');
  const interval = page.getByRole('combobox', { name: 'Lembrar de exportar' });
  await expect(interval).toHaveValue('14');
  await interval.selectOption('30');
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);
  await page.reload();
  await expect(interval).toHaveValue('30');

  await page.clock.setFixedTime('2026-12-30T12:00:00');
  await home(page);
  await expect(reminder(page)).toHaveCount(0);
  await page.clock.setFixedTime('2026-12-31T12:00:00');
  await home(page);
  await expect(reminder(page)).toBeVisible();
});

test('copiar o texto só conta como exportação depois de a pessoa confirmar', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async () => undefined;
  });
  await addFixed(page);
  await page.goto('/#/exportar');
  await settle(page);
  await button(page, 'Copiar o texto').click();
  await expect(page.getByRole('status')).toContainText('Ele ainda não está guardado');
  await expect(page.getByText('Você ainda não exportou.')).toBeVisible();
  await settle(page);
  await button(page, 'Já guardei o texto').click();
  await expect(page.getByText('Última exportação: hoje.')).toBeVisible();
});

test.describe('iPhone', () => {
  // só o texto muda: o navegador continua sendo o dos testes; nada aqui verifica o Safari (R-03)
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' });

  test('o lembrete explica o risco de apagamento', async ({ page }) => {
    await addFixed(page);
    await page.clock.setFixedTime('2026-12-15T12:00:00');
    await home(page);
    await expect(reminder(page)).toContainText('o Safari pode apagar os dados depois de cerca de 7 dias sem uso');
    expect(await noHorizontalScroll(page)).toBe(true);
  });
});
