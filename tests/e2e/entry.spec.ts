// T-032: telas 03 e 05 a 360 px, com a rede cortada pelo navegador depois de carregar (RF-01, RN-34, RN-73, E-02,
// SEC-01). Simula rede cortada, não o service worker (T-065). Frases fictícias.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const field = (page: Page) => page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' });
const submit = (page: Page) => page.getByRole('button', { name: 'Entender' });
const next = (page: Page) => page.getByRole('button', { name: 'Continuar' });
const group = (page: Page, name: string) => page.getByRole('group', { name });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png`, fullPage: true });
const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

let requests: string[];
let problems: string[];

test.beforeEach(async ({ page, context }) => {
  requests = [];
  problems = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective}`));
  });
  // o único recurso ausente conhecido é o favicon (não há um no projeto ainda)
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(`${m.text()} ${m.location().url}`));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('dialog', (d) => {
    problems.push(`dialog ${d.message()}`);
    void d.dismiss();
  });
  await page.goto('/#/adicionar');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  page.on('request', (r) => requests.push(r.url()));
});

test.afterEach(() => {
  expect(requests, 'nenhuma requisição depois de carregar').toEqual([]);
  expect(problems).toEqual([]);
});

test('E-02: horário ambíguo mostra a pergunta e segue com a resposta, sem rede', async ({ page }) => {
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  await field(page).fill('academia às 6');
  await expectAccessible(page);
  await shot(page, 't032-03-entrada');
  await submit(page).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Falta um detalhe' })).toBeVisible();
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(group(page, 'Em quais dias?')).toBeFocused();
  await expect(next(page)).toBeDisabled();

  await group(page, 'Em quais dias?').getByText('Seg', { exact: true }).click();
  await group(page, 'Em quais dias?').getByText('Qua', { exact: true }).click();
  await group(page, 'A que horas começa?').getByText('18:00 (noite)').click();
  await expect(next(page)).toBeDisabled();
  await group(page, 'Quanto tempo dura?').getByText('Outro').click();
  await page.getByLabel('Outra duração').selectOption('45');
  await expect(next(page)).toBeEnabled();

  for (const chip of await page.locator('.chip').all()) {
    const box = await chip.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);
  await shot(page, 't032-05-pergunta');

  await next(page).click();
  await expect(page.getByRole('status')).toHaveText('Itens lidos: 1 — revisão em breve');
  await expect(page.getByRole('navigation')).toBeVisible();
  await expectAccessible(page);
  await shot(page, 't032-resumo');

  // o texto continua lá ao voltar e ao trocar de tela
  await page.getByRole('button', { name: 'Voltar ao texto' }).click();
  await page.getByRole('link', { name: 'Semana' }).click();
  await page.getByRole('link', { name: 'Adicionar' }).click();
  await expect(field(page)).toHaveValue('academia às 6');
});

test('texto vazio, 2000 caracteres, 50 itens e texto não entendido', async ({ page }) => {
  await submit(page).click();
  await expect(page.getByRole('alert')).toHaveText('Escreva algo para eu entender.');

  await field(page).fill('a'.repeat(2000));
  await expect(page.locator('#add-counter')).toHaveText('2000 / 2000 caracteres · até 50 itens');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await field(page).fill('a'.repeat(2001));
  await expect(page.locator('#add-counter')).toHaveText('2001 / 2000 caracteres · até 50 itens');
  await expect(page.getByRole('alert')).toContainText('passou de 2000 caracteres');
  await submit(page).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Adicionar');
  await expect(field(page)).toHaveValue('a'.repeat(2001));
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);
  await shot(page, 't032-limite');

  const lines = (n: number) => Array.from({ length: n }, () => 'seg 9 às 18 aula').join('\n');
  await field(page).fill(lines(51));
  await submit(page).click();
  await expect(page.getByRole('alert')).toHaveText('Há mais de 50 itens no texto. Envie em partes.');
  await field(page).fill(lines(50));
  await submit(page).click();
  await expect(page.getByRole('status')).toHaveText('Itens lidos: 50 — revisão em breve');

  await page.getByRole('button', { name: 'Voltar ao texto' }).click();
  await field(page).fill('preciso ver mais a minha mãe');
  await submit(page).click();
  await expect(page.getByRole('alert')).toContainText('Não entendi nenhum item');
  await expect(page.getByRole('listitem')).toHaveText(['preciso ver mais a minha mãe']);
});

test('SEC-01: marcação digitada aparece como texto e nenhum elemento é criado', async ({ page }) => {
  const hostile = '<img src=x onerror=alert(1)>';
  await field(page).fill(`seg 9 às 18 aula; ${hostile}`);
  await submit(page).click();
  await expect(page.getByRole('status')).toHaveText('Itens lidos: 1 — revisão em breve');
  await expect(page.getByRole('listitem')).toHaveText([hostile]);
  await expect(page.locator('#app img')).toHaveCount(0);

  await page.getByRole('button', { name: 'Voltar ao texto' }).click();
  await field(page).fill('<b>academia</b> às 6');
  await submit(page).click();
  await expect(page.locator('mark').first()).toHaveText('<b>academia</b> às 6');
  await expect(page.locator('#app b')).toHaveCount(0);
});

test('exemplos preenchem o campo e a duração dita que não cabe vira pergunta', async ({ page }) => {
  await page.getByRole('button', { name: 'estudar 2h por semana' }).click();
  await expect(field(page)).toHaveValue('estudar 2h por semana');
  await submit(page).click();
  await expect(page.getByRole('status')).toHaveText('Itens lidos: 1 — revisão em breve');

  await page.getByRole('button', { name: 'Voltar ao texto' }).click();
  await field(page).fill('plantão sexta às 10 por 16 horas');
  await submit(page).click();
  await group(page, 'A que horas começa?').getByText('10:00 (manhã)').click();
  await expect(group(page, 'Quanto tempo dura?')).toBeVisible();
  await expect(next(page)).toBeDisabled();
  await group(page, 'Quanto tempo dura?').getByText('1 h', { exact: true }).click();
  await expect(next(page)).toBeEnabled();
});

test('pergunta que nasce de uma resposta continua visível e trocável, só pelo teclado', async ({ page }) => {
  await field(page).fill('plantão sexta às 10 por 16 horas');
  await submit(page).press('Enter');
  await expect(group(page, 'A que horas começa?')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  const duration = group(page, 'Quanto tempo dura?');
  await expect(duration).toBeVisible();
  await page.keyboard.press('Tab');
  // a primeira seta já marca uma opção: o grupo fica, com o foco nele
  const option = (name: string) => duration.getByRole('radio', { name, exact: true });
  for (const [key, name] of [['ArrowRight', '1 h'], ['ArrowRight', '2 h'], ['ArrowLeft', '1 h']] as const) {
    await page.keyboard.press(key);
    await expect(option(name)).toBeChecked();
    await expect(option(name)).toBeFocused();
    await expect(next(page)).toBeEnabled();
  }

  // "Outro": escolher no seletor também não tira o grupo nem o foco
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(option('Outro')).toBeChecked();
  const other = page.getByLabel('Outra duração');
  await page.keyboard.press('Tab');
  await expect(other).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(other).toHaveValue('15');
  await expect(other).toBeFocused();
  await expect(duration).toBeVisible();
  await expect(next(page)).toBeEnabled();
});

test('duplo toque em "Continuar" não navega para outra tela', async ({ page }) => {
  await field(page).fill('academia às 6');
  await submit(page).click();
  await group(page, 'Em quais dias?').getByText('Seg', { exact: true }).click();
  await group(page, 'A que horas começa?').getByText('18:00 (noite)').click();
  await group(page, 'Quanto tempo dura?').getByText('1 h', { exact: true }).click();
  await next(page).scrollIntoViewIfNeeded();
  const box = await next(page).boundingBox();
  if (!box) throw new Error('sem botão');
  const [x, y] = [box.x + 12, box.y + box.height / 2];
  await page.mouse.click(x, y);
  await expect(page.getByRole('status')).toBeVisible();
  await page.mouse.click(x, y);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Adicionar');
  await expect(page.getByRole('navigation')).toBeVisible();
});

test('a frase de exemplo do mockup 03 vira dois itens', async ({ page }) => {
  await field(page).fill('Trabalho de segunda a sexta, 9h às 18h. Academia 1h, 3 vezes por semana, à noite.');
  await submit(page).click();
  await expect(page.getByRole('status')).toHaveText('Itens lidos: 2 — revisão em breve');
  await expect(page.getByRole('listitem')).toHaveCount(0);
});
