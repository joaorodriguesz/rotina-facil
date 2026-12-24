// T-093 (D-81, D-82): "+ Adicionar" abre o formulário, sem texto livre; horas no seletor nativo (RN-02, RF-06).
// A 360 px, com a rede cortada. Hoje é terça, 22/12/2026. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const name = (page: Page) => page.getByRole('textbox', { name: 'Nome' });
const start = (page: Page) => page.getByLabel('Início');
const end = (page: Page) => page.getByLabel('Fim');
const day = (page: Page, d: string) => page.getByRole('group', { name: 'Dias' }).getByText(d, { exact: true });
/** Passa a guarda de toque duplo (tap-guard.ts): o próximo toque cai perto do anterior. */
const settle = (page: Page) => page.waitForTimeout(600);
const card = (page: Page, title: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

async function check(page: Page, file: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png`, fullPage: true });
}

const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction('fixed').objectStore('fixed').getAll();
          get.onsuccess = () => {
            open.result.close();
            resolve(get.result);
          };
        };
      }),
  );

/** Nada na tela leva ao texto livre, às perguntas ou à revisão. */
async function noTextEntry(page: Page) {
  await expect(page.locator('a[href="#/texto"]')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' })).toHaveCount(0);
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
  await page.goto('/#/semana');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  page.on('request', (r) => requests.push(r.url()));
});

test.afterEach(() => {
  expect(requests, 'nenhuma requisição depois de carregar').toEqual([]);
  expect(problems).toEqual([]);
});

test('cria um fixo e uma atividade por "Adicionar" e monta a semana, sem rede', async ({ page }) => {
  await noTextEntry(page);
  await settle(page);
  await link(page, 'Adicionar').click();
  await expect(heading(page)).toHaveText('Adicionar');
  await expect(page.getByRole('radio', { name: 'Compromisso fixo' })).toBeChecked();
  await expect(page.getByRole('group', { name: 'O que é?' })).toHaveAccessibleDescription(/dia e hora certos.*procura um horário livre/);
  await noTextEntry(page);
  await check(page, 't093-adicionar');

  await name(page).fill('Trabalho');
  await day(page, 'Ter').click();
  await start(page).fill('09:00');
  await end(page).fill('18:00');
  await button(page, 'Salvar').click();
  // primeiro cadastro (T-068): leva à semana; a lista continua em "Meus itens"
  await expect(heading(page)).toHaveText('Semana');
  await page.evaluate(() => void (location.hash = '#/itens'));
  await expect(card(page, 'Trabalho')).toContainText('Ter, 09:00–18:00');
  await noTextEntry(page);
  await settle(page);
  await link(page, 'Semana').click();
  await expect(heading(page)).toHaveText('Semana');

  await settle(page);
  await link(page, 'Adicionar').click();
  await page.getByText('Atividade a encaixar', { exact: true }).click();
  await name(page).fill('Academia');
  await page.getByLabel('Duração de cada vez').selectOption('60');
  await page.getByLabel('Vezes por semana').selectOption('2');
  await button(page, 'Salvar').click();
  await expect(card(page, 'Academia')).toContainText('2 x por semana');

  await settle(page);
  await link(page, 'Semana').click();
  await button(page, 'Montar semana').click();
  await expect(button(page, 'Aceitar semana')).toBeVisible();
  await expect(page.locator('.blk.session')).toHaveCount(2);
  await check(page, 't093-semana');
});

test('"Cancelar" volta à tela anterior; aberto direto, vai ao Início; "Meus itens" segue no item novo', async ({ page }) => {
  await settle(page);
  await link(page, 'Dia').click();
  await settle(page);
  await link(page, 'Adicionar').click();
  await expect(link(page, 'Meus itens')).toHaveCount(0);
  await settle(page);
  await link(page, 'Cancelar').click();
  await expect(heading(page)).toHaveText('Dia');

  // sem tela anterior no app: a reserva é o Início
  await page.context().setOffline(false);
  await page.goto('about:blank');
  await page.goto('/#/adicionar');
  await page.waitForLoadState('networkidle');
  requests.length = 0;
  await link(page, 'Cancelar').click();
  await expect(heading(page)).toHaveText('Início');

  await settle(page);
  await link(page, 'Mais').click();
  await settle(page);
  await link(page, 'Meus itens').click();
  await settle(page);
  await link(page, 'Novo item').click();
  await expect(link(page, 'Cancelar')).toHaveCount(0);
  await expect(link(page, 'Meus itens')).toBeVisible();
});

test('RN-02: 09:07 não é gravado; fim 00:00 é 24:00; travessia da meia-noite avisa "dia seguinte"', async ({ page }) => {
  await settle(page);
  await link(page, 'Adicionar').click();
  await name(page).fill('Curso');
  await day(page, 'Seg').click();

  // enquanto o foco está no campo, o horário fora da grade ainda não é apontado
  await start(page).fill('09:01');
  await expect(start(page)).toBeFocused();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await start(page).fill('09:07');
  await end(page).fill('10:07');
  await end(page).blur();
  await expect(start(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(start(page)).toHaveAccessibleDescription('Use minutos de 15 em 15: 00, 15, 30 ou 45.');
  await expect(end(page)).toHaveAccessibleDescription('Use minutos de 15 em 15: 00, 15, 30 ou 45.');
  await expect(button(page, 'Salvar')).toBeDisabled();
  await check(page, 't093-fora-da-grade');
  expect(await stored(page)).toEqual([]);

  await start(page).fill('22:00');
  await end(page).fill('00:00');
  await expect(end(page)).toHaveValue('00:00');
  await expect(end(page)).toHaveAccessibleDescription(/vale como 24:00/);
  await expect(page.getByText('termina no dia seguinte')).toHaveCount(0);
  await check(page, 't093-meia-noite');
  await button(page, 'Salvar').click();
  // primeiro cadastro (T-068): leva à semana; a lista continua em "Meus itens"
  await expect(heading(page)).toHaveText('Semana');
  await page.evaluate(() => void (location.hash = '#/itens'));
  await expect(card(page, 'Curso')).toContainText('Seg, 22:00–24:00');
  expect(await stored(page)).toMatchObject([{ days: [0], start: 1320, end: 1440, pairId: null }]);

  await settle(page);
  await link(page, 'Adicionar').click();
  await name(page).fill('Plantão');
  await day(page, 'Sex').click();
  await start(page).fill('22:00');
  await end(page).fill('06:00');
  await expect(page.getByRole('status')).toContainText('termina no dia seguinte');
  await check(page, 't093-dia-seguinte');
  await button(page, 'Salvar').click();
  await expect(card(page, 'Plantão')).toContainText('termina no dia seguinte');
  expect(await stored(page)).toHaveLength(3);
});
