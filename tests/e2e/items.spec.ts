// T-035: tela 12 (cadastro manual) e itens cadastrados a 360 px, com a rede cortada depois de carregar (RF-06, RF-16,
// RN-05, RN-10, RN-66, RN-73, SEC-01). Confere o IndexedDB. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const card = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });
const name = (page: Page) => page.getByRole('textbox', { name: 'Nome' });
const days = (page: Page) => page.getByRole('group', { name: 'Dias' });
const shot = (page: Page, file: string) => page.screenshot({ path: `test-results/shots/${file}.png`, fullPage: true });
const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const check = async (page: Page, file: string) => {
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);
  await shot(page, file);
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
  await page.goto('/#/itens');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  page.on('request', (r) => requests.push(r.url()));
});

test.afterEach(() => {
  expect(requests, 'nenhuma requisição depois de carregar').toEqual([]);
  expect(problems).toEqual([]);
});

test('criar fixo: erro por campo, fim 24:00, noturno, aviso de conflito e repetido, sem rede', async ({ page }) => {
  await link(page, 'Adicionar').click();
  await expect(heading(page)).toHaveText('Adicionar');
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(page.getByRole('alert')).toHaveCount(0);

  // salvar vazio mostra um erro em cada campo, ligado a ele
  // passa a guarda de toque duplo (tap-guard.ts): o toque cai no mesmo ponto do anterior
  await page.waitForTimeout(600);
  await button(page, 'Salvar').click();
  await expect(name(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(name(page)).toHaveAccessibleDescription('Dê um nome.');
  await expect(page.getByLabel('Início')).toHaveAccessibleDescription('Escolha o início.');
  await expect(page.getByLabel('Fim')).toHaveAccessibleDescription('Escolha o fim.');
  await expect(days(page)).toHaveAccessibleDescription('Escolha ao menos um dia.');
  await expect(button(page, 'Salvar')).toBeDisabled();
  await check(page, 't035-12-erros');

  await name(page).fill('<b>Expediente</b>');
  await days(page).getByText('Seg', { exact: true }).click();
  await page.getByLabel('Início').fill('10:00');
  await page.getByLabel('Fim').fill('10:00');
  await expect(page.getByLabel('Início')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Fim')).toHaveAccessibleDescription(/O fim precisa ser depois do início/);
  await expect(button(page, 'Salvar')).toBeDisabled();
  // passo de 15 min; 00:00 no fim é 24:00
  await expect(page.getByLabel('Fim')).toHaveAttribute('step', '900');
  await page.getByLabel('Fim').fill('00:00');
  await button(page, 'Salvar').click();

  // primeiro cadastro (T-068): leva à semana; a lista continua em "Meus itens"
  await expect(heading(page)).toHaveText('Semana');
  await page.evaluate(() => void (location.hash = '#/itens'));
  await expect(card(page, '<b>Expediente</b>')).toContainText('Seg, 10:00–24:00');
  await expect(page.locator('#app b')).toHaveCount(0);

  // noturno sobre o mesmo horário: avisa e não bloqueia
  await link(page, 'Novo item').click();
  await name(page).fill('Plantão');
  await days(page).getByText('Seg', { exact: true }).click();
  await days(page).getByText('Dom', { exact: true }).click();
  await page.getByLabel('Início').fill('22:00');
  await page.getByLabel('Fim').fill('06:00');
  await expect(page.getByText('Já existe um compromisso fixo nesse horário.')).toBeVisible();
  await check(page, 't035-12-conflito');
  await button(page, 'Salvar').click();
  await expect(page.getByRole('status').filter({ hasText: 'Salvo.' })).toBeVisible();
  await expect(card(page, 'Plantão')).toContainText('Seg, Dom, 22:00–06:00 (termina no dia seguinte: vira dois blocos)');
  await expect(card(page, 'Plantão')).toContainText('Conflito');
  await expect(page.getByRole('heading', { name: 'Compromissos fixos (3 de 60 registros)' })).toBeVisible();
  expect(await all(page, 'fixed')).toHaveLength(3);

  // repetido (mesmo tipo e horário) pede confirmação
  await link(page, 'Novo item').click();
  await name(page).fill('Outro');
  await days(page).getByText('Seg', { exact: true }).click();
  await page.getByLabel('Início').fill('10:00');
  await page.getByLabel('Fim').fill('00:00');
  await expect(button(page, 'Salvar')).toBeDisabled();
  await page.getByText('Salvar o repetido mesmo assim').click();
  await expect(button(page, 'Salvar')).toBeEnabled();
});

test('atividade: criar, editar e remover com confirmação, sem rede', async ({ page }) => {
  await page.getByRole('navigation').getByRole('link', { name: 'Mais' }).click();
  await link(page, 'Meus itens').click();
  await expect(page.getByText('Nada cadastrado ainda.')).toHaveCount(2);
  await check(page, 't035-itens-vazio');

  await link(page, 'Novo item').click();
  await page.getByText('Atividade a encaixar', { exact: true }).click();
  await button(page, 'Salvar').click();
  await expect(page.getByLabel('Duração de cada vez')).toHaveAccessibleDescription('Escolha a duração.');
  await expect(page.getByLabel('Vezes por semana')).toHaveAccessibleDescription('Escolha quantas vezes por semana.');
  const minutes = await page.getByLabel('Duração de cada vez').locator('option[value]:not([value=""])').evaluateAll((o) => o.map((x) => Number((x as HTMLOptionElement).value)));
  expect([Math.min(...minutes), Math.max(...minutes), minutes.every((v) => v % 15 === 0)]).toEqual([15, 480, true]);
  await name(page).fill('Academia');
  await page.getByLabel('Tipo').selectOption({ label: 'Treino' });
  await page.getByLabel('Duração de cada vez').selectOption('60');
  await page.getByLabel('Vezes por semana').selectOption('3');
  await page.getByLabel('Período').selectOption('noite');
  await page.getByText('Somente nesse período').click();
  await check(page, 't035-12-atividade');
  await button(page, 'Salvar').click();
  await expect(card(page, 'Academia')).toContainText('1 h, 3 x por semana, só noite, prioridade média');

  await button(page, 'Editar Academia').click();
  await expect(heading(page)).toHaveText('Editar item');
  await expect(name(page)).toHaveValue('Academia');
  await expect(page.getByRole('group', { name: 'O que é?' })).toHaveCount(0);
  await name(page).fill('Natação');
  await page.getByLabel('Vezes por semana').selectOption('2');
  await check(page, 't035-12-editar');
  await button(page, 'Salvar').click();
  await expect(card(page, 'Natação')).toContainText('2 x por semana');
  expect(await all(page, 'activities')).toMatchObject([
    { id: 1, title: 'Natação', sessions: 2, sessionMinutes: 60, window: { start: 1080, end: 1320 }, windowStrict: true },
  ]);
  await check(page, 't035-itens');

  await button(page, 'Remover Natação').click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await check(page, 't035-itens-remover');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button(page, 'Remover Natação')).toBeFocused();
  await button(page, 'Remover Natação').click();
  await button(page, 'Sim, remover').click();
  await expect(page.getByRole('status')).toHaveText('Removido.');
  expect(await all(page, 'activities')).toEqual([]);
});

test('fixo noturno: editar e remover valem para o par; limite de 40 atividades avisa sem gravar', async ({ page }) => {
  await link(page, 'Adicionar').click();
  await name(page).fill('Plantão');
  await days(page).getByText('Sex', { exact: true }).click();
  await page.getByLabel('Início').fill('22:00');
  await page.getByLabel('Fim').fill('06:00');
  await button(page, 'Salvar').click();
  // primeiro cadastro (T-068): leva à semana; a lista continua em "Meus itens"
  await expect(heading(page)).toHaveText('Semana');
  await page.evaluate(() => void (location.hash = '#/itens'));
  await button(page, 'Editar Plantão').click();
  await page.getByLabel('Início').fill('09:00');
  await page.getByLabel('Fim').fill('10:00');
  await button(page, 'Salvar').click();
  await expect(card(page, 'Plantão')).toContainText('Sex, 09:00–10:00');
  expect(await all(page, 'fixed')).toMatchObject([{ id: 1, days: [4], start: 540, end: 600, pairId: null }]);
  await button(page, 'Editar Plantão').click();
  await page.getByLabel('Início').fill('22:00');
  await page.getByLabel('Fim').fill('06:00');
  await button(page, 'Salvar').click();
  await expect(card(page, 'Plantão')).toContainText('vira dois blocos');
  await button(page, 'Remover Plantão').click();
  await button(page, 'Sim, remover').click();
  await expect(page.getByRole('status')).toHaveText('Removido.');
  expect(await all(page, 'fixed')).toEqual([]);

  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onsuccess = () => {
          const tx = open.result.transaction(['activities', 'kv'], 'readwrite');
          // o contador precisa acompanhar os ids (I-09)
          const meta = tx.objectStore('kv').get('meta');
          meta.onsuccess = () => tx.objectStore('kv').put({ counters: { ...meta.result.counters, activity: 140 } }, 'meta');
          for (let id = 101; id <= 140; id += 1) {
            tx.objectStore('activities').put({
              id, title: `Item ${id}`, typeId: 5, sessions: 1, sessionMinutes: 15, priority: 'media', window: null,
              windowStrict: false, createdAt: 1766200000, updatedAt: 1766200000,
            });
          }
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
  );
  await link(page, 'Novo item').click();
  await page.getByText('Atividade a encaixar', { exact: true }).click();
  await name(page).fill('Mais uma');
  await page.getByLabel('Duração de cada vez').selectOption('30');
  await page.getByLabel('Vezes por semana').selectOption('1');
  await button(page, 'Salvar').click();
  await expect(page.getByRole('alert')).toContainText('Limite de 40 atividades atingido.');
  await check(page, 't035-12-limite');
  expect(await all(page, 'activities')).toHaveLength(40);

  // voltar do navegador não perde a lista; recarregar o formulário de edição volta à lista
  await page.goBack();
  await expect(heading(page)).toHaveText('Meus itens');
});
