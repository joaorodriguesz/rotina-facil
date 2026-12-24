// T-030: shell a 360 px (barra inferior, telas-esqueleto, axe, alvos, foco) e anti-moldura (SEC-05).
import { test, expect, type Page } from '@playwright/test';
import { blockingViolations, expectAccessible } from './axe';

const SCREENS = [
  { hash: 'inicio', nav: 'Início' },
  { hash: 'semana', nav: 'Semana' },
  { hash: 'adicionar', nav: 'Adicionar' },
  { hash: 'dia', nav: 'Dia' },
  { hash: 'mais', nav: 'Mais' },
];

async function watchCsp(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __violations: string[] };
    w.__violations = [];
    document.addEventListener('securitypolicyviolation', (e) => w.__violations.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
}

const cspViolations = (page: Page) => page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const { hash, nav } of SCREENS) {
  test(`tela ${nav}: título, sem rolagem horizontal, alvos de 44 px, axe e CSP`, async ({ page }) => {
    await watchCsp(page);
    await page.goto(`/#/${hash}`);

    await expect(page.getByRole('heading', { level: 1, name: nav })).toBeVisible();
    if (hash === 'adicionar') {
      // D-81: abre direto o formulário, fluxo sem a barra inferior
      await expect(page.getByRole('radio', { name: 'Compromisso fixo' })).toBeVisible();
      await expect(page.getByRole('navigation')).toBeHidden();
    } else {
      await expect(page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: nav })).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('[aria-current="page"]')).toHaveCount(1);
    }

    expect(await noHorizontalScroll(page)).toBe(true);
    for (const link of await page.getByRole('link').all()) {
      const box = await link.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }

    expect(await cspViolations(page)).toEqual([]);
    await page.screenshot({ path: `test-results/shots/${hash}.png` });
    await expectAccessible(page);

    // Reflow a 320 px (WCAG 1.4.10).
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await noHorizontalScroll(page)).toBe(true);
  });
}

test('barra inferior: ordem, navegação por toque, voltar do navegador e hash desconhecido', async ({ page }) => {
  await page.goto('/');
  const links = page.getByRole('navigation').getByRole('link');
  await expect(links).toHaveText(['Início', 'Semana', 'Adicionar', 'Dia', 'Mais']);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Início');

  for (const { hash, nav } of SCREENS) {
    await links.filter({ hasText: nav }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(nav);
    await expect(page).toHaveURL(new RegExp(`#/${hash}$`));
    await expect(page).toHaveTitle(`${nav} · RotinaFácil`);
    // o formulário esconde a barra; sai por "Cancelar", que volta à Semana
    if (hash === 'adicionar') await page.getByRole('link', { name: 'Cancelar' }).click();
  }
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dia');

  await page.goto('/#/nao-existe');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Início');
});

test('D-84: "Tarefas" é um item de "Mais", a rota continua e marca "Mais"; rótulos sem corte a 360 e 320 px', async ({ page }) => {
  await page.goto('/#/mais');
  await page.getByRole('main').getByRole('link', { name: 'Tarefas' }).click();
  await expect(page).toHaveURL(/#\/tarefas$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tarefas');
  const nav = page.getByRole('navigation', { name: 'Navegação principal' });
  await expect(nav.getByRole('link', { name: 'Mais' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[aria-current="page"]')).toHaveCount(1);
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);

  await page.goto('/#/inicio');
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 640 });
    for (const link of await nav.getByRole('link').all()) {
      const box = await link.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
      // o rótulo cabe na própria coluna
      expect(await link.locator('span').last().evaluate((el) => el.getBoundingClientRect().width <= el.parentElement!.getBoundingClientRect().width)).toBe(true);
    }
    await page.screenshot({ path: `test-results/shots/menu-${width}.png` });
  }

  // fonte mais larga que a desta máquina (no Linux do CI, "Adicionar" passava de 1/5 de 320 px)
  for (const link of await nav.getByRole('link').all()) await link.evaluate((el) => (el.style.fontSize = '1rem'));
  for (const link of await nav.getByRole('link').all()) {
    expect(await link.locator('span').last().evaluate((el) => el.getBoundingClientRect().width <= el.parentElement!.getBoundingClientRect().width)).toBe(true);
  }
  expect(await noHorizontalScroll(page)).toBe(true);
});

test('teclado: foco visível nos cinco destinos, na ordem visual, e Enter navega', async ({ page }) => {
  // o conteúdo fica inerte: os controles dele receberiam o primeiro Tab
  await page.goto('/#/tarefas');
  await page.getByRole('main').evaluate((el) => ((el as HTMLElement).inert = true));
  for (const { nav } of SCREENS) {
    await page.keyboard.press('Tab');
    const link = page.getByRole('navigation').getByRole('link', { name: nav });
    await expect(link).toBeFocused();
    await expect(link).toHaveCSS('outline-style', 'solid');
    await expect(link).toHaveCSS('outline-width', '3px');
  }
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mais');
});

test('coluna única de até 430 px centralizada e sem tema escuro (D-37)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.goto('/');
  const box = await page.locator('.app').boundingBox();
  expect(box?.width).toBe(430);
  expect(box?.x).toBeCloseTo((1024 - 430) / 2, 0);
  await expect(page.locator('.app')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('o helper de axe reprova uma violação de verdade', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.querySelector('main')?.append(document.createElement('img')));
  expect((await blockingViolations(page)).join()).toContain('image-alt');
});

// Controle: o servidor das molduras serve o app normalmente fora de um iframe.
test('fora de moldura, o app monta também na segunda porta', async ({ page }) => {
  await page.goto('http://127.0.0.1:4174/');
  await expect(page.getByRole('navigation')).toBeVisible();
});

for (const { nome, caminho, origem } of [
  { nome: 'mesma origem', caminho: '/moldura-mesma-origem.html', origem: 'http://127.0.0.1:4174' },
  { nome: 'outra origem', caminho: '/moldura-outra-origem.html', origem: 'http://127.0.0.1:4173' },
]) {
  test(`SEC-05: em iframe de ${nome} o app não monta a interface`, async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(`http://127.0.0.1:4174${caminho}`);
    await page.waitForLoadState('networkidle');

    const frame = page.frames().find((f) => f !== page.mainFrame());
    expect(frame?.url()).toBe(`${origem}/`);
    // A marca prova que o JavaScript rodou dentro da moldura e decidiu não montar.
    await expect(frame!.locator('html[data-framed="true"]')).toBeAttached();
    await expect(frame!.locator('#app > *')).toHaveCount(0);
    await expect(frame!.getByRole('link')).toHaveCount(0);
    expect(requests.filter((u) => !u.startsWith('http://127.0.0.1:417'))).toEqual([]);
  });
}

test('T-100: cada opção de "Mais" tem um ícone oculto do leitor de tela, com o texto mantido, também a 320 px', async ({ page }) => {
  const OPTIONS = ['Tarefas', 'Tipos de rotina', 'Meus itens', 'Configurações', 'Meu uso', 'Exportar e importar', 'Instalar no celular', 'Compartilhar o app', 'Rever o tutorial', 'Sobre'];
  await page.goto('/#/mais');
  const options = page.getByRole('main').locator('.btn.menu');
  await expect(options).toHaveText(OPTIONS);
  for (const name of OPTIONS) {
    // o nome acessível é só o texto: o ícone não entra
    const option = page.getByRole('main').getByRole(name === 'Rever o tutorial' ? 'button' : 'link', { name, exact: true });
    await expect(option.locator('svg.icon[aria-hidden="true"]')).toHaveCount(1);
  }
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 640 });
    expect(await noHorizontalScroll(page)).toBe(true);
    for (const option of await options.all()) {
      const box = (await option.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(48);
      expect(box.width).toBeGreaterThanOrEqual(48);
      expect((await option.locator('svg').boundingBox())!.width).toBeGreaterThan(0);
    }
    await expectAccessible(page);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({ path: 'test-results/shots/t100-mais.png' });
});
