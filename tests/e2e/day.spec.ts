// T-043: tela 08 (visão do dia) a 360 px, com a rede cortada (RF-14, E-04, RN-08, RN-33, RN-65, D-81).
// Hoje é terça, 22/12/2026, 14:20 (relógio simulado). Os fixos entram pela própria interface. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 2 }).first();
const dialog = (page: Page) => page.getByRole('dialog');
const gap = (page: Page, from: string, to: string) => button(page, new RegExp(`^Livre, ${from} a ${to} .*Adicionar aqui$`));
const now = (page: Page) => page.locator('.day-now, .day-now-row');
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

async function check(page: Page, file: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  for (const target of await page.locator('main button, main a').all()) {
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
  await page.goto('/#/dia');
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
  await button(page, `Confirmar ${items} itens`).click();
}

const routine = 'trabalho de segunda a sexta, 9h às 18h; faculdade terça e quinta das 19h às 22h';

test('dia vazio, hora atual, anterior, próximo e hoje', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dia');
  await expect(heading(page)).toHaveText('Terça, 22 dezembro');
  await expect(gap(page, '06:00', '22:00')).toBeVisible();
  await expect(now(page)).toHaveText('agora 14:20');
  await expect(button(page, 'Hoje')).toHaveAttribute('aria-disabled', 'true');
  await check(page, 't043-08-vazio');

  await button(page, 'Próximo dia').click();
  await expect(heading(page)).toHaveText('Quarta, 23 dezembro');
  await expect(now(page)).toHaveCount(0);
  await button(page, 'Hoje').click();
  await expect(heading(page)).toHaveText('Terça, 22 dezembro');
  await button(page, 'Dia anterior').click();
  await expect(heading(page)).toHaveText('Segunda, 21 dezembro');
  await expect(now(page)).toHaveCount(0);
});

test('toques rápidos repetidos não se perdem, cruzando semana e ano', async ({ page }) => {
  const quick = (name: string, times: number) =>
    button(page, name).evaluate((el, n) => {
      for (let i = 0; i < n; i += 1) (el as HTMLButtonElement).click();
    }, times);
  await quick('Próximo dia', 12);
  await expect(heading(page)).toHaveText('Domingo, 3 janeiro 2027');
  await quick('Dia anterior', 12);
  await expect(heading(page)).toHaveText('Terça, 22 dezembro');
  await expect(now(page)).toHaveCount(1);
  // sem esperar a tela entre um toque e outro
  await button(page, 'Próximo dia').dblclick();
  await expect(heading(page)).toHaveText('Quinta, 24 dezembro');
  await quick('Hoje', 1);
  await button(page, 'Próximo dia').click();
  await expect(heading(page)).toHaveText('Quarta, 23 dezembro');
});

test('linha do tempo com fixos e lacunas; a hora atual anda e o dia vira', async ({ page }) => {
  await enter(page, routine, 2);
  await nav(page, 'Dia').click();
  const line = page.getByRole('list', { name: 'Linha do tempo de Terça, 22 dezembro' });
  await expect(line.locator('.day-card')).toHaveText([/Livre, 06:00 a 09:00/, /trabalho.*09:00 a 18:00 · fixo/, /Livre, 18:00 a 19:00/, /faculdade.*19:00 a 22:00 · fixo/]);
  await expect(page.locator('.day-row').filter({ has: now(page) })).toContainText('trabalho');
  await check(page, 't043-08-fixos');

  await page.clock.setFixedTime('2026-12-22T22:30:00');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(now(page)).toHaveText('agora 22:30');
  await page.clock.setFixedTime('2026-12-23T00:10:00');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(heading(page)).toHaveText('Quarta, 23 dezembro');
  await expect(now(page)).toHaveText('agora 00:10');
});

test('E-04: "Adicionar aqui" abre o formulário preenchido e volta ao mesmo dia', async ({ page }) => {
  await enter(page, routine, 2);
  await nav(page, 'Dia').click();
  await button(page, 'Próximo dia').click();
  await gap(page, '18:00', '22:00').click();

  await expect(page).toHaveURL(/#\/novo$/);
  await expect(page.getByRole('checkbox', { name: 'Qua' })).toBeChecked();
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1);
  await expect(field(page, 'Início')).toHaveValue('18:00');
  await expect(field(page, 'Fim')).toHaveValue('19:00');
  // trocar o tipo de item e voltar não perde o preenchimento
  await page.getByRole('radio', { name: 'Atividade a encaixar' }).check();
  await page.getByRole('radio', { name: 'Compromisso fixo' }).check();
  await expect(field(page, 'Início')).toHaveValue('18:00');
  await page.getByRole('textbox', { name: 'Nome' }).fill('inglês');
  await button(page, 'Salvar').click();

  await expect(heading(page)).toHaveText('Quarta, 23 dezembro');
  await expect(page.getByRole('status').filter({ hasText: 'Salvo.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver semana', exact: true })).toBeVisible();
  await expect(button(page, /^inglês 18:00 a 19:00 · fixo/)).toBeVisible();
  await expect(gap(page, '19:00', '22:00')).toBeVisible();

  // voltar sem salvar também volta ao dia; o formulário aberto por outro caminho vem em branco
  await gap(page, '19:00', '22:00').click();
  await expect(page).toHaveURL(/#\/novo$/);
  // pelo `main`: a tela do Dia ainda pode estar na frente, e o "Dia" da barra inferior some no formulário
  await page.getByRole('main').getByRole('link', { name: 'Dia', exact: true }).click();
  await expect(heading(page)).toHaveText('Quarta, 23 dezembro');
  await page.goto('/#/novo');
  await expect(field(page, 'Início')).toHaveValue('');
});

test('sessão: detalhes, travar, mover, desfazer e semana passada só para consulta', async ({ page }) => {
  await enter(page, 'trabalho de segunda a sexta, 9h às 18h; academia 1h, 1 vez por semana, só à noite', 2);
  await nav(page, 'Semana').click();
  await button(page, 'Montar semana').click();
  const slot = page.getByRole('button', { name: /^academia, .*sessão/ });
  await expect(slot).toHaveCount(1);
  const [, short, date] = (await slot.getAttribute('aria-label'))!.match(/, (\p{L}+) (\d+),/u)!;
  const steps = Number(date) - 22;
  await nav(page, 'Dia').click();
  for (let n = 0; n < Math.abs(steps); n += 1) await button(page, steps > 0 ? 'Próximo dia' : 'Dia anterior').click();
  await expect(heading(page)).toContainText(`, ${date} dezembro`);

  const session = page.locator('.day-card.session');
  await expect(session).toContainText('academia');
  await expect(session).toHaveCSS('border-style', 'dashed');
  await session.click();
  await expect(dialog(page)).toContainText(`${short} ${date}`);
  await expectAccessible(page);
  await dialog(page).getByRole('button', { name: /^Travar: / }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Sessão travada.' })).toBeVisible();
  await expect(session).toContainText('travada');
  await button(page, 'Desfazer').click();
  await expect(session).not.toContainText('travada');

  await session.click();
  await dialog(page).getByRole('button', { name: /^Mover: / }).click();
  await dialog(page).getByRole('combobox', { name: 'Início' }).selectOption({ label: '20:30' });
  await button(page, 'Salvar').click();
  await expect(session).toContainText('20:30 a 21:30');
  await check(page, 't043-08-sessao');

  await session.click();
  await dialog(page).getByRole('button', { name: /^Adicionar outra: / }).click();
  await expect(dialog(page).getByRole('button', { name: `${short} ${date}`, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Cancelar').click();

  // até o domingo, 20 (semana anterior)
  for (let n = 0; n < steps + 2; n += 1) await button(page, 'Dia anterior').click();
  await expect(page.getByText('Semana passada: só para consulta.')).toBeVisible();
  await expect(page.getByText('Adicionar aqui')).toHaveCount(0);
  await expect(page.locator('.day-card.gap')).not.toHaveCount(0);
});
