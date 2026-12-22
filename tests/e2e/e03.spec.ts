// T-042 (marco M1): E-03 completo a 360 px, com a rede cortada: montar, ver "Não coube", ajustar por toque, travar, propor de
// novo e aceitar (RF-08..11, RF-13, RN-25..28). Hoje é terça, 22/12/2026, 10:00. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const status = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
const gym = (page: Page) => page.getByRole('button', { name: /^academia, .*sessão/ });
const shot = async (page: Page, file: string) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png` });
};

interface StoredWeek {
  seed: number;
  accepted: number | null;
  adjustments: number;
  adjustmentsAtAcceptance: number | null;
  sessions: { id: number; activityId: number; day: number; start: number; minutes: number; locked: boolean }[];
}

const week = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<StoredWeek>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const all = db.transaction('weeks').objectStore('weeks').getAll();
          all.onsuccess = () => {
            db.close();
            resolve((all.result as StoredWeek[])[0]!);
          };
        };
      }),
  );

const openOption = async (page: Page, name: string) => {
  await button(page, 'Opções da semana').click();
  await dialog(page).getByRole('button', { name, exact: true }).click();
};

async function inDetails(page: Page, action: 'Travar' | 'Destravar' | 'Mover') {
  await gym(page).first().click();
  await dialog(page).getByRole('button', { name: new RegExp(`^${action}: `) }).first().click();
}

let requests: string[];
let problems: string[];

test.beforeEach(async ({ page, context }) => {
  requests = [];
  problems = [];
  await page.clock.setFixedTime('2026-12-22T10:00:00');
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

async function enter(page: Page, text: string, items: number) {
  await page.evaluate(() => void (location.hash = '#/texto'));
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill(text);
  await button(page, 'Entender').click();
  await button(page, `Confirmar ${items} itens`).click();
  await nav(page, 'Semana').click();
  await button(page, 'Montar semana').click();
  await expect(status(page, 'Semana montada.')).toBeVisible();
}

test('E-03: montar, ver o que não coube, ajustar, travar, propor de novo e aceitar', async ({ page }) => {
  // hoje é terça: 7 vezes na semana não cabem
  await enter(page, 'trabalho de segunda a sexta, 9h às 18h; academia 1h, 7 vezes por semana, só à noite', 2);
  await expect(page.getByRole('link', { name: /1 atividade não coube inteira/ })).toBeVisible();
  await page.getByRole('link', { name: /1 atividade não coube inteira/ }).click();
  await expect(page.getByText(/de 7 couberam/)).toBeVisible();
  await page.goBack();
  await expect(button(page, 'Aceitar semana')).toBeVisible();
  await shot(page, 't042-07-proposta');

  // ajuste por toque
  await inDetails(page, 'Mover');
  await dialog(page).getByRole('combobox', { name: 'Início' }).selectOption({ label: '20:00' });
  await button(page, 'Salvar').click();
  await expect(status(page, 'Sessão movida.')).toBeVisible();

  // destravar e travar de novo: a trava aparece e não conta como ajuste
  const moved = (await week(page)).sessions.find((s) => s.start === 1200)!;
  await gym(page).filter({ has: page.locator('[data-mark="lock"]') }).click();
  await dialog(page).getByRole('button', { name: /^Destravar: / }).click();
  await expect(status(page, 'Sessão destravada.')).toBeVisible();
  await expect(page.locator('.blk.locked')).toHaveCount(0);
  await page.getByRole('button', { name: /^academia, .*20:00 a 21:00, sessão/ }).click();
  await dialog(page).getByRole('button', { name: /^Travar: / }).click();
  await expect(status(page, 'Sessão travada.')).toBeVisible();
  await expect(page.locator('.blk.locked')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /20:00 a 21:00, sessão, travada$/ })).toBeVisible();
  expect((await week(page)).adjustments).toBe(1);
  await shot(page, 't042-07-travada');

  // propor de novo: só as não travadas mudam; desfazer devolve a disposição e a semente
  const before = await week(page);
  await button(page, 'Opções da semana').click();
  await expect(dialog(page).getByRole('heading', { name: 'Opções da semana' })).toBeVisible();
  await shot(page, 't042-07-opcoes');
  await dialog(page).getByRole('button', { name: 'Propor de novo', exact: true }).click();
  await expect(status(page, 'Nova disposição proposta.')).toBeVisible();
  const again = await week(page);
  expect(again.seed).toBeGreaterThan(before.seed);
  expect(again.sessions).not.toEqual(before.sessions);
  expect(again.sessions.find((s) => s.id === moved.id)).toEqual({ ...moved, locked: true });
  expect(again.adjustments).toBe(1);
  await button(page, 'Desfazer').click();
  await expect(status(page, 'Desfeito.')).toBeVisible();
  expect(await week(page)).toMatchObject({ seed: before.seed, sessions: before.sessions });
  await openOption(page, 'Propor de novo');
  await expect(status(page, 'Nova disposição proposta.')).toBeVisible();

  // aceitar: congela a contagem; desfazer reabre
  await button(page, 'Aceitar semana').click();
  await expect(status(page, 'Semana aceita.')).toBeVisible();
  await expect(page.getByText('Semana aceita. Ajustes na aceitação: 1.')).toBeVisible();
  await expect(button(page, 'Aceitar semana')).toHaveCount(0);
  expect(await week(page)).toMatchObject({ adjustmentsAtAcceptance: 1, accepted: expect.any(Number) });
  await shot(page, 't042-07-aceita');
  await button(page, 'Desfazer').click();
  await expect(status(page, 'Desfeito.')).toBeVisible();
  expect(await week(page)).toMatchObject({ accepted: null, adjustmentsAtAcceptance: null });
  await button(page, 'Aceitar semana').click();
  await expect(status(page, 'Semana aceita.')).toBeVisible();

  // depois de aceita ainda dá para ajustar; o valor congelado não muda
  await page.waitForTimeout(600); // o bloco pode estar no ponto de "Aceitar semana", que acabou de sumir
  await page.getByRole('button', { name: /20:00 a 21:00, sessão, travada$/ }).click();
  await dialog(page).getByRole('button', { name: /^Mover: / }).click();
  await dialog(page).getByRole('combobox', { name: 'Início' }).selectOption({ label: '20:30' });
  await button(page, 'Salvar').click();
  await expect(page.getByText('Ajustes depois de aceitar: 1.')).toBeVisible();
  await nav(page, 'Dia').click();
  await nav(page, 'Semana').click();
  await expect(page.getByText('Semana aceita. Ajustes na aceitação: 1. Ajustes depois de aceitar: 1.')).toBeVisible();
  expect(await week(page)).toMatchObject({ adjustmentsAtAcceptance: 1, adjustments: 2 });
});

test('tudo travado: "Propor de novo" avisa que é a única disposição e nada muda; só teclado', async ({ page }) => {
  await enter(page, 'trabalho de segunda a sexta, 9h às 18h; academia 1h, 1 vez por semana, só à noite', 2);
  await gym(page).focus();
  await page.keyboard.press('Enter');
  await dialog(page).getByRole('button', { name: /^Travar: / }).focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Desfazer')).toBeFocused();
  const before = await week(page);

  // a barra ignora acionamentos logo depois de montar
  await expect(button(page, 'Opções da semana')).toBeEnabled();
  await button(page, 'Opções da semana').focus();
  await page.keyboard.press('Enter');
  await dialog(page).getByRole('button', { name: 'Propor de novo', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(status(page, 'Esta é a única disposição possível.')).toBeVisible();
  // o foco volta a quem abriu as opções
  await expect(button(page, 'Opções da semana')).toBeFocused();
  expect(await week(page)).toEqual(before);
  await shot(page, 't042-07-unica');
});

for (const gap of [80, 200, 350]) {
  test(`toque duplo em "Montar semana" (${gap} ms) monta e não aceita`, async ({ page }) => {
    await page.evaluate(() => void (location.hash = '#/texto'));
    await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill('academia 1h, 3 vezes por semana, à noite');
    await button(page, 'Entender').click();
    await button(page, 'Confirmar 1 item').click();
    await nav(page, 'Semana').click();
    const box = (await button(page, 'Montar semana').boundingBox())!;
    // no mesmo ponto da tela, como o dedo
    const tap = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await tap();
    await page.waitForTimeout(gap);
    await tap();
    await expect(status(page, 'Semana montada.')).toBeVisible();
    await expect(button(page, 'Aceitar semana')).toBeEnabled();
    expect(await week(page)).toMatchObject({ accepted: null, adjustmentsAtAcceptance: null });
  });
}

test('montar pelo teclado leva o foco ao título, e um segundo Enter não aceita', async ({ page }) => {
  await page.evaluate(() => void (location.hash = '#/texto'));
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill('academia 1h, 3 vezes por semana, à noite');
  await button(page, 'Entender').click();
  await button(page, 'Confirmar 1 item').click();
  await nav(page, 'Semana').click();
  await button(page, 'Montar semana').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Semana' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Aceitar semana')).toBeEnabled();
  expect(await week(page)).toMatchObject({ accepted: null });
});

test('aceitar, desfazer e aceitar de novo: o toque em "Desfazer" encerra a guarda do toque duplo', async ({ page }) => {
  await enter(page, 'trabalho de segunda a sexta, 9h às 18h; academia 1h, 1 vez por semana, só à noite', 2);
  // relógio da guarda parado: os três toques caem dentro dos 500 ms em qualquer máquina
  await page.evaluate(() => {
    const at = performance.now();
    performance.now = () => at;
  });
  await button(page, 'Aceitar semana').click();
  await expect(status(page, 'Semana aceita.')).toBeVisible();
  await button(page, 'Desfazer').click();
  await expect(status(page, 'Desfeito.')).toBeVisible();
  await button(page, 'Aceitar semana').click();
  await expect(status(page, 'Semana aceita.')).toBeVisible();
});

test('dois toques seguidos em "Próxima semana" avançam duas', async ({ page }) => {
  const range = page.getByRole('heading', { level: 2 });
  await expect(range).toHaveText('21–27 dezembro');
  // sem dar tempo à tela entre os dois
  await button(page, 'Próxima semana').evaluate((el: HTMLElement) => {
    el.click();
    el.click();
  });
  await expect(range).toHaveText('4–10 janeiro 2027');
});
