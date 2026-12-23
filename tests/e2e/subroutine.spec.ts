// T-051 (parte de E-09): tela 21, subrotina, a 360 px e a 320 px, com a rede cortada depois de carregar (RF-25, RN-77, RN-78,
// D-39, D-49). Confere o IndexedDB. Dados fictícios.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const row = (page: Page, name: string) => page.getByRole('link').filter({ has: page.getByText(name, { exact: true }) });
const field = (page: Page) => page.getByRole('textbox', { name: 'Novo item' });
const box = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true });

// o toque anterior pode ter sido no mesmo ponto de outra tela: espera a guarda de toque duplo (500 ms), como uma pessoa
const tap = async (target: Locator) => {
  await target.page().waitForTimeout(600);
  await target.click();
};

const check = async (page: Page, file: string) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  for (const target of await page.locator('a.btn, a.row, button, label.task-check, input[type="text"]').all()) {
    const size = await target.boundingBox();
    if (size) expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
  }
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png`, fullPage: true });
};

const stored = async (page: Page) =>
  (
    await page.evaluate(
      () =>
        new Promise<{ typeId: number; text: string; position: number; done: boolean }[]>((resolve, reject) => {
          const open = indexedDB.open('rf-rotinafacil');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const get = open.result.transaction('subroutine_items').objectStore('subroutine_items').getAll();
            get.onsuccess = () => {
              open.result.close();
              resolve(get.result);
            };
          };
        }),
    )
  )
    .sort((a, b) => a.typeId - b.typeId || a.position - b.position)
    .map((i) => `${i.typeId}:${i.text}${i.done ? ':feito' : ''}`);

const add = async (page: Page, text: string) => {
  await field(page).fill(text);
  await field(page).press('Enter');
  await expect(box(page, text)).toBeVisible();
  await expect(field(page)).toHaveValue('');
};

let requests: string[];
let problems: string[];

test.beforeEach(async ({ page, context }) => {
  requests = [];
  problems = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective}`));
  });
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/#/mais');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  page.on('request', (r) => requests.push(r.url()));
  await link(page, 'Tipos de rotina').click();
  await expect(heading(page)).toHaveText('Tipos');
});

test.afterEach(() => {
  expect(requests, 'nenhuma requisição depois de carregar').toEqual([]);
  expect(problems).toEqual([]);
});

test('RF-25: criar, marcar, desmarcar, reordenar, apagar e "Desmarcar todos", a 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(row(page, 'Trabalho')).toContainText('Subrotina: vazia');
  await tap(row(page, 'Trabalho'));
  await expect(heading(page)).toHaveText('Trabalho');
  await expect(page.getByText('Nada na lista.')).toBeVisible();
  await check(page, 't051-21-vazia');

  await tap(button(page, 'Adicionar item'));
  await expect(field(page)).toHaveAccessibleDescription('Escreva o item.');
  await field(page).fill('a'.repeat(81));
  await field(page).press('Enter');
  await expect(field(page)).toHaveAccessibleDescription('O item pode ter até 80 caracteres.');

  await add(page, '<i>Separar material</i>');
  await add(page, 'Falar com a equipe');
  await add(page, 'Enviarorelatóriosemanalsemespaçoalgumparaoendereçocombinado');
  await expect(page.locator('#app i')).toHaveCount(0);

  await tap(box(page, 'Falar com a equipe'));
  await expect(box(page, 'Falar com a equipe')).toBeChecked();
  await expect(page.getByText('2 pendentes de 3')).toBeVisible();
  await tap(button(page, 'Desfazer'));
  await expect(box(page, 'Falar com a equipe')).not.toBeChecked();
  await tap(box(page, 'Falar com a equipe'));
  await expect(page.getByText('2 pendentes de 3')).toBeVisible();
  await tap(box(page, 'Falar com a equipe'));
  await expect(page.getByText('3 pendentes de 3')).toBeVisible();
  await tap(box(page, 'Falar com a equipe'));
  await expect(page.getByText('2 pendentes de 3')).toBeVisible();
  await check(page, 't051-21-lista');

  await tap(button(page, 'Editar'));
  await expect(button(page, 'Subir <i>Separar material</i>')).toBeDisabled();
  await tap(button(page, 'Subir Falar com a equipe'));
  await expect(page.getByRole('listitem').first()).toContainText('Falar com a equipe');
  await tap(button(page, 'Editar Falar com a equipe'));
  await page.getByRole('textbox', { name: 'Texto do item' }).fill('Falar com a Ana');
  await tap(button(page, 'Salvar'));
  await expect(button(page, 'Apagar Falar com a Ana')).toBeVisible();
  await tap(button(page, 'Apagar <i>Separar material</i>'));
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await tap(button(page, 'Desfazer'));
  await expect(page.getByRole('listitem')).toHaveCount(3);
  await check(page, 't051-21-editar');

  await tap(button(page, 'Desmarcar todos'));
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await check(page, 't051-21-desmarcar');
  await page.keyboard.press('Escape');
  await expect(button(page, 'Desmarcar todos')).toBeFocused();
  await tap(button(page, 'Desmarcar todos'));
  await tap(dialog.getByRole('button', { name: 'Sim, desmarcar' }));
  await expect(button(page, 'Desmarcar todos')).toBeDisabled();
  expect((await stored(page))[0]).toBe('1:Falar com a Ana');
  await tap(button(page, 'Desfazer'));
  await expect(button(page, 'Desmarcar todos')).toBeEnabled();
  expect((await stored(page)).slice(0, 2)).toEqual(['1:Falar com a Ana:feito', '1:<i>Separar material</i>']);

  await tap(button(page, 'Voltar'));
  await expect(heading(page)).toHaveText('Tipos');
  await expect(row(page, 'Trabalho')).toContainText('Subrotina: 2 pendentes de 3');
});

test('RN-77a e D-49: o 31º item é recusado e remover um tipo que estouraria o destino explica o motivo', async ({ page }) => {
  await tap(row(page, 'Estudos'));
  await add(page, 'Revisar');
  await tap(button(page, 'Voltar'));
  await tap(row(page, 'Trabalho'));
  for (let i = 1; i <= 30; i++) await add(page, `Item ${i}`);
  await field(page).fill('Item 31');
  await field(page).press('Enter');
  await expect(page.getByRole('alert')).toContainText('A lista já tem 30 itens, o máximo.');
  await expect(field(page)).toHaveValue('Item 31');
  await expect(page.getByRole('checkbox')).toHaveCount(30);

  await tap(button(page, 'Voltar'));
  await tap(row(page, 'Estudos'));
  await tap(button(page, 'Editar'));
  await tap(link(page, 'Editar tipo'));
  await tap(button(page, 'Remover tipo'));
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('na subrotina');
  await dialog.getByLabel('Mover os itens para').selectOption({ label: 'Trabalho' });
  await tap(dialog.getByRole('button', { name: 'Sim, remover' }));
  await expect(page.getByRole('alert')).toContainText('o tipo Trabalho ficaria com 31 itens, e o máximo é 30');
  await check(page, 't051-14-limite-destino');
  expect(await stored(page)).toHaveLength(31);

  // o aviso fala do destino escolhido: trocar o destino ou desistir o retira
  const warning = page.getByText('ficaria com 31 itens');
  await dialog.getByLabel('Mover os itens para').selectOption({ index: 0 });
  await expect(warning).toHaveCount(0);
  await dialog.getByLabel('Mover os itens para').selectOption({ label: 'Trabalho' });
  await tap(dialog.getByRole('button', { name: 'Sim, remover' }));
  await expect(warning).toBeVisible();
  await tap(dialog.getByRole('button', { name: 'Cancelar' }));
  await expect(warning).toHaveCount(0);
});

test('D-39: abre pelo cartão no Dia e pelo atalho em Tarefas', async ({ page }) => {
  await page.getByRole('navigation').getByRole('link', { name: 'Mais' }).click();
  await link(page, 'Meus itens').click();
  await link(page, 'Novo item').click();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Expediente');
  await page.getByLabel('Tipo').selectOption({ label: 'Trabalho' });
  // todos os dias: o teste não depende do dia da semana em que roda
  for (const day of ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']) await page.getByText(day, { exact: true }).click();
  await page.getByLabel('Início').fill('09:00');
  await page.getByLabel('Fim').fill('10:00');
  await tap(button(page, 'Salvar'));
  await expect(page.getByRole('status')).toHaveText('Salvo.');

  await tap(page.getByRole('navigation').getByRole('link', { name: 'Dia' }));
  const card = row(page, 'Trabalho · subrotina');
  await expect(card).toContainText('vazia');
  await check(page, 't051-08-cartao');
  await tap(card);
  await expect(heading(page)).toHaveText('Trabalho');
  await add(page, 'Abrir a agenda');
  await tap(button(page, 'Voltar'));
  await expect(card).toContainText('1 pendente de 1');

  await page.evaluate(() => (location.hash = '#/tarefas'));
  await tap(row(page, 'Subrotinas por tipo'));
  await expect(heading(page)).toHaveText('Tipos');
  await tap(row(page, 'Trabalho'));
  await expect(box(page, 'Abrir a agenda')).toBeVisible();
});
