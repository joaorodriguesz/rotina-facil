// T-078 (parte de E-09): faixa dos lembretes da subrotina (tela 23) a 320 px, com a rede cortada. Relógio simulado; hoje é
// terça, 22/12/2026. Dados fictícios. RF-27, RN-80, NFR-19, D-83.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name, exact: true });
const banner = (page: Page) => page.getByRole('region', { name: 'Lembrete da subrotina' });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });

// o toque anterior pode ter sido no mesmo ponto de outra tela: espera a guarda de toque duplo (500 ms), como uma pessoa
const tap = async (target: Locator) => {
  await target.page().waitForTimeout(600);
  await target.click();
};

/** `true` quando as marcas gravadas em `kv/reminders` já dizem "fechada": a faixa some antes de a gravação terminar. */
const dismissSaved = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<boolean>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction('kv').objectStore('kv').get('reminders');
          get.onerror = () => reject(get.error);
          get.onsuccess = () => {
            open.result.close();
            const marks = (get.result ?? []) as { dismissed?: boolean }[];
            resolve(marks.length > 0 && marks.every((m) => m.dismissed === true));
          };
        };
      }),
  );

async function at(page: Page, time: string) {
  await page.clock.setFixedTime(time);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

test.use({ viewport: { width: 320, height: 640 } });

let problems: string[];

test.beforeEach(async ({ page, context }) => {
  problems = [];
  await page.clock.setFixedTime('2026-12-22T08:00:00');
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/#/texto');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill('trabalho de segunda a sexta, 9h às 18h');
  await tap(button(page, 'Entender'));
  await tap(button(page, 'Confirmar 1 item'));
  await expect(page.getByRole('status').filter({ hasText: /salvo/ })).toBeVisible();
  await page.evaluate(() => void (location.hash = '#/tipos'));
  await tap(page.getByRole('link').filter({ has: page.getByText('Trabalho', { exact: true }) }));
  for (const text of ['Falar com fulano', 'Enviar o relatório']) {
    const field = page.getByRole('textbox', { name: 'Novo item' });
    await field.fill(text);
    await field.press('Enter');
    await expect(page.getByRole('checkbox', { name: text })).toBeVisible();
  }
});

test.afterEach(() => expect(problems).toEqual([]));

test('E-09: avisa na entrada do bloco e a cada 30 min, fecha, aparece no Início e para ao marcar tudo', async ({ page }) => {
  await tap(nav(page, 'Início'));
  await expect(heading(page)).toHaveText('Início');
  await expect(banner(page)).toHaveCount(0);

  await at(page, '2026-12-22T09:00:00');
  await expect(banner(page)).toContainText('Trabalho: 2 itens por fazer');
  await expect(banner(page)).toContainText('Falar com fulano');
  await expect(page.getByRole('main').getByRole('link', { name: /Trabalho: 2 itens por fazer/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  for (const target of await banner(page).locator('a, button').all()) {
    expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await expectAccessible(page);
  await page.screenshot({ path: 'test-results/shots/t078-faixa.png', fullPage: true });

  await tap(banner(page).getByRole('button', { name: 'Fechar' }));
  await expect(banner(page)).toHaveCount(0);
  // fechada a faixa, o lembrete continua no Início
  await expect(page.getByRole('main').getByRole('link', { name: /Trabalho: 2 itens por fazer/ })).toBeVisible();
  // recarregar no mesmo intervalo não traz a faixa de volta
  await expect.poll(() => dismissSaved(page)).toBe(true);
  await at(page, '2026-12-22T09:29:00');
  await page.context().setOffline(false);
  await page.reload();
  await expect(page.getByRole('main').getByRole('link', { name: /Trabalho: 2 itens por fazer/ })).toBeVisible();
  await expect(banner(page)).toHaveCount(0);

  for (const time of ['09:30', '10:00']) {
    await at(page, `2026-12-22T${time}:00`);
    await expect(banner(page)).toBeVisible();
    await tap(banner(page).getByRole('button', { name: 'Fechar' }));
    await expect(banner(page)).toHaveCount(0);
  }

  await at(page, '2026-12-22T10:30:00');
  await tap(banner(page).getByRole('link', { name: 'Abrir lista de Trabalho' }));
  await expect(heading(page)).toHaveText('Trabalho');
  await expect(banner(page)).toHaveCount(0);
  await tap(page.getByRole('checkbox', { name: 'Falar com fulano' }));
  await expect(page.getByRole('checkbox', { name: 'Falar com fulano' })).toBeChecked();
  await tap(nav(page, 'Dia'));
  await expect(banner(page)).toContainText('Trabalho: 1 item por fazer');
  await page.evaluate(() => void (location.hash = '#/tipos'));
  await tap(page.getByRole('link').filter({ has: page.getByText('Trabalho', { exact: true }) }));
  await tap(page.getByRole('checkbox', { name: 'Enviar o relatório' }));
  await expect(page.getByRole('checkbox', { name: 'Enviar o relatório' })).toBeChecked();
  await tap(nav(page, 'Início'));
  await expect(page.getByRole('main')).toContainText('Terça, 22 dezembro');
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('link', { name: /por fazer/ })).toHaveCount(0);
});

test('NFR-19: com formulário em edição a faixa não aparece; aparece quando a edição acaba', async ({ page }) => {
  await tap(nav(page, 'Mais'));
  await tap(page.getByRole('link', { name: 'Tarefas', exact: true }));
  await expect(heading(page)).toHaveText('Tarefas');
  const field = page.getByRole('textbox').first();
  await field.fill('Comprar pão');

  await at(page, '2026-12-22T09:00:00');
  await page.waitForTimeout(600);
  await expect(banner(page)).toHaveCount(0);
  await expect(field).toBeFocused();

  // o formulário de tarefa nova fica sempre na tela: a edição acaba ao apagar o texto e sair do campo
  await field.fill('');
  await field.blur();
  await at(page, '2026-12-22T09:01:00');
  await expect(banner(page)).toBeVisible();
});

test('NFR-19: com a faixa já visível, "Fechar" vale mesmo com o formulário em edição', async ({ page }) => {
  await tap(nav(page, 'Mais'));
  await tap(page.getByRole('link', { name: 'Tarefas', exact: true }));
  await at(page, '2026-12-22T09:00:00');
  await expect(banner(page)).toBeVisible();
  const field = page.getByRole('textbox').first();
  await field.fill('Comprar pão');
  await at(page, '2026-12-22T09:01:00');
  await tap(banner(page).getByRole('button', { name: 'Fechar' }));
  await expect(banner(page)).toHaveCount(0);
  await expect(field).toHaveValue('Comprar pão');
});

// T-079 (RF-29, RN-82, SEC-32): permissão negada, API do ícone ausente e iPhone sem instalar.
type Spy = { asked: number; badges: number[] };
const spy = (page: Page) => page.evaluate(() => (window as unknown as { __rf: Spy }).__rf);

async function platform(page: Page, { badge, ios = false }: { badge: boolean; ios?: boolean }) {
  await page.addInitScript(
    ({ badge, ios }) => {
      const state: Spy = { asked: 0, badges: [] };
      (window as unknown as { __rf: Spy }).__rf = state;
      const set = (target: object, name: string, value: unknown) => Object.defineProperty(target, name, { value, configurable: true });
      set(window, 'Notification', {
        permission: 'denied',
        requestPermission: () => Promise.resolve(((state.asked += 1), 'denied')),
      });
      set(navigator, 'setAppBadge', badge ? (n: number) => Promise.resolve(void state.badges.push(n)) : undefined);
      set(navigator, 'clearAppBadge', badge ? () => Promise.resolve(void state.badges.push(0)) : undefined);
      if (ios) set(navigator, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
    },
    { badge, ios },
  );
  await page.context().setOffline(false);
  await page.reload();
  await page.waitForLoadState('networkidle');
}

test('RF-29: permissão negada e sem número no ícone do app, a contagem fica no ícone do tipo e nada é pedido', async ({ page }) => {
  await at(page, '2026-12-22T09:10:00');
  await platform(page, { badge: false });
  await page.evaluate(() => void (location.hash = '#/inicio'));
  // abrir o app no meio do intervalo já mostra o lembrete
  await expect(banner(page)).toContainText('Trabalho: 2 itens por fazer');
  await expect(banner(page)).not.toContainText('iPhone');
  const count = page.getByRole('main').locator('.type-count');
  await expect(count).toHaveText('2');
  await tap(nav(page, 'Dia'));
  await expect(count).toHaveText('2');
  await page.evaluate(() => void (location.hash = '#/tipos'));
  await expect(count).toHaveText('2');
  await expectAccessible(page);
  await page.screenshot({ path: 'test-results/shots/t079-tipos.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect((await spy(page)).asked).toBe(0);
});

test('RF-29: com a API do ícone, o número acompanha os pendentes; no iPhone sem instalar, explica', async ({ page }) => {
  await at(page, '2026-12-22T09:00:00');
  await platform(page, { badge: true, ios: true });
  await page.evaluate(() => void (location.hash = '#/inicio'));
  await expect(banner(page)).toContainText('o número no ícone do app pode não aparecer');
  await expect(banner(page)).toContainText('A contagem fica dentro do app');
  await expect(banner(page).getByRole('link', { name: 'Como instalar' })).toBeVisible();
  await expect.poll(async () => (await spy(page)).badges.at(-1)).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: 'test-results/shots/t079-iphone.png', fullPage: true });

  await tap(banner(page).getByRole('link', { name: 'Abrir lista de Trabalho' }));
  await tap(page.getByRole('checkbox', { name: 'Falar com fulano' }));
  await expect(page.getByRole('checkbox', { name: 'Falar com fulano' })).toBeChecked();
  // sair do app recalcula o número
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await spy(page)).badges.at(-1)).toBe(1);
  await tap(page.getByRole('checkbox', { name: 'Enviar o relatório' }));
  await expect(page.getByRole('checkbox', { name: 'Enviar o relatório' })).toBeChecked();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(async () => (await spy(page)).badges.at(-1)).toBe(0);
  expect((await spy(page)).asked).toBe(0);
});

test('RF-29: o número do ícone é recalculado também em "Meus itens", e o Dia de outra data não mostra a contagem', async ({ page }) => {
  await at(page, '2026-12-22T09:00:00');
  await platform(page, { badge: true });
  await page.evaluate(() => void (location.hash = '#/dia'));
  const count = page.getByRole('main').locator('.type-count');
  await expect(count).toHaveText('2');
  await tap(button(page, 'Próximo dia'));
  await tap(button(page, 'Próximo dia'));
  await tap(button(page, 'Próximo dia'));
  await expect(page.getByRole('main').getByRole('link').filter({ hasText: 'Trabalho' }).first()).toBeVisible();
  await expect(count).toHaveCount(0);

  await page.evaluate(() => void (location.hash = '#/itens'));
  await expect(heading(page)).toHaveText('Meus itens');
  await at(page, '2026-12-22T18:00:00');
  await expect.poll(async () => (await spy(page)).badges.at(-1)).toBe(0);
});

test('RF-29: no iPhone com o app instalado, a faixa continua explicando e não oferece instalar', async ({ page }) => {
  await at(page, '2026-12-22T09:00:00');
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await platform(page, { badge: true, ios: true });
  await page.evaluate(() => void (location.hash = '#/inicio'));
  await expect(banner(page)).toContainText('o número no ícone do app pode não aparecer');
  await expect(banner(page).getByRole('link', { name: 'Como instalar' })).toHaveCount(0);
});
