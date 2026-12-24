// T-095 (D-83): tela inicial "Início" a 360 px, com a rede cortada. Relógio simulado; hoje é terça, 22/12/2026.
// Os itens entram pela própria interface. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name, exact: true });
const main = (page: Page) => page.getByRole('main');
const cards = (page: Page) => main(page).locator('.day-card');
const summary = (page: Page) => page.locator('.home-now');

async function at(page: Page, time: string) {
  await page.clock.setFixedTime(time);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

async function check(page: Page, file: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  for (const target of await page.locator('main a, main button, nav a').all()) {
    const box = (await target.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png`, fullPage: true });
}

let requests: string[];
let problems: string[];

test.beforeEach(async ({ page, context }) => {
  requests = [];
  problems = [];
  await page.clock.setFixedTime('2026-12-22T14:20:00');
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective}`));
  });
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  page.on('request', (r) => requests.push(r.url()));
});

test.afterEach(() => {
  expect(requests, 'nenhuma requisição depois de carregar').toEqual([]);
  expect(problems).toEqual([]);
});

async function enter(page: Page, text: string, items: number) {
  await page.evaluate(() => void (location.hash = '#/texto'));
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill(text);
  await button(page, 'Entender').click();
  await button(page, `Confirmar ${items} ${items === 1 ? 'item' : 'itens'}`).click();
  await expect(page.getByRole('status').filter({ hasText: /salvo/ })).toBeVisible();
}

test('o app abre em Início; dia vazio com atalho para Adicionar', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Início');
  await expect(nav(page, 'Início')).toHaveAttribute('aria-current', 'page');
  await expect(main(page)).toContainText('Terça, 22 dezembro');
  await expect(main(page)).toContainText('Nada marcado para hoje');
  await expect(main(page).getByRole('link', { name: 'Ver o dia' })).toBeVisible();
  await expect(main(page)).not.toContainText(/notific|avisaremos/i);
  await check(page, 't095-vazio');
  await main(page).getByRole('link', { name: 'Adicionar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Adicionar');
  await page.getByRole('link', { name: 'Cancelar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Início');
});

test('dia cheio: ordem, agora, próximo, tempo livre, virada do item e do dia', async ({ page }) => {
  await enter(page, 'faculdade terça e quinta das 19h às 22h; trabalho de segunda a sexta, 9h às 18h', 2);
  await nav(page, 'Início').click();
  await expect(cards(page)).toHaveText([/trabalho.*em andamento · 09:00 a 18:00 · fixo/, /faculdade.*próximo · 19:00 a 22:00 · fixo/]);
  await expect(summary(page)).toContainText('trabalho, até 18:00');
  await expect(summary(page)).toContainText('faculdade começa em 4 h');
  await expect(main(page)).toContainText('Tempo livre no dia:');
  await check(page, 't095-cheio');

  await at(page, '2026-12-22T18:00:00');
  await expect(summary(page)).toContainText('Nada em andamento.');
  await expect(cards(page).first()).toContainText('encerrado');
  await at(page, '2026-12-22T19:00:00');
  await expect(summary(page)).toContainText('faculdade, até 22:00');
  await expect(summary(page)).toContainText('Nada mais hoje.');

  await at(page, '2026-12-23T00:10:00');
  await expect(main(page)).toContainText('Quarta, 23 dezembro');
  await expect(cards(page)).toHaveText([/trabalho.*próximo/]);
});

test('lembretes: semana sem montar, o que não coube e a virada de semana', async ({ page }) => {
  await enter(page, 'trabalho de segunda a sexta, 9h às 18h; academia 1h, 1 vez por semana, só à noite', 2);
  await nav(page, 'Início').click();
  await expect(main(page).getByRole('heading', { name: 'Lembretes' })).toBeVisible();
  const notBuilt = main(page).getByRole('link', { name: /ainda não tem sessões montadas/ });
  await check(page, 't095-lembrete');
  await notBuilt.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Semana');
  await button(page, 'Montar semana').click();
  await expect(button(page, 'Aceitar semana')).toBeVisible();
  await nav(page, 'Início').click();
  await expect(main(page)).toContainText('Terça, 22 dezembro');
  await expect(notBuilt).toHaveCount(0);

  await at(page, '2026-12-28T08:00:00');
  await expect(main(page)).toContainText('Segunda, 28 dezembro');
  await expect(notBuilt).toBeVisible();
});

test('lembrete do que não coube leva aos motivos', async ({ page }) => {
  await enter(page, 'trabalho de segunda a sexta, 9h às 18h; academia 1h, 7 vezes por semana, só à noite', 2);
  await nav(page, 'Semana').click();
  await button(page, 'Montar semana').click();
  await expect(page.getByRole('link', { name: /não coube/ })).toBeVisible();
  await nav(page, 'Início').click();
  await main(page).getByRole('link', { name: /não coube/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Não coube');
});

test('o que vira a noite mostra o fim real em Agora, não 24:00', async ({ page }) => {
  await enter(page, 'trabalho terça das 22h às 6h', 1);
  await nav(page, 'Início').click();
  // A tela pode ainda não estar ouvindo o "visibilitychange" logo após a navegação: repete o aviso.
  await expect(async () => {
    await at(page, '2026-12-22T23:00:00');
    await expect(summary(page)).toContainText('trabalho, até 06:00 de amanhã', { timeout: 500 });
  }).toPass();
  await expect(summary(page)).not.toContainText('24:00');
  await at(page, '2026-12-23T01:00:00');
  await expect(summary(page)).toContainText('trabalho, até 06:00');
  await expect(summary(page)).not.toContainText('de amanhã');
});
