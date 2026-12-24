// T-104: os passos da subrotina nos detalhes do item, na Semana e no Dia, a 360 px e a 320 px, com a rede cortada.
// Hoje é terça, 22/12/2026, 14:20 (relógio simulado). Fixos e passos entram pela própria interface. Dados fictícios.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const box = (page: Page, name: string) => dialog(page).getByRole('checkbox', { name, exact: true });
const block = (page: Page, title: string) => page.getByRole('button', { name: new RegExp(`^${title}`) }).first();
const slot = (page: Page, title: string) => page.locator('.slot').filter({ hasText: title }).first();

// espera a guarda de toque duplo (500 ms), como uma pessoa
const tap = async (target: Locator) => {
  await target.page().waitForTimeout(600);
  await target.click();
};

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
  await tap(button(page, 'Entender'));
  await tap(button(page, items === 1 ? 'Confirmar 1 item' : `Confirmar ${items} itens`));
  await expect(page.getByText(/(item salvo|itens salvos)\./)).toBeVisible();
}

const open = async (page: Page) => {
  await page.evaluate(() => void (location.hash = '#/dia'));
  await tap(block(page, 'trabalho'));
  await expect(dialog(page)).toBeVisible();
};

/** Na tela da lista, escreve os passos e volta. */
async function fillList(page: Page, items: readonly string[]) {
  const field = page.getByRole('textbox', { name: 'Novo item' });
  for (const item of items) {
    await field.fill(item);
    await field.press('Enter');
    await expect(field).toHaveValue('');
  }
  await tap(button(page, 'Voltar'));
}

const routine = 'trabalho de segunda a sexta, 9h às 18h';

test('Dia: sem passos oferece criar; marca com "Desfazer", nada marcado sozinho, a 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await enter(page, routine, 1);
  // um dia que não é hoje: a volta da lista tem de cair nele
  await page.evaluate(() => void (location.hash = '#/dia'));
  const shown = page.locator('.day-main .week-nav h2');
  await expect(shown).toHaveText('Terça, 22 dezembro');
  await tap(button(page, 'Próximo dia'));
  await expect(shown).toHaveText('Quarta, 23 dezembro');
  await open(page);
  await expect(dialog(page).getByRole('heading', { name: /^Subrotina de / })).toBeVisible();
  await expect(dialog(page).getByText('vale para todos os itens desse tipo')).toBeVisible();
  await expect(dialog(page).getByText('Ainda não há passos.')).toBeVisible();
  await tap(dialog(page).getByRole('link', { name: /^Criar a lista de / }));
  await fillList(page, ['<i>Abrir a agenda</i>', 'Separar material']);

  // voltou ao Dia; o cartão do tipo conta os passos
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dia');
  await expect(shown).toHaveText('Quarta, 23 dezembro');
  await open(page);
  await expect(dialog(page).getByRole('checkbox')).toHaveCount(2);
  await expect(dialog(page).locator('i')).toHaveCount(0);
  for (const item of await dialog(page).getByRole('checkbox').all()) await expect(item).not.toBeChecked();
  expect(await dialog(page).evaluate((el) => el.scrollTop)).toBe(0);

  // posição no conteúdo da folha (o próprio clique pode rolá-la para tirar a caixa de trás do rodapé)
  const place = () => box(page, 'Separar material').evaluate((el) => el.getBoundingClientRect().y + el.closest('dialog')!.scrollTop - el.closest('dialog')!.getBoundingClientRect().y);
  const height = () => dialog(page).evaluate((el) => el.scrollHeight);
  const before = [await place(), await height()];
  await tap(box(page, 'Separar material'));
  await expect(box(page, 'Separar material')).toBeChecked();
  await expect(box(page, 'Separar material')).toBeFocused();
  await expect(dialog(page).getByText('1 pendente de 2')).toBeVisible();
  // o "Desfazer" não desloca o que está sob o dedo
  expect([await place(), await height()]).toEqual(before);
  await expect(page.locator('.day-main > .rows')).toContainText('1 pendente de 2');
  // pelo teclado: depois do "Desfazer" o foco volta à caixa, e um segundo Enter não fecha a folha
  await dialog(page).getByRole('button', { name: 'Desfazer' }).focus();
  await page.keyboard.press('Enter');
  await expect(box(page, 'Separar material')).not.toBeChecked();
  await expect(box(page, 'Separar material')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= 320)).toBe(true);
  expect(await dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  for (const target of await dialog(page).locator('a.btn, button.btn, label.task-check').all()) {
    const size = await target.boundingBox();
    if (size) expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
  }
  await expectAccessible(page);
});

test('guarda de toque: o segundo toque no mesmo ponto ao abrir a folha não marca nada', async ({ page }) => {
  await enter(page, routine, 1);
  await open(page);
  await tap(dialog(page).getByRole('link', { name: /^Criar a lista de / }));
  await fillList(page, Array.from({ length: 6 }, (_, i) => `Passo ${i + 1}`));
  await open(page);
  const point = (await box(page, 'Passo 1').boundingBox())!;
  await tap(dialog(page).getByRole('button', { name: 'Fechar' }));
  await page.waitForTimeout(600);
  // abre pelo bloco e repete o toque onde a primeira caixa vai aparecer
  await block(page, 'trabalho').evaluate((el, at) => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: at.x, clientY: at.y }));
  }, { x: point.x + 4, y: point.y + 4 });
  await expect(box(page, 'Passo 1')).toBeVisible();
  await page.mouse.click(point.x + 4, point.y + 4);
  await expect(box(page, 'Passo 1')).not.toBeChecked();
});

test('lista longa rola dentro da folha a 320 px sem prender a página', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await enter(page, routine, 1);
  await open(page);
  await tap(dialog(page).getByRole('link', { name: /^Criar a lista de / }));
  await fillList(page, Array.from({ length: 30 }, (_, i) => `Passo ${i + 1}`));
  await open(page);
  await expect(dialog(page).getByRole('checkbox')).toHaveCount(30);
  const sheet = dialog(page);
  expect(await sheet.evaluate((el) => [el.scrollTop, el.scrollHeight > el.clientHeight])).toEqual([0, true]);
  await expect(sheet.getByRole('button', { name: 'Fechar' })).toBeInViewport();
  const pageAt = await page.evaluate(() => window.scrollY);

  await sheet.hover();
  for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 500);
  await expect.poll(() => sheet.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThan(2);
  await expect(box(page, 'Passo 30')).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(pageAt);
  await tap(box(page, 'Passo 30'));
  await expect(box(page, 'Passo 30')).toBeChecked();
  await expect(sheet.getByRole('button', { name: 'Desfazer' })).toBeInViewport();

  await tap(sheet.getByRole('button', { name: 'Fechar' }));
  // fechada a folha, a página volta a rolar
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(pageAt);
});

test('Semana: blocos agrupados mostram uma lista por tipo; semana passada só consulta; a lista volta à mesma semana', async ({ page }) => {
  await enter(page, `${routine}; faculdade de segunda a sexta das 14h às 16h`, 2);
  await page.evaluate(() => void (location.hash = '#/semana'));
  // uma semana que não é a atual: a volta da lista tem de cair nela
  const range = page.locator('.week-nav h2');
  const current = await range.innerText();
  await tap(button(page, 'Próxima semana'));
  await expect(range).not.toHaveText(current);
  const next = await range.innerText();
  await tap(slot(page, 'trabalho'));
  await expect(dialog(page).getByRole('heading', { name: /^Subrotina de / })).toHaveCount(2);
  await tap(dialog(page).getByRole('link', { name: /^Criar a lista de / }).first());
  await fillList(page, ['Conferir o material']);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Semana');
  await expect(range).toHaveText(next);

  await tap(button(page, 'Semana anterior'));
  await expect(range).toHaveText(current);
  await tap(button(page, 'Semana anterior'));
  await tap(slot(page, 'trabalho'));
  await expect(dialog(page).getByText('Semana passada: só consulta.')).toBeVisible();
  await expect(box(page, 'Conferir o material')).toBeDisabled();
});

test('aba só de leitura: a lista aparece, sem marcar', async ({ page, context }) => {
  await enter(page, routine, 1);
  await open(page);
  await tap(dialog(page).getByRole('link', { name: /^Criar a lista de / }));
  await fillList(page, ['Conferir o material']);

  await context.setOffline(false);
  const second = await context.newPage();
  await second.clock.setFixedTime('2026-12-22T14:20:00');
  await second.goto('/#/dia');
  await tap(block(second, 'trabalho'));
  await expect(dialog(second).getByText('Esta aba está só para leitura: não dá para marcar aqui.')).toBeVisible();
  await expect(box(second, 'Conferir o material')).toBeDisabled();
});


test('aba só de leitura sem passos: avisa e não oferece criar a lista', async ({ page, context }) => {
  await enter(page, routine, 1);

  await context.setOffline(false);
  const second = await context.newPage();
  await second.clock.setFixedTime('2026-12-22T14:20:00');
  await second.goto('/#/dia');
  await tap(block(second, 'trabalho'));
  await expect(dialog(second).getByText('Esta aba está só para leitura: não dá para criar a lista aqui.')).toBeVisible();
  await expect(dialog(second).getByRole('link', { name: /^Criar a lista de / })).toHaveCount(0);
});
