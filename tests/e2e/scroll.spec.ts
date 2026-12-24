// T-099: rolagem no celular (app instalado e aba). O título e, na Semana, a linha dos dias continuam à vista; o fim do
// conteúdo não fica sob o botão fixo nem sob a barra. 640 px é a altura com o app instalado; 560, a da aba com a barra
// de endereço. O leiaute não usa `display-mode`: a diferença entre os dois modos é a altura. Dados fictícios.
// Não cobre o aparelho real (áreas seguras, gestos do Android): isso fica para a confirmação da pessoa.
import { test, expect, type Locator, type Page } from '@playwright/test';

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
  // T-082: recarrega para medir a tela sem o aviso de 10 s
  await page.reload();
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

// Revisão de QA (G1, M1 a M4): texto a 200%, tela deitada, nomes longos, voltar, termos, diálogo e arraste.
const LONG_TYPE = 'Estudos de idiomas e leituras.'; // 30 caracteres, o máximo do nome de um tipo

/** Texto a 200%: fonte raiz de 32 px, aplicada a cada carregamento. */
const bigText = (page: Page) =>
  page.addInitScript(() => addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = '32px')));

// o toque anterior pode ter sido no mesmo ponto de outra tela: espera a guarda de toque duplo
const tap = async (target: Locator) => {
  await target.page().waitForTimeout(600);
  await target.click();
};

/** Altura livre para o conteúdo: a tela menos o que está fixo (sticky) em cima e embaixo. */
const freeHeight = (page: Page, below = '.nav') =>
  page.evaluate((selector) => {
    const stuck = (el: Element) => getComputedStyle(el).position === 'sticky';
    const top = Math.max(0, ...[...document.querySelectorAll('.top, .week-day')].filter(stuck).map((el) => el.getBoundingClientRect().bottom));
    const low = document.querySelector(selector);
    return (low && stuck(low) ? low.getBoundingClientRect().top : window.innerHeight) - top;
  }, below);

async function openLongSubroutine(page: Page, items: number) {
  await page.goto('/#/novo-tipo');
  await page.getByRole('textbox', { name: 'Nome' }).fill(LONG_TYPE);
  await tap(button(page, 'Salvar'));
  await tap(page.getByRole('link').filter({ has: page.getByText(LONG_TYPE, { exact: true }) }));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(LONG_TYPE);
  const field = page.getByRole('textbox', { name: 'Novo item' });
  for (let i = 1; i <= items; i += 1) {
    await field.fill(`Passo ${i}`);
    await field.press('Enter');
    await expect(page.getByRole('checkbox', { name: `Passo ${i}`, exact: true })).toBeVisible();
  }
}

for (const { width, height, big } of [
  { width: 360, height: 640, big: true },
  { width: 640, height: 360, big: true },
  { width: 320, height: 640, big: true },
  { width: 640, height: 360, big: false },
]) {
  const label = `${width}x${height}, texto ${big ? '200%' : '100%'}`;

  test(`Subrotina com nome longo a ${label}: o título não toma a tela`, async ({ page }) => {
    if (big) await bigText(page);
    await openLongSubroutine(page, 6);
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect.poll(() => freeHeight(page)).toBeGreaterThan(height / 2); // a medida vem no evento de resize
    await page.screenshot({ path: `test-results/shots/t099-subrotina-${width}x${height}-${big ? 200 : 100}.png` });
  });

  test(`Semana a ${label}: título e dias não tomam a tela`, async ({ page }) => {
    if (big) await bigText(page);
    await seedWeek(page);
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 500));
    await expect.poll(() => freeHeight(page)).toBeGreaterThan(height / 2); // a medida vem no evento de resize
  });

  test(`Aceite dos termos a ${label}: sobra espaço para ler`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    if (big) await bigText(page);
    await page.goto('/');
    await expect(button(page, 'Aceito os termos')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect.poll(() => freeHeight(page, '.terms-actions')).toBeGreaterThan(height * 0.4);
    await page.screenshot({ path: `test-results/shots/t099-termos-${width}x${height}-${big ? 200 : 100}.png` });
    await context.close();
  });
}

test('aceitar os termos com a tela rolada abre a tela seguinte no topo', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 360 }, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await bigText(page);
  // "Mais" monta de uma vez: não há conteúdo carregando que zere a rolagem por acaso
  await page.goto('/#/mais');
  await expect(button(page, 'Aceito os termos')).toBeVisible();
  await toEnd(page);
  expect(await scrollY(page)).toBeGreaterThan(0);
  await button(page, 'Aceito os termos').press('Enter');
  await expect(page.getByRole('navigation')).toBeVisible();
  await expect.poll(() => scrollY(page)).toBe(0);
  await context.close();
});

test('voltar não joga a tela anterior para o topo', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 360 });
  await page.goto('/#/mais');
  // o app marca a entrada quando passa a ouvir a navegação; antes disso a troca de hash não conta
  await page.waitForFunction(() => history.state !== null);
  await toEnd(page);
  const before = await scrollY(page);
  expect(before).toBeGreaterThan(0);
  await page.evaluate(() => void (location.hash = '#/sobre'));
  await expect.poll(() => scrollY(page)).toBe(0);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Mais' })).toBeVisible();
  await expect.poll(() => scrollY(page)).toBe(before);
});

/** O título da tela aberta fica à vista no fim da rolagem e o conteúdo não fica sob a barra. */
async function checkEnd(page: Page, label: string) {
  await expect(page.locator('main'), label).toBeVisible();
  await page.waitForTimeout(300);
  await toEnd(page);
  await expect(page.locator('.top h1'), label).toBeInViewport({ ratio: 1 });
  expect(await uncovered(page, '.top h1'), label).toBe(true);
  const end = await page.evaluate(() => ({
    content: document.querySelector('main')!.lastElementChild!.getBoundingClientRect().bottom,
    // no fluxo de confirmação a barra some (rect zerado)
    nav: document.querySelector<HTMLElement>('.nav')?.offsetHeight
      ? document.querySelector('.nav')!.getBoundingClientRect().top
      : window.innerHeight,
  }));
  expect(end.content, label).toBeLessThanOrEqual(end.nav + 1);
}

test('formulários, Subrotina, "Não coube" e Apagar a 320x480: título à vista e fim livre', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await seedWeek(page);
  for (const route of ['adicionar', 'novo', 'novo-tipo', 'nao-coube', 'apagar', 'itens']) {
    await page.evaluate((hash) => void (location.hash = hash), `#/${route}`);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/${route}`);
    await checkEnd(page, route);
  }
  // "editar" precisa do item escolhido na lista
  await tap(page.getByRole('button', { name: /^Editar / }).first());
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/editar');
  await checkEnd(page, 'editar');
  await page.evaluate(() => void (location.hash = '#/tipos'));
  await tap(page.getByRole('link').filter({ has: page.getByText('Trabalho', { exact: true }) }));
  await checkEnd(page, 'subrotina');
  await tap(button(page, 'Editar'));
  await tap(page.getByRole('link', { name: 'Editar tipo', exact: true }));
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/editar-tipo');
  await checkEnd(page, 'editar-tipo');
});

test('com a página rolada, a folha do bloco abre por cima do título e a rolagem fica ao fechar', async ({ page }) => {
  await seedWeek(page);
  await page.evaluate(() => window.scrollTo(0, 300));
  await page.waitForTimeout(600);
  const slot = page.locator('.slot').last();
  await slot.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const before = await scrollY(page);
  await slot.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await uncovered(page, '.top h1')).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await scrollY(page)).toBe(before);
});

for (const { big, height } of [
  { big: false, height: 480 },
  { big: true, height: 640 },
]) {
  test(`arrastar um passo até a borda de cima rola a lista (texto ${big ? '200%' : '100%'})`, async ({ page }) => {
    if (big) await bigText(page);
    await openLongSubroutine(page, 10);
    await page.setViewportSize({ width: 360, height });
    await tap(button(page, 'Editar'));
    const handle = page.locator('.drag-handle').last();
    await handle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const before = await scrollY(page);
    const grip = (await handle.boundingBox())!;
    const top = await page.evaluate(() => Math.max(0, document.querySelector('.top')!.getBoundingClientRect().bottom));
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2, top + 10, { steps: 10 });
    await expect.poll(() => scrollY(page)).toBeLessThan(before - 100);
    await page.keyboard.press('Escape');
    await page.mouse.up();
  });
}
