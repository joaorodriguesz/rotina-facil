// T-085 (G8, D-56, E-10; SEC-04, SEC-30, SEC-32): percurso de todas as telas entregues com axe, CSP, rede e permissões.
// Lista das 24 telas em docs/quality/ACCESSIBILITY.md. O iframe de SEC-05 está em shell.spec.ts. Dados fictícios.
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const ORIGIN = 'http://127.0.0.1:4173';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page: Page) => page.getByRole('dialog');
const heading = (page: Page) => page.getByRole('heading', { level: 1 });

interface Watch {
  problems: string[];
  foreign: string[];
  asked: string[];
}

/** Escuta, em toda página do contexto: violação de CSP e erro de console, outra origem e pedido de permissão. */
async function watch(context: BrowserContext): Promise<Watch> {
  const seen: Watch = { problems: [], foreign: [], asked: [] };
  await context.exposeFunction('__asked', (what: string) => void seen.asked.push(what));
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`));
    const asked = (window as unknown as { __asked: (what: string) => void }).__asked;
    const spy = (host: object | undefined, name: string) => {
      const original = (host as Record<string, unknown> | undefined)?.[name];
      if (typeof original !== 'function') return;
      Object.defineProperty(host, name, {
        configurable: true,
        value: function (this: unknown, ...args: unknown[]) {
          asked(name);
          return (original as (...a: unknown[]) => unknown).apply(this, args);
        },
      });
    };
    spy(window.Notification, 'requestPermission');
    spy(navigator.storage, 'persist');
    spy(navigator.mediaDevices, 'getUserMedia');
    spy(navigator.geolocation, 'getCurrentPosition');
    spy(navigator.geolocation, 'watchPosition');
    spy((window as unknown as { webkitSpeechRecognition?: { prototype: object } }).webkitSpeechRecognition?.prototype, 'start');
  });
  context.on('request', (r) => {
    if (new URL(r.url()).origin !== ORIGIN) seen.foreign.push(r.url());
  });
  context.on('console', (m) => {
    if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) seen.problems.push(m.text());
  });
  context.on('weberror', (e) => seen.problems.push(e.error().message));
  return seen;
}

async function clean(context: BrowserContext, seen: Watch) {
  expect(seen.problems, 'sem securitypolicyviolation nem erro de console').toEqual([]);
  expect(seen.foreign, 'nenhuma requisição de outra origem').toEqual([]);
  expect(await context.cookies()).toEqual([]);
}

/** Axe na tela atual, sem rolagem horizontal. */
async function check(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
}

/** Troca de tela pela rota e espera o título dela. */
async function go(page: Page, hash: string, title: string) {
  await page.evaluate((h) => void (location.hash = `#/${h}`), hash);
  await expect(heading(page)).toHaveText(title);
}

/** Espera a guarda de toque duplo (500 ms) depois da troca de tela, como uma pessoa. */
const settle = (page: Page) => page.waitForTimeout(600);

async function start(page: Page, hash: string) {
  await page.goto(`/#/${hash}`);
  await page.waitForFunction(() => window.history.state !== null);
}

test.describe('primeira abertura', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('termos e tutorial (tela 01, D-81): axe em cada passo, nenhuma permissão pedida', async ({ page, context }) => {
    const seen = await watch(context);
    await start(page, 'inicio');
    await expect(heading(page)).toHaveText('Termos de uso e privacidade');
    await check(page);
    await settle(page);
    await button(page, 'Aceito os termos').click();
    await expect(dialog(page)).toBeVisible();

    const next = button(page, 'Próximo');
    let steps = 1;
    await check(page);
    while (await next.isVisible()) {
      const title = await dialog(page).getByRole('heading', { level: 2 }).textContent();
      await next.click();
      await expect(dialog(page).getByRole('heading', { level: 2 })).not.toHaveText(title!);
      await check(page);
      steps += 1;
    }
    expect(steps).toBeGreaterThanOrEqual(10);
    expect(seen.asked, 'nenhuma permissão na abertura').toEqual([]);
    await clean(context, seen);
  });
});

test('abrir o app em cada rota não pede permissão nenhuma (SEC-32)', async ({ page, context }) => {
  const seen = await watch(context);
  const routes = ['inicio', 'semana', 'dia', 'adicionar', 'tarefas', 'mais', 'itens', 'tipos', 'config', 'uso', 'exportar', 'apagar', 'instalar', 'convidar', 'sobre'];
  for (const route of routes) {
    await start(page, route);
    // recarregar é abrir o app nesta rota
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(heading(page)).toBeVisible();
  }
  expect(seen.asked).toEqual([]);
  await clean(context, seen);
});

test('E-10: percurso das telas entregues, com axe, sem violação de CSP e sem outra origem', async ({ page, context }) => {
  test.setTimeout(120_000);
  const seen = await watch(context);
  await page.clock.setFixedTime('2026-12-22T08:00:00');
  await start(page, 'inicio');
  await expect(heading(page)).toHaveText('Início');
  await expect(page.locator('.home-empty')).toBeVisible();
  await check(page); // Início vazio

  // telas vazias (19: estado vazio)
  await go(page, 'semana', 'Semana');
  await check(page);
  await go(page, 'tarefas', 'Tarefas');
  await check(page);
  await go(page, 'itens', 'Meus itens');
  await check(page);
  await go(page, 'nao-coube', 'Não coube');
  await check(page);

  // 12: cadastro manual, com os erros por campo
  await go(page, 'adicionar', 'Adicionar');
  await check(page);
  await settle(page);
  await button(page, 'Salvar').click();
  await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible();
  await check(page);
  await go(page, 'novo', 'Novo item');
  await check(page);

  // semente do percurso, pela rota escondida de texto (D-81)
  await go(page, 'texto', 'Adicionar');
  await page.getByRole('textbox', { name: 'Sua rotina com as suas palavras' }).fill('trabalho de segunda a sexta, 9h às 18h; academia 1h, 7 vezes por semana, só à noite');
  await settle(page);
  await button(page, 'Entender').click();
  await settle(page);
  await button(page, 'Confirmar 2 itens').click();
  await expect(page.getByText('2 itens salvos.')).toBeVisible();

  // 13: tarefas
  await go(page, 'tarefas', 'Tarefas');
  await page.getByRole('textbox').first().fill('Comprar pão');
  await page.getByRole('textbox').first().press('Enter');
  await expect(page.getByRole('checkbox').first()).toBeVisible();
  await check(page);

  // 07, 09, 10, 11: semana
  await go(page, 'semana', 'Semana');
  await settle(page);
  await button(page, 'Montar semana').click();
  await expect(page.getByRole('status').filter({ hasText: 'Semana montada.' })).toBeVisible();
  await check(page);
  await settle(page);
  await button(page, 'Opções da semana').click();
  await expect(dialog(page)).toBeVisible();
  await check(page);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);

  const gym = page.getByRole('button', { name: /^academia, .*sessão/ }).first();
  for (const action of [/^Mover: /, /^Remover: /]) {
    await settle(page);
    await gym.click();
    await expect(dialog(page)).toBeVisible();
    await check(page); // detalhes do bloco
    await settle(page);
    await dialog(page).getByRole('button', { name: action }).first().click();
    await expect(dialog(page).getByRole('button', { name: action })).toHaveCount(0);
    await check(page); // 10 ajuste; 11 remover
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
  }
  await settle(page);
  await button(page, 'Aceitar semana').click();
  await expect(page.getByRole('status').filter({ hasText: 'Semana aceita.' })).toBeVisible();
  await check(page);
  await go(page, 'nao-coube', 'Não coube');
  await expect(page.getByText(/de 7 couberam/)).toBeVisible();
  await check(page);

  // 14 e 21: tipos e subrotina
  await go(page, 'tipos', 'Tipos');
  await expect(page.getByText('Trabalho', { exact: true })).toBeVisible();
  await check(page);
  await settle(page);
  await page.getByRole('link', { name: 'Novo tipo' }).click();
  await expect(heading(page)).toHaveText('Novo tipo');
  await check(page);
  await go(page, 'tipos', 'Tipos');
  await settle(page);
  await page.getByRole('link').filter({ has: page.getByText('Trabalho', { exact: true }) }).click();
  const newItem = page.getByRole('textbox', { name: 'Novo item' });
  await expect(newItem).toBeVisible();
  await check(page); // subrotina vazia
  await newItem.fill('Enviar o relatório');
  await newItem.press('Enter');
  await expect(page.getByRole('checkbox', { name: 'Enviar o relatório' })).toBeVisible();
  await check(page);
  await settle(page);
  await button(page, 'Editar').click();
  await expect(button(page, /^Apagar/).first()).toBeVisible();
  await check(page);

  // 23: faixa do lembrete, 08 Dia, Início cheio
  await page.clock.setFixedTime('2026-12-22T09:30:00');
  await go(page, 'inicio', 'Início');
  await expect(page.getByRole('region', { name: 'Lembrete da subrotina' })).toBeVisible();
  await check(page);
  await go(page, 'dia', 'Dia');
  await expect(page.getByRole('button', { name: /^trabalho/i }).first()).toBeVisible();
  await check(page);
  await settle(page);
  await page.getByRole('button', { name: /^trabalho/i }).first().click();
  await expect(dialog(page).getByRole('checkbox', { name: 'Enviar o relatório' })).toBeVisible();
  await check(page);
  await page.keyboard.press('Escape');

  // 12: editar item
  await go(page, 'itens', 'Meus itens');
  await expect(page.getByRole('heading', { name: 'trabalho' })).toBeVisible();
  await check(page);
  await settle(page);
  await page.getByRole('button', { name: /^Editar/ }).or(page.getByRole('link', { name: /^Editar/ })).first().click();
  await expect(heading(page)).toHaveText('Editar item');
  await expect(page.getByRole('textbox', { name: 'Nome' })).not.toHaveValue('');
  await check(page);

  // 02, 15, 16, 18, 20, 24 e as demais telas de "Mais"
  for (const [hash, title] of [
    ['mais', 'Mais'],
    ['config', 'Configurações'],
    ['exportar', 'Exportar e importar'],
    ['uso', 'Meu uso'],
    ['instalar', 'Instalar no celular'],
    ['convidar', 'Compartilhar o app'],
    ['sobre', 'Sobre'],
    ['termos', 'Termos de uso e privacidade'],
    ['apagar', 'Apagar todos os meus dados'],
  ] as const) {
    await go(page, hash, title);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('main')).not.toBeEmpty();
    await check(page);
  }

  // 19: segunda aba, só leitura
  const second = await context.newPage();
  await start(second, 'tarefas');
  await expect(second.getByText(/outra (aba|janela)/i).first()).toBeVisible();
  await check(second);
  await second.close();

  // 17: lembrete de exportar, 14 dias depois
  await page.clock.setFixedTime('2027-01-05T12:00:00');
  await go(page, 'inicio', 'Início');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Lembrete de exportar' })).toBeVisible();
  await check(page);

  // o `persist` visto prova que o espião funciona; nenhum outro pedido
  expect([...new Set(seen.asked)], 'só o persist() depois de gravar').toEqual(['persist']);
  await clean(context, seen);
});
