// T-036 (E-07): tela 14, Tipos de rotina, a 360 px, com a rede cortada depois de carregar (RF-12, RN-40..43, D-34, D-49).
// Confere o IndexedDB. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const row = (page: Page, name: string) => page.getByRole('link').filter({ has: page.getByText(name, { exact: true }) });
const name = (page: Page) => page.getByRole('textbox', { name: 'Nome' });
const radio = (page: Page, group: string, label: string) => page.getByRole('group', { name: group }).getByText(label, { exact: true });

// a linha abre a subrotina (21); editar o tipo fica no modo "Editar" dela (T-051)
const editType = async (page: Page, type: string) => {
  await row(page, type).click();
  await page.waitForTimeout(600);
  await button(page, 'Editar').click();
  await page.waitForTimeout(600);
  await link(page, 'Editar tipo').click();
};

const check = async (page: Page, file: string) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  for (const target of await page.locator('a.btn, a.row, button, label.chip, select, input[type="text"]').all()) {
    const box = await target.boundingBox();
    if (box) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png`, fullPage: true });
};

const all = (page: Page, store: string) =>
  page.evaluate(
    (s) =>
      new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction(s).objectStore(s).getAll();
          get.onsuccess = () => {
            open.result.close();
            resolve(get.result);
          };
        };
      }),
    store,
  );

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

test('listar, criar com erros por campo, renomear, cor, ícone e janelas, até 10', async ({ page }) => {
  await expect(page.getByRole('listitem')).toHaveCount(5);
  await expect(row(page, 'Outros')).toContainText('não removível');
  await expect(row(page, 'Trabalho')).toContainText('Subrotina: vazia');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Mais' })).toHaveAttribute('aria-current', 'page');
  await check(page, 't036-14-lista');

  // "Novo tipo" fica no ponto onde estava "Tipos de rotina" em "Mais" (D-84): esperar a guarda de toque duplo
  await page.waitForTimeout(600);
  await link(page, 'Novo tipo').click();
  await button(page, 'Salvar').click();
  await expect(name(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(name(page)).toHaveAccessibleDescription('Dê um nome visível.');
  await name(page).fill('\u200B\u3164');
  await expect(name(page)).toHaveAccessibleDescription('Dê um nome visível.');
  await name(page).fill('a'.repeat(31));
  await expect(name(page)).toHaveAccessibleDescription('O nome passa de 30 caracteres.');
  await name(page).fill('treino');
  await expect(name(page)).toHaveAccessibleDescription('Já existe um tipo com esse nome.');
  await expect(button(page, 'Salvar')).toBeDisabled();

  await button(page, 'Adicionar janela').click();
  await page.getByLabel('Início da janela 1').selectOption('600');
  await page.getByLabel('Fim da janela 1').selectOption('540');
  await expect(page.getByLabel('Fim da janela 1')).toHaveAccessibleDescription('O fim precisa ser depois do início.');
  await check(page, 't036-14-erros');
  await page.getByLabel('Fim da janela 1').selectOption('720');
  await button(page, 'Adicionar janela').click();
  await page.getByLabel('Início da janela 2').selectOption('660');
  await page.getByLabel('Fim da janela 2').selectOption('780');
  await expect(page.getByLabel('Início da janela 2')).toHaveAccessibleDescription('Esta janela se sobrepõe a outra.');
  await button(page, 'Remover janela 2').click();
  await expect(button(page, 'Adicionar janela')).toBeFocused();

  await name(page).fill('<i>Idiomas</i>');
  await radio(page, 'Cor', 'Verde').click();
  await radio(page, 'Ícone', 'Livro').click();
  await check(page, 't036-14-novo');
  await button(page, 'Salvar').click();
  await expect(page.getByRole('status')).toHaveText('Tipo salvo.');
  await expect(row(page, '<i>Idiomas</i>')).toContainText('Subrotina: vazia');
  await expect(page.locator('#app i')).toHaveCount(0);

  // mesmo ponto do toque anterior: esperar a guarda de toque duplo, como uma pessoa esperaria
  await page.waitForTimeout(600);
  await editType(page, '<i>Idiomas</i>');
  await expect(heading(page)).toHaveText('Editar tipo');
  await name(page).fill('Línguas');
  await radio(page, 'Cor', 'Roxo').click();
  await radio(page, 'Ícone', 'Pessoa').click();
  // "Salvar" fica no ponto da linha tocada há pouco
  await page.waitForTimeout(600);
  await button(page, 'Salvar').click();
  await expect(row(page, 'Línguas')).toBeVisible();
  expect((await all(page, 'types'))[5]).toMatchObject({ name: 'Línguas', colorId: 'purple', iconId: 'user', windows: [{ start: 600, end: 720 }] });

  // "Outros" pode ser editado, mas não removido
  await page.waitForTimeout(600); // mesmo ponto do "Salvar"
  await editType(page, 'Outros');
  await expect(page.getByText('O tipo “Outros” não pode ser removido.')).toBeVisible();
  await expect(button(page, 'Remover tipo')).toHaveCount(0);
  await link(page, 'Tipos').click();

  for (const extra of ['A', 'B', 'C', 'D']) {
    await link(page, 'Novo tipo').click();
    await name(page).fill(extra);
    await button(page, 'Salvar').click();
    await expect(page.getByRole('status')).toHaveText('Tipo salvo.');
  }
  await expect(page.getByRole('listitem')).toHaveCount(10);
  await expect(button(page, 'Novo tipo')).toBeDisabled();
  await expect(button(page, 'Novo tipo')).toHaveAccessibleDescription(/Limite de 10 tipos/);
  await check(page, 't036-14-limite');
});

test('remover em uso exige destino e reatribui; sem uso só confirma', async ({ page }) => {
  await link(page, 'Mais').first().click();
  await link(page, 'Meus itens').click();
  await link(page, 'Novo item').click();
  await page.getByText('Atividade a encaixar', { exact: true }).click();
  await name(page).fill('Academia');
  await page.getByLabel('Tipo').selectOption({ label: 'Treino' });
  await page.getByLabel('Duração de cada vez').selectOption('60');
  await page.getByLabel('Vezes por semana').selectOption('3');
  await button(page, 'Salvar').click();
  await expect(page.getByRole('status')).toHaveText('Salvo.');

  await page.getByRole('navigation').getByRole('link', { name: 'Mais' }).click();
  await link(page, 'Tipos de rotina').click();
  await editType(page, 'Treino');
  await button(page, 'Remover tipo').click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Sim, remover' }).click();
  await expect(dialog.getByLabel('Mover os itens para')).toHaveAccessibleDescription('Escolha para onde vão os itens.');
  await check(page, 't036-14-remover');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button(page, 'Remover tipo')).toBeFocused();
  await button(page, 'Remover tipo').click();
  await dialog.getByLabel('Mover os itens para').selectOption({ label: 'Pessoal' });
  await dialog.getByRole('button', { name: 'Sim, remover' }).click();
  await expect(page.getByRole('status')).toHaveText('Tipo removido.');
  await expect(page.getByRole('listitem')).toHaveCount(4);
  expect(await all(page, 'activities')).toMatchObject([{ title: 'Academia', typeId: 4 }]);

  await page.waitForTimeout(600);
  await editType(page, 'Estudos');
  await button(page, 'Remover tipo').click();
  await expect(dialog.getByLabel('Mover os itens para')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Sim, remover' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(3);
  expect((await all(page, 'types')).map((t) => t.name)).toEqual(['Trabalho', 'Pessoal', 'Outros']);
});

test('teclado: criar um tipo sem mouse', async ({ page }) => {
  await link(page, 'Novo tipo').focus();
  await page.keyboard.press('Enter');
  await name(page).focus();
  await page.keyboard.type('Leitura');
  await page.keyboard.press('Tab'); // grupo Cor: o marcado é o Cinza
  await expect(page.getByRole('radio', { name: 'Cinza' })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: 'Laranja' })).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: 'Pessoa' })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Adicionar janela')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Salvar')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Tipo salvo.');
  await expect(page.getByRole('status')).toBeFocused();
  expect((await all(page, 'types'))[5]).toMatchObject({ name: 'Leitura', colorId: 'orange', iconId: 'user' });
});
