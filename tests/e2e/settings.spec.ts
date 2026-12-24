// T-080 e T-081 (E-12): Configurações (tela 15) e avisos do sistema com permissão simulada. Hoje é terça, 22/12/2026.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

type Spy = { asked: number; shown: string[]; closed: string[] };
const spy = (page: Page) => page.evaluate(() => (window as unknown as { __rf: Spy }).__rf);
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const enable = (page: Page) => page.getByRole('button', { name: 'Ativar avisos do sistema' });
const interval = (page: Page) => page.getByRole('combobox', { name: 'Intervalo do lembrete de Trabalho' });

// espera a guarda de toque duplo (500 ms), como uma pessoa
const tap = async (target: Locator) => {
  await target.page().waitForTimeout(600);
  await target.click();
};

async function fake(page: Page, answer: 'granted' | 'denied') {
  await page.addInitScript((answer) => {
    const state: Spy = { asked: 0, shown: [], closed: [] };
    (window as unknown as { __rf: Spy }).__rf = state;
    const api = {
      permission: sessionStorage.getItem('perm') ?? 'default',
      requestPermission: async () => {
        state.asked += 1;
        sessionStorage.setItem('perm', answer);
        return (api.permission = answer);
      },
    };
    Object.defineProperty(window, 'Notification', { value: api, configurable: true });
    Object.defineProperty(navigator.serviceWorker, 'getRegistration', {
      value: async () => ({
        showNotification: async (title: string) => void state.shown.push(title),
        // o que já foi exibido e ainda não foi fechado
        getNotifications: async () =>
          state.shown
            .filter((title) => !state.closed.includes(title))
            .map((title) => ({ tag: title.startsWith('RotinaFácil') ? 'rotinafacil-lembrete' : 'rotinafacil-lembrete-1', close: () => void state.closed.push(title) })),
      }),
      configurable: true,
    });
  }, answer);
}

/** Muda a hora simulada com o app visível ou fora da vista. */
async function at(page: Page, time: string, visibility: 'visible' | 'hidden') {
  await page.clock.setFixedTime(time);
  await page.evaluate((v) => {
    Object.defineProperty(document, 'visibilityState', { value: v, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, visibility);
}

async function routine(page: Page) {
  await page.goto('/#/texto');
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill('trabalho de segunda a sexta, 9h às 18h');
  await tap(page.getByRole('button', { name: 'Entender' }));
  await tap(page.getByRole('button', { name: 'Confirmar 1 item' }));
  await expect(page.getByRole('status').filter({ hasText: /salvo/ })).toBeVisible();
  await page.evaluate(() => void (location.hash = '#/tipos'));
  await tap(page.getByRole('link').filter({ has: page.getByText('Trabalho', { exact: true }) }));
  const field = page.getByRole('textbox', { name: 'Novo item' });
  await field.fill('Enviar o relatório');
  await field.press('Enter');
  await expect(page.getByRole('checkbox', { name: 'Enviar o relatório' })).toBeVisible();
}

test.use({ viewport: { width: 320, height: 640 } });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2026-12-22T08:00:00');
});

test('E-12 (parte): por Mais, liga, desliga e muda o intervalo; vale depois de recarregar e nada é pedido', async ({ page }) => {
  await fake(page, 'granted');
  await page.goto('/#/mais');
  await tap(page.getByRole('main').getByRole('link', { name: 'Configurações' }));
  await expect(heading(page)).toHaveText('Configurações');
  const work = page.getByRole('checkbox', { name: 'Trabalho' });
  await expect(work).toBeChecked();
  await expect(interval(page)).toHaveValue('30');
  await expect(interval(page).locator('option')).toHaveText(['A cada 15 minutos', 'A cada 30 minutos', 'A cada 45 minutos', 'A cada 60 minutos']);
  await expect(page.getByRole('main')).toContainText('Com o app fechado, ou pausado pelo aparelho, ele não chega');
  await expect(page.getByRole('main')).toContainText('No celular, o aviso pode atrasar ou não chegar');
  await interval(page).selectOption('45');
  await expect(interval(page)).toHaveValue('45');
  await page.reload();
  await expect(interval(page)).toHaveValue('45');
  await tap(work);
  await expect(work).not.toBeChecked();
  await expect(interval(page)).toHaveCount(0);
  await page.reload();
  await expect(work).not.toBeChecked();
  await tap(work);
  await expect(interval(page)).toHaveValue('45');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: 'test-results/shots/t080-configuracoes.png', fullPage: true });
  expect((await spy(page)).asked).toBe(0);
});

test('D-41, D-47: permissão só no toque; aviso só com o app fora da vista, genérico ou com o nome', async ({ page }) => {
  await fake(page, 'granted');
  await routine(page);
  await tap(page.getByRole('link', { name: 'Configurar lembretes e avisos' }));
  await expect(heading(page)).toHaveText('Configurações');
  expect((await spy(page)).asked).toBe(0);
  await tap(enable(page));
  await expect(page.getByRole('main')).toContainText('Situação: permitidos');
  await expect(enable(page)).toHaveCount(0);
  expect((await spy(page)).asked).toBe(1);

  await page.evaluate(() => void (location.hash = '#/inicio'));
  await at(page, '2026-12-22T09:00:00', 'hidden');
  await expect.poll(async () => (await spy(page)).shown).toEqual(['RotinaFácil: você tem itens pendentes']);

  await at(page, '2026-12-22T09:01:00', 'visible');
  await page.evaluate(() => void (location.hash = '#/config'));
  const name = page.getByRole('checkbox', { name: 'Mostrar o nome do tipo no aviso' });
  await tap(name);
  await expect(name).toBeChecked();
  await at(page, '2026-12-22T09:30:00', 'hidden');
  await expect.poll(async () => (await spy(page)).shown.at(-1)).toBe('Trabalho: 1 item pendente');
  expect((await spy(page)).shown).toHaveLength(2);

  // desligar o nome fecha o aviso que o mostra
  await at(page, '2026-12-22T09:31:00', 'visible');
  await tap(name);
  await expect.poll(async () => (await spy(page)).closed).toContain('Trabalho: 1 item pendente');
});

test('D-41: recusada, mostra bloqueados; no iPhone sem instalar, explica e não oferece o botão', async ({ page }) => {
  await fake(page, 'denied');
  await page.goto('/#/config');
  await tap(enable(page));
  await expect(page.getByRole('main')).toContainText('Situação: bloqueados');
  await expect(enable(page)).toHaveCount(0);

  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }));
  await page.reload();
  await expect(page.getByRole('main')).toContainText('No iPhone, avisos podem exigir o app na Tela de Início.');
  await expect(enable(page)).toHaveCount(0);
  await expectAccessible(page);
});

const combo = (page: Page, name: string) => page.getByRole('combobox', { name });
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(['kv', 'weeks'], 'readonly');
          const settings = tx.objectStore('kv').get('settings');
          const weeks = tx.objectStore('weeks').getAll();
          tx.oncomplete = () => {
            open.result.close();
            resolve({ settings: settings.result, weeks: weeks.result });
          };
        };
      }),
  ) as Promise<{ settings: unknown; weeks: { weekStart: string; weekStartDay: number; sessions: unknown[] }[] }>;

test('E-12: dia ativo, intervalo e início da semana; sessão fora do limite é sinalizada sem mover; vai na exportação', async ({ page }) => {
  await page.goto('/#/texto');
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill('academia 3x por semana, 1h');
  await tap(page.getByRole('button', { name: 'Entender' }));
  await tap(page.getByRole('button', { name: 'Confirmar 1 item' }));
  await expect(page.getByRole('status').filter({ hasText: /salvo/ })).toBeVisible();
  await page.evaluate(() => void (location.hash = '#/semana'));
  await tap(page.getByRole('button', { name: 'Montar semana' }).first());
  await expect.poll(async () => (await stored(page)).weeks[0]?.sessions.length).toBe(3);
  const before = (await stored(page)).weeks;

  await page.evaluate(() => void (location.hash = '#/config'));
  await expect(combo(page, 'Início do dia ativo')).toHaveValue('360');
  await expect(combo(page, 'Fim do dia ativo')).toHaveValue('1320');
  await expect(combo(page, 'Intervalo mínimo entre blocos').locator('option')).toHaveText(['0 minutos', '15 minutos', '30 minutos']);
  // duas recusas seguidas: o campo sempre volta ao gravado
  for (const end of ['300', '240']) {
    await combo(page, 'Fim do dia ativo').selectOption(end);
    await expect(page.getByRole('alert')).toHaveText('O início do dia precisa ser antes do fim. Nada mudou.');
    await expect(combo(page, 'Fim do dia ativo')).toHaveValue('1320');
  }
  // fim e início trocados antes de a tela reler: o par válido é aceito
  await page.evaluate(() => {
    const [start, end] = Array.from(document.querySelectorAll('section[aria-labelledby="day-title"] select')) as HTMLSelectElement[];
    for (const [select, value] of [[end!, '1410'], [start!, '1380']] as const) {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await expect.poll(async () => (await stored(page)).settings).toMatchObject({ activeStart: 1380, activeEnd: 1410 });
  await expect(page.getByRole('alert')).toHaveCount(0);
  await combo(page, 'Início do dia ativo').selectOption('360');
  await combo(page, 'Fim do dia ativo').selectOption('480');
  await expect.poll(async () => (await stored(page)).settings).toMatchObject({ activeStart: 360, activeEnd: 480 });
  await combo(page, 'Início do dia ativo').selectOption('600');
  await expect(page.getByRole('alert')).toHaveText('O início do dia precisa ser antes do fim. Nada mudou.');
  await expect(combo(page, 'Início do dia ativo')).toHaveValue('360');

  // um dia ativo que não contém sessão nenhuma: todas ficam fora
  await combo(page, 'Início do dia ativo').selectOption('450');
  await expect(combo(page, 'Início do dia ativo')).toHaveValue('450');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await combo(page, 'Intervalo mínimo entre blocos').selectOption('15');
  await combo(page, 'Semana começa na').selectOption('6');
  await expect(combo(page, 'Semana começa na')).toHaveValue('6');
  await page.reload();
  await expect(combo(page, 'Início do dia ativo')).toHaveValue('450');
  await expect(combo(page, 'Fim do dia ativo')).toHaveValue('480');
  await expect(combo(page, 'Intervalo mínimo entre blocos')).toHaveValue('15');
  await expect(combo(page, 'Semana começa na')).toHaveValue('6');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);

  // a semana gravada continua começando na segunda, com as sessões onde estavam
  await page.evaluate(() => void (location.hash = '#/semana'));
  await expect(page.getByRole('button', { name: /fora do dia ativo/ }).first()).toBeVisible();
  expect((await stored(page)).weeks).toEqual(before);
  expect(before[0]).toMatchObject({ weekStart: '2026-12-21', weekStartDay: 0 });

  await page.evaluate(() => void (location.hash = '#/exportar'));
  const [file] = await Promise.all([page.waitForEvent('download'), tap(page.getByRole('button', { name: 'Baixar arquivo' }))]);
  const chunks: Uint8Array[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk as Uint8Array);
  const decoder = new TextDecoder();
  const text = chunks.map((c) => decoder.decode(c, { stream: true })).join('') + decoder.decode();
  expect(JSON.parse(text).data.settings).toMatchObject({ activeStart: 450, activeEnd: 480, minGap: 15, weekStartDay: 6 });
});

test('D-87: trocar o início da semana não esconde o plano gravado nem duplica sessões', async ({ page }) => {
  await page.goto('/#/texto');
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill('academia 3x por semana, 1h');
  await tap(page.getByRole('button', { name: 'Entender' }));
  await tap(page.getByRole('button', { name: 'Confirmar 1 item' }));
  await expect(page.getByRole('status').filter({ hasText: /salvo/ })).toBeVisible();
  await page.evaluate(() => void (location.hash = '#/semana'));
  await tap(page.getByRole('button', { name: 'Montar semana' }).first());
  await expect.poll(async () => (await stored(page)).weeks[0]?.sessions.length).toBe(3);
  const old = (await stored(page)).weeks[0];

  await at(page, '2026-12-22T08:05:00', 'visible');
  await page.evaluate(() => void (location.hash = '#/config'));
  await expect(page.getByRole('main')).toContainText('cada dia fica em uma só semana, a salva primeiro');
  await combo(page, 'Semana começa na').selectOption('6');
  await expect.poll(async () => (await stored(page)).settings).toMatchObject({ weekStartDay: 6 });

  // hoje já está gravado: a semana de hoje é a mesma de antes
  await page.evaluate(() => void (location.hash = '#/semana'));
  const range = page.getByRole('heading', { level: 2 }).first();
  await expect(range).toContainText('21');
  await tap(page.getByRole('button', { name: 'Próxima semana' }));
  await expect(range).toContainText('27');
  await expect(page.getByRole('main')).toContainText('já estão em outra semana salva');
  await tap(page.getByRole('button', { name: 'Montar semana' }).first());
  await expect.poll(async () => (await stored(page)).weeks.length).toBe(2);
  const weeks = (await stored(page)).weeks as { weekStart: string; sessions: { day: number }[] }[];
  expect(weeks[0]).toEqual(old);
  expect(weeks[1]!.weekStart).toBe('2026-12-27');
  expect(weeks[1]!.sessions.length).toBeGreaterThan(0);
  expect(weeks[1]!.sessions.filter((s) => s.day === 6)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: 'test-results/shots/t081-transicao.png', fullPage: true });

  await tap(page.getByRole('button', { name: 'Semana anterior' }));
  await expect(range).toContainText('21');
});
