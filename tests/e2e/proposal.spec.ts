// T-039: E-03 até "Não coube" a 360 px, com a rede cortada depois de carregar (RF-08, RF-09, RN-22, RN-24, RN-65).
// Hoje é terça, 22/12/2026, 10:00. Tudo entra pela própria interface. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const badge = (page: Page) => page.getByRole('link', { name: /não coube|não couberam/ });
const sessions = (page: Page) => page.locator('.slot:has(.blk.session)');
const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const shot = async (page: Page, file: string) => {
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png`, fullPage: true });
};
const savedWeeks = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open('rf-rotinafacil');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const all = db.transaction('weeks').objectStore('weeks').getAll();
          all.onsuccess = () => {
            db.close();
            resolve(all.result as unknown[]);
          };
        };
      }),
  );

async function register(page: Page, text: string, items: number) {
  await page.evaluate(() => void (location.hash = '#/texto'));
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill(text);
  await button(page, 'Entender').click();
  await button(page, items === 1 ? 'Confirmar 1 item' : `Confirmar ${items} itens`).click();
  await expect(page.getByRole('navigation')).toBeVisible();
  await expect(page.getByText('Abra a Semana para ver seus horários e toque em Montar semana para encaixar as atividades.')).toBeVisible();
  await expect(page.getByText('ainda não estão disponíveis')).toHaveCount(0);
  await nav(page, 'Semana').click();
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

test('E-03: cadastrar por texto, montar, ver a grade, o motivo e "Não coube"', async ({ page }) => {
  await register(
    page,
    'trabalho de segunda a sexta, 9h às 18h; faculdade de segunda a sexta das 18h às 22h; projeto 4h, 3 vezes por semana, só à noite',
    3,
  );
  await expect(page.getByText('montar a semana ainda não está disponível')).toHaveCount(0);
  await expect(sessions(page)).toHaveCount(0);
  await expect(badge(page)).toHaveCount(0);

  await button(page, 'Montar semana').click();
  await expect(page.getByRole('status').filter({ hasText: 'Semana montada.' })).toBeVisible();
  await expect(sessions(page)).toHaveCount(2);
  await expect(sessions(page).first().locator('.blk')).toHaveCSS('border-style', 'dashed');
  await expect(badge(page)).toHaveText('1 atividade não coube inteira · ver motivos');
  await shot(page, 't039-07-montada');

  await button(page, 'projeto, Sáb 26, 18:00 a 22:00, sessão').click();
  await expect(page.getByRole('dialog')).toContainText('Janela atendida: 18:00 às 22:00.');
  await shot(page, 't039-07-motivo');
  await button(page, 'Fechar').click();

  // reproduzível: montar de novo grava as mesmas sessões; recarregar mantém grade e selo
  const first = await savedWeeks(page);
  await button(page, 'Opções da semana').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Montar semana', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Semana montada.' })).toBeVisible();
  expect(await savedWeeks(page)).toEqual(first);
  expect(first).toMatchObject([{ weekStart: '2026-12-21', seed: 0, adjustments: 0, fixedCopy: expect.any(Array) }]);
  await nav(page, 'Dia').click();
  await nav(page, 'Semana').click();
  await expect(badge(page)).toHaveText('1 atividade não coube inteira · ver motivos');

  await badge(page).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Não coube');
  await expect(page.getByRole('heading', { level: 2, name: 'projeto' })).toBeVisible();
  await expect(page.getByText('2 de 3 couberam.')).toBeVisible();
  await expect(page.locator('.not-fit-type').first()).toHaveText(/\S/);
  await expect(page.locator('.not-fit-type .icon').first()).toBeVisible();
  await expect(page.getByText('Os dias disponíveis não têm uma lacuna livre do tamanho da sessão.')).toBeVisible();
  await expect(page.getByText('Reduzir para 2 vezes por semana.')).toBeVisible();
  await expect(page.getByText('Edite a atividade, mude as vezes por semana e monte a semana de novo.')).toBeVisible();
  const suggestions = await page.locator('.not-fit li').count();
  expect(suggestions).toBeGreaterThan(0);
  expect(suggestions).toBeLessThanOrEqual(3);
  await shot(page, 't039-09-nao-coube');

  await page.getByRole('link', { name: 'Voltar', exact: true }).click();
  await expect(sessions(page)).toHaveCount(2);
});

test('nada cabe: selo e "0 de 1 coube", sem gravar a semana', async ({ page }) => {
  await register(page, 'trabalho todos os dias, 9h às 18h; faculdade todos os dias das 18h às 22h; projeto 1h, 1 vez por semana, só à noite', 3);
  await button(page, 'Montar semana').click();
  await expect(badge(page)).toHaveText('1 atividade não coube inteira · ver motivos');
  expect(await savedWeeks(page)).toEqual([]);
  await expect(page.getByText('Toque em Montar semana para encaixar suas atividades.')).toHaveCount(0);
  await badge(page).click();
  await expect(page.getByText('0 de 1 coube.')).toBeVisible();
  await expect(page.getByText('Calculando sugestões…')).toHaveCount(0);
  await shot(page, 't039-09-nada-coube');
});

test('tudo coube, semana seguinte monta, semana passada não; "Não coube" sem montagem é honesto', async ({ page }) => {
  await register(page, 'academia 1h, 3 vezes por semana, à noite', 1);
  await expect(page.getByText('Toque em Montar semana para encaixar suas atividades.')).toBeVisible();
  await page.evaluate(() => (window.location.hash = '#/nao-coube'));
  await expect(page.getByText('Monte a semana para ver o que não coube.')).toBeVisible();
  // mesmo ponto do toque anterior: esperar a guarda de toque duplo, como uma pessoa esperaria
  await page.waitForTimeout(600);
  await nav(page, 'Semana').click();

  await button(page, 'Semana anterior').click();
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('14–20 dezembro');
  await expect(button(page, 'Montar semana')).toHaveCount(0);
  await button(page, 'Próxima semana').click();
  // a vizinha sai da semana mostrada: esperar a troca antes do toque seguinte
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('21–27 dezembro');
  await button(page, 'Próxima semana').click();
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('28 dezembro 2026 – 3 janeiro 2027');
  await button(page, 'Montar semana').click();
  await expect(sessions(page)).toHaveCount(3);
  await expect(badge(page)).toHaveCount(0);
  await page.evaluate(() => (window.location.hash = '#/nao-coube'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Não coube');
  await nav(page, 'Semana').click();
  await button(page, 'Próxima semana').click();
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('28 dezembro 2026 – 3 janeiro 2027');
});

for (const width of [360, 320]) {
  test(`"Montar semana" fica acima da barra, sem cobrir a grade (${width}x640)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await register(page, 'academia 1h, 3 vezes por semana, à noite', 1);
    const build = button(page, 'Montar semana');
    const top = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
    const bottom = async (selector: string) => {
      const box = (await page.locator(selector).boundingBox())!;
      return box.y + box.height;
    };

    await expect(build).toBeInViewport({ ratio: 1 });
    expect(await bottom('.week-build')).toBeLessThanOrEqual((await top('.nav')) + 0.5);
    await build.click();
    await expect(sessions(page)).toHaveCount(3);
    // montada, a ação principal da barra passa a ser aceitar; as demais ficam em "Opções"
    await expect(button(page, 'Aceitar semana')).toBeInViewport({ ratio: 1 });
    await expect(button(page, 'Opções da semana')).toBeInViewport({ ratio: 1 });
    expect(await noHorizontalScroll(page)).toBe(true);
    await page.screenshot({ path: `test-results/shots/t039-07-fixo-${width}.png` });

    // no fim da rolagem, grade e legenda ficam inteiras acima do botão
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await bottom('.week')).toBeLessThanOrEqual(await top('.week-build'));
    expect(await bottom('.legend')).toBeLessThanOrEqual(await top('.week-build'));
    expect(await bottom('.week-build')).toBeLessThanOrEqual((await top('.nav')) + 0.5);
  });
}
