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
  await expect(button(page, 'Subir Falar com a equipe')).toHaveCount(0);
  await tap(button(page, 'Mover <i>Separar material</i>'));
  await expect(button(page, 'Subir <i>Separar material</i>')).toBeDisabled();
  await tap(button(page, 'Mover Falar com a equipe'));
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

// T-103: ordem pela alça. Lista de `count` itens aberta em modo "Editar".
const sortable = async (page: Page, count: number) => {
  await tap(row(page, 'Trabalho'));
  for (let i = 1; i <= count; i++) await add(page, `Item ${i}`);
  await tap(button(page, 'Editar'));
};

const order = async (page: Page) => (await stored(page)).map((s) => s.replace('1:', ''));
const handle = (page: Page, name: string) => button(page, `Mover ${name}`);

const middle = async (target: Locator) => {
  const bounds = (await target.boundingBox())!;
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
};

test('T-103: a alça abre "Subir" e "Descer", o teclado reordena com anúncio, "Desfazer" continua e a ordem persiste, a 320 px', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await sortable(page, 3);
  const announced = page.getByRole('status').filter({ hasText: 'posição' });

  await tap(handle(page, 'Item 3'));
  await expect(handle(page, 'Item 3')).toHaveAttribute('aria-expanded', 'true');
  await expect(button(page, 'Descer Item 3')).toBeDisabled();
  await check(page, 't103-menu');
  await tap(button(page, 'Subir Item 3'));
  await expect(announced).toHaveText('Item 3: posição 2 de 3.');
  await expect(handle(page, 'Item 3')).toBeFocused();
  await expect(button(page, 'Subir Item 3')).toHaveCount(0);
  expect(await order(page)).toEqual(['Item 1', 'Item 3', 'Item 2']);

  // setas na alça: o foco acompanha o item, sem passar pelo "Desfazer"
  await page.keyboard.press('ArrowUp');
  await expect(announced).toHaveText('Item 3: posição 1 de 3.');
  await expect(handle(page, 'Item 3')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  const atTop = page.getByRole('status').filter({ hasText: 'já é o primeiro' });
  await expect(atTop).toHaveText('Item 3 já é o primeiro.');
  // o mesmo aviso de novo muda o texto da região, para o leitor de tela repetir
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => atTop.textContent()).toBe('Item 3 já é o primeiro.\u00a0');
  await page.keyboard.press('ArrowDown');
  await expect(announced).toHaveText('Item 3: posição 2 de 3.');
  await expect(handle(page, 'Item 3')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Subir Item 3')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Subir Item 3')).toHaveCount(0);
  // Esc também com o foco dentro do menu: fecha e volta à alça
  await page.keyboard.press('Enter');
  await button(page, 'Subir Item 3').focus();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Subir Item 3')).toHaveCount(0);
  await expect(handle(page, 'Item 3')).toBeFocused();

  await tap(button(page, 'Desfazer'));
  await expect(page.getByRole('listitem').first()).toContainText('Item 3');
  expect(await order(page)).toEqual(['Item 3', 'Item 1', 'Item 2']);

  await context.setOffline(false);
  await page.reload();
  await page.waitForLoadState('networkidle');
  requests = [];
  expect(await order(page)).toEqual(['Item 3', 'Item 1', 'Item 2']);
});

// com o mouse, a partir do meio da alça; `dy` em pixels
const press = async (page: Page, name: string, dy: number) => {
  const from = await middle(handle(page, name));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y + dy, { steps: 5 });
};

test('T-103: com o mouse, toque com tremor abre o menu e "Concluir" no meio do arraste desiste', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await sortable(page, 3);
  await page.waitForTimeout(600);

  await press(page, 'Item 2', 8);
  await page.mouse.up();
  await expect(button(page, 'Subir Item 2')).toBeVisible();
  await tap(handle(page, 'Item 2'));
  await expect(button(page, 'Subir Item 2')).toHaveCount(0);

  // arraste de verdade que termina no mesmo lugar não abre o menu
  await page.waitForTimeout(600);
  await press(page, 'Item 2', 30);
  await page.mouse.up();
  await expect(page.locator('.sorting, .dragging')).toHaveCount(0);
  await expect(button(page, 'Subir Item 2')).toHaveCount(0);

  await press(page, 'Item 3', -300);
  await expect(page.locator('.dragging')).toHaveCount(1);
  await button(page, 'Concluir').focus();
  await page.keyboard.press('Enter');
  await expect(box(page, 'Item 3')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('.sorting, .dragging')).toHaveCount(0);
  expect(await order(page)).toEqual(['Item 1', 'Item 2', 'Item 3']);
});

test('T-103: o cartão em "Editar texto" acompanha o arraste dos outros itens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await sortable(page, 3);
  await tap(button(page, 'Editar Item 2'));
  await page.getByRole('textbox', { name: 'Texto do item' }).fill('Item 2 alterado');
  await page.waitForTimeout(600);

  await press(page, 'Item 3', -600);
  const card = page.locator('li.card.sortable');
  await expect.poll(() => card.evaluate((el: HTMLElement) => parseFloat(el.style.getPropertyValue('--drag-y')))).toBeGreaterThan(0);
  await page.mouse.up();
  await expect(page.getByRole('listitem').first()).toContainText('Item 3');
  expect(await order(page)).toEqual(['Item 3', 'Item 1', 'Item 2']);
  // o texto ainda não salvo continua no formulário
  await expect(page.getByRole('textbox', { name: 'Texto do item' })).toHaveValue('Item 2 alterado');
});

test.describe('T-103: arraste por toque', () => {
  test.use({ hasTouch: true });
  // toques de verdade (com `touch-action` e `pointercancel`) só pelo protocolo do Chromium
  test.skip(({ browserName }) => browserName !== 'chromium', 'toque sintetizado pelo protocolo do Chromium');

  const touch = async (page: Page) => {
    const session = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', point?: { x: number; y: number }) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
    return {
      send,
      async drag(from: { x: number; y: number }, to: { x: number; y: number }) {
        await send('touchStart', from);
        for (let i = 1; i <= 10; i++) await send('touchMove', { x: from.x + ((to.x - from.x) * i) / 10, y: from.y + ((to.y - from.y) * i) / 10 });
      },
    };
  };

  test('arrasta pela alça, desiste com Esc e com toque cancelado, e "Desfazer" volta', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await sortable(page, 3);
    const finger = await touch(page);
    const rows = page.getByRole('listitem');
    await page.waitForTimeout(600);

    for (const giveUp of ['Esc', 'cancel']) {
      await finger.drag(await middle(handle(page, 'Item 3')), await middle(handle(page, 'Item 1')));
      await expect(rows.nth(2)).toHaveClass(/dragging/);
      if (giveUp === 'Esc') {
        await page.keyboard.press('Escape');
        await finger.send('touchEnd');
      } else await finger.send('touchCancel');
      await expect(page.locator('.sorting, .dragging')).toHaveCount(0);
      expect(await order(page)).toEqual(['Item 1', 'Item 2', 'Item 3']);
    }

    const target = await middle(handle(page, 'Item 1'));
    await finger.drag(await middle(handle(page, 'Item 3')), { x: target.x, y: target.y - 20 });
    await check(page, 't103-arrastando');
    await finger.send('touchEnd');
    await expect(rows.first()).toContainText('Item 3');
    await expect(page.locator('.sorting, .dragging')).toHaveCount(0);
    await expect(page.getByText('Ordem alterada.')).toBeVisible();
    // soltar o arraste não abre o menu
    await expect(button(page, 'Subir Item 3')).toHaveCount(0);
    expect(await order(page)).toEqual(['Item 3', 'Item 1', 'Item 2']);

    await tap(button(page, 'Desfazer'));
    await expect(rows.first()).toContainText('Item 1');
    expect(await order(page)).toEqual(['Item 1', 'Item 2', 'Item 3']);
  });

  test('perto da borda a página rola sozinha; fora da alça o dedo rola a página sem reordenar', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await sortable(page, 8);
    await page.evaluate(() => window.scrollTo(0, 0));
    const finger = await touch(page);
    const scrolled = () => page.evaluate(() => window.scrollY);
    await page.waitForTimeout(600);

    const name = await middle(page.getByText('Item 2', { exact: true }));
    await finger.drag(name, { x: name.x, y: name.y - 150 });
    await finger.send('touchEnd');
    await expect.poll(scrolled).toBeGreaterThan(0);
    expect((await order(page))[0]).toBe('Item 1');

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(600);
    const nav = (await page.getByRole('navigation').boundingBox())!;
    const start = await middle(handle(page, 'Item 1'));
    await finger.drag(start, { x: start.x, y: nav.y - 10 });
    const end = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    await expect.poll(scrolled).toBeGreaterThanOrEqual(end - 1);
    await finger.send('touchEnd');
    await expect(page.getByRole('listitem').last()).toContainText('Item 1');
    expect((await order(page)).at(-1)).toBe('Item 1');
  });
});
