// T-099: rolagem no celular (app instalado e aba). O título e, na Semana, a linha dos dias continuam à vista; o fim do
// conteúdo não fica sob o botão fixo nem sob a barra. 640 px é a altura com o app instalado; 560, a da aba com a barra
// de endereço. O leiaute não usa `display-mode`: a diferença entre os dois modos é a altura. Dados fictícios.
// Não cobre o aparelho real (áreas seguras, gestos do Android): isso fica para a confirmação da pessoa.
import { test, expect, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const toEnd = (page: Page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

async function seedWeek(page: Page) {
  await page.goto('/#/texto');
  await page
    .getByRole('textbox', { name: 'Sua rotina com as suas palavras' })
    .fill('trabalho de segunda a sexta, 9h às 18h; plantão domingo das 22h às 6h; academia 1h, 3 vezes por semana, só à noite');
  await button(page, 'Entender').click();
  await button(page, 'Confirmar 3 itens').click();
  await nav(page, 'Semana').click();
  await expect(button(page, 'Montar semana')).toBeVisible();
}

/** Nada cobre o centro do elemento: é ele (ou um filho dele) que receberia o toque. */
const uncovered = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((all) =>
    all.every((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      const hit = document.elementFromPoint(x + width / 2, y + height / 2);
      return hit !== null && el.contains(hit);
    }),
  );

const box = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const { top, bottom } = el.getBoundingClientRect();
      return { top, bottom };
    });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2026-12-22T14:20:00');
});

for (const height of [640, 560]) {
  test(`Semana a 360x${height}: título e dias continuam à vista; o fim não fica sob o botão`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height });
    await seedWeek(page);
    await page.evaluate(() => window.scrollTo(0, 300));
    expect(await scrollY(page)).toBe(300);

    await expect(page.getByRole('heading', { level: 1, name: 'Semana' })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.week-day')).toHaveCount(7);
    expect(await uncovered(page, '.top h1')).toBe(true);
    expect(await uncovered(page, '.week-day')).toBe(true);
    const days = await box(page, '.week-day');
    expect(days.top).toBeGreaterThanOrEqual((await box(page, '.top')).bottom - 1);
    // o que é fixo deixa ao menos metade da tela para a grade
    expect((await box(page, '.week-build')).top - days.bottom).toBeGreaterThan(height / 2);

    await toEnd(page);
    const build = await box(page, '.week-build');
    expect((await box(page, '.add-session')).bottom).toBeLessThanOrEqual(build.top);
    expect(build.bottom).toBeLessThanOrEqual((await box(page, '.nav')).top + 1);
    expect(await uncovered(page, '.add-session')).toBe(true);
  });
}

test('Semana: o foco não fica sob o cabeçalho fixo', async ({ page }) => {
  await seedWeek(page);
  await toEnd(page);
  const first = page.locator('.slot').first();
  await first.evaluate((el) => (el as HTMLElement).focus());
  await expect(first).toBeFocused();
  const top = await first.evaluate((el) => el.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual((await box(page, '.week-day')).bottom);
});

test('Semana em tela muito baixa (deitado): o botão rola junto e sobra espaço para a grade', async ({ page }) => {
  await seedWeek(page);
  await page.setViewportSize({ width: 640, height: 360 });
  await page.evaluate(() => window.scrollTo(0, 250));
  expect(await uncovered(page, '.week-day')).toBe(true);
  expect((await box(page, '.nav')).top - (await box(page, '.week-day')).bottom).toBeGreaterThan(180);
  await toEnd(page);
  expect((await box(page, '.week-build')).bottom).toBeLessThanOrEqual((await box(page, '.nav')).top + 1);
  await expect(button(page, 'Montar semana')).toBeInViewport({ ratio: 1 });
});

test('Semana: o dedo sobre os blocos rola a página até o fim', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.clock.setFixedTime('2026-12-22T14:20:00');
  await seedWeek(page);
  const slot = (await page.locator('.slot').first().boundingBox())!;
  const session = await context.newCDPSession(page);
  const x = Math.round(slot.x + slot.width / 2);
  // um gesto de cada vez, começando sempre sobre a grade
  const swipe = async () => {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: 420 }] });
    for (let i = 1; i <= 20; i += 1) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 420 - i * 15 }] });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await expect
    .poll(async () => {
      await swipe();
      return page.evaluate(() => Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 1);
    })
    .toBe(true);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await context.close();
});

const SCREENS = ['inicio', 'semana', 'dia', 'tarefas', 'mais', 'tipos', 'itens', 'uso', 'config', 'sobre', 'exportar', 'instalar', 'convidar', 'termos'];

test('todas as telas: o título fica à vista e o fim não fica sob a barra', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 400 });
  await seedWeek(page);
  for (const route of SCREENS) {
    await page.evaluate((hash) => void (location.hash = hash), `#/${route}`);
    // a tela lê o banco depois de abrir: espera o conteúdo parar de crescer
    let height = -1;
    await expect
      .poll(
        async () => {
          const before = height;
          height = await page.evaluate(() => document.documentElement.scrollHeight);
          return height === before;
        },
        { intervals: [300] },
      )
      .toBe(true);
    await toEnd(page);
    await expect(page.locator('.top h1'), route).toBeInViewport({ ratio: 1 });
    expect(await uncovered(page, '.top h1'), route).toBe(true);
    const end = await page.evaluate(() => ({
      content: document.querySelector('main')!.lastElementChild!.getBoundingClientRect().bottom,
      nav: document.querySelector('.nav')!.getBoundingClientRect().top,
    }));
    expect(end.content, route).toBeLessThanOrEqual(end.nav + 1);
  }
});

test('trocar de tela pela barra começa do topo', async ({ page }) => {
  await seedWeek(page);
  await toEnd(page);
  expect(await scrollY(page)).toBeGreaterThan(0);
  await nav(page, 'Mais').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mais' })).toBeVisible();
  await expect.poll(() => scrollY(page)).toBe(0);
  await toEnd(page);
  await nav(page, 'Semana').click();
  await expect(button(page, 'Montar semana')).toBeVisible();
  await expect.poll(() => scrollY(page)).toBe(0);
});
