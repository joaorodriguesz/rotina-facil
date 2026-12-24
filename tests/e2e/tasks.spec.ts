// T-046, E-05: tarefas do dia a 360 px, com a rede cortada. Relógio simulado; hoje é terça, 22/12/2026. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';
import { markSeen } from './seen';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const main = (page: Page) => page.getByRole('main');
const names = (page: Page) => main(page).locator('.task-list').first().locator('.task-name');
const newName = (page: Page) => page.getByRole('textbox', { name: 'Nova tarefa' });
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name, exact: true });
/** Passa a guarda de toque duplo (tap-guard.ts). */
const settle = (page: Page) => page.waitForTimeout(600);

async function add(page: Page, title: string) {
  await newName(page).fill(title);
  await newName(page).press('Enter');
  await expect(main(page).locator('.task-name', { hasText: title })).toBeVisible();
}

async function check(page: Page, file: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  for (const target of await page.locator('main a, main button, main .task-check, nav a').all()) {
    const box = (await target.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png`, fullPage: true });
}

let requests: string[];
let problems: string[];

async function open(page: Page) {
  await page.context().setOffline(false);
  await page.goto('/#/tarefas');
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.context().setOffline(true);
}

test.beforeEach(async ({ page }) => {
  requests = [];
  problems = [];
  await page.clock.setFixedTime('2026-12-22T14:20:00');
  await markSeen(page);
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective}`));
  });
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await open(page);
  page.on('request', (r) => requests.push(r.url()));
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

test('E-05: criar, reordenar, concluir, editar, remover com desfazer e ver em Início, sem rede', async ({ page }) => {
  await expect(main(page)).toContainText('Hoje, 22 dezembro');
  await expect(main(page)).toContainText('Nenhuma tarefa para hoje.');
  await button(page, 'Adicionar tarefa').click();
  await expect(page.getByRole('alert')).toContainText('Dê um nome à tarefa.');
  await add(page, 'Pagar boleto');
  await add(page, '<b>Comprar caderno</b>');
  await expect(names(page)).toHaveText(['Pagar boleto', '<b>Comprar caderno</b>']);

  await settle(page);
  await button(page, 'Subir <b>Comprar caderno</b>').click();
  await expect(names(page)).toHaveText(['<b>Comprar caderno</b>', 'Pagar boleto']);
  await settle(page);
  await button(page, 'Descer <b>Comprar caderno</b>').click();
  await expect(names(page)).toHaveText(['Pagar boleto', '<b>Comprar caderno</b>']);

  await page.getByRole('checkbox', { name: 'Pagar boleto' }).click();
  await expect(main(page).locator('.task.done')).toHaveCount(1);

  await settle(page);
  await button(page, 'Editar <b>Comprar caderno</b>').click();
  const form = page.getByRole('form', { name: 'Editar tarefa' });
  await form.getByRole('textbox', { name: 'Nome da tarefa' }).fill('Comprar caneta');
  await form.getByLabel('Horário (opcional)').fill('12:00');
  await settle(page);
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(main(page)).toContainText('12:00 a 12:30');

  await settle(page);
  await button(page, 'Remover Comprar caneta').click();
  await expect(names(page)).toHaveText(['Pagar boleto']);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await check(page, 't046-13-removida');
  await button(page, 'Desfazer').click();
  await expect(names(page)).toHaveText(['Pagar boleto', 'Comprar caneta']);

  await nav(page, 'Início').click();
  await expect(main(page).getByRole('heading', { name: 'Tarefas de hoje' })).toBeVisible();
  await expect(main(page).locator('.home-task')).toHaveText([/Pagar boleto.*concluída/, /Comprar caneta.*12:00 a 12:30/]);
  await check(page, 't046-inicio');
  expect(requests.filter((u) => !u.startsWith('http://127.0.0.1') && !u.startsWith('http://localhost'))).toEqual([]);
});

test('E-05: horário sobre fixo mostra os livres; pendentes vão para hoje ou são descartadas', async ({ page }) => {
  await page.evaluate(() => void (location.hash = '#/novo'));
  await page.getByRole('textbox', { name: 'Nome' }).fill('Trabalho');
  await page.getByRole('group', { name: 'Dias' }).getByText('Ter', { exact: true }).click();
  await page.getByLabel('Início').fill('09:00');
  await page.getByLabel('Fim').fill('18:00');
  await settle(page);
  await button(page, 'Salvar').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meus itens');
  await page.evaluate(() => void (location.hash = '#/tarefas'));

  await newName(page).fill('Ligar ao banco');
  await page.getByLabel('Horário (opcional)').fill('10:00');
  await settle(page);
  await button(page, 'Adicionar tarefa').click();
  await expect(page.getByRole('alert')).toContainText('Horários livres no dia: 00:00 a 09:00, 18:00 a 24:00');
  await check(page, 't046-13-conflito');
  await page.getByLabel('Horário (opcional)').fill('18:00');
  await button(page, 'Adicionar tarefa').click();
  await expect(main(page)).toContainText('18:00 a 18:30');
  await add(page, 'Enviar documento');

  // vira o dia: as duas abertas ficam em Pendentes
  await page.clock.setFixedTime('2026-12-23T08:00:00');
  await open(page);
  await expect(main(page).getByRole('heading', { name: 'Pendentes (2)' })).toBeVisible();
  await expect(main(page)).toContainText('Nenhuma tarefa para hoje.');
  await check(page, 't046-13-pendentes');
  await button(page, 'Mover para hoje: Ligar ao banco').click();
  await expect(names(page)).toHaveText(['Ligar ao banco']);
  await settle(page);
  await button(page, 'Descartar Enviar documento').click();
  await expect(main(page).getByRole('heading', { name: /Pendentes/ })).toHaveCount(0);
});

test('concluídas com 90 dias: aviso em Início 7 dias antes e apagadas só depois', async ({ page }) => {
  await add(page, 'Antiga');
  await page.getByRole('checkbox', { name: 'Antiga' }).click();
  await expect(main(page).locator('.task.done')).toHaveCount(1);

  await page.clock.setFixedTime('2027-04-01T10:00:00');
  await open(page);
  await nav(page, 'Início').click();
  await expect(main(page)).toContainText('1 tarefa concluída será apagada em 7 dia(s).');
  await check(page, 't046-aviso');

  await page.clock.setFixedTime('2027-04-08T10:00:00');
  await open(page);
  await nav(page, 'Início').click();
  await expect(main(page).getByRole('heading', { level: 2, name: 'Tarefas de hoje' })).toHaveCount(0);
  const left = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const db = indexedDB.open('rf-rotinafacil');
        db.onsuccess = () => {
          const count = db.result.transaction('tasks').objectStore('tasks').count();
          count.onsuccess = () => {
            db.result.close();
            resolve(count.result);
          };
        };
      }),
  );
  expect(left).toBe(0);
});

test('virada do dia com a tela aberta: o texto digitado fica e a tarefa nasce no dia novo', async ({ page }) => {
  await newName(page).fill('Depois da meia-noite');
  // o relógio vira, mas a tela só percebe no próximo tique
  await page.clock.setFixedTime('2026-12-23T00:00:10');
  await newName(page).press('Enter');
  await expect(newName(page)).toHaveValue('');
  await newName(page).fill('Ainda digitando');
  await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
  await expect(main(page)).toContainText('Hoje, 23 dezembro');
  await expect(names(page)).toHaveText(['Depois da meia-noite']);
  await expect(newName(page)).toHaveValue('Ainda digitando');
  await expect(main(page).getByRole('heading', { name: /Pendentes/ })).toHaveCount(0);
});
