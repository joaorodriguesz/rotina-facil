// T-068 (RF-20, RF-22, RN-70, RN-76; E-01): primeira execução e instalar no celular, a 320 px e com a rede cortada.
// O `beforeinstallprompt` é simulado: o navegador do teste não oferece instalação de verdade. Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

test.use({ viewport: { width: 320, height: 640 } });

const main = (page: Page) => page.getByRole('main');
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const installButton = (page: Page) => page.getByRole('button', { name: 'Instalar RotinaFácil' });
const invite = (page: Page) => main(page).getByRole('link', { name: 'Instalar no celular' });

async function check(page: Page, file: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  for (const target of await page.locator('main a, main button').all()) {
    const box = (await target.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/shots/${file}.png`, fullPage: true });
}

let requests: string[];
let problems: string[];

test.beforeEach(async ({ page, context }) => {
  requests = [];
  problems = [];
  await page.clock.setFixedTime('2026-12-22T14:20:00');
  // um pedido verdadeiro do navegador, se houver, não chega ao app: o teste controla o convite
  await page.addInitScript(() => {
    window.addEventListener('beforeinstallprompt', (e) => e.isTrusted && e.stopImmediatePropagation());
  });
  page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  page.on('request', (r) => requests.push(r.url()));
});

test.afterEach(() => {
  expect(requests, 'nenhuma requisição depois de carregar').toEqual([]);
  expect(problems).toEqual([]);
});

test('sem dados: atalho para o formulário e "só neste aparelho"; o primeiro cadastro leva à semana', async ({ page }) => {
  await expect(main(page)).toContainText('Seus dados ficam só neste aparelho.');
  await expect(invite(page)).toBeVisible();
  await expect(main(page)).not.toContainText('iPhone');
  await expect(main(page).getByRole('textbox')).toHaveCount(0);
  await check(page, 't068-inicio-vazio');

  await main(page).getByRole('link', { name: 'Adicionar' }).press('Enter');
  await page.getByRole('textbox', { name: 'Nome' }).fill('Curso');
  await page.getByRole('group', { name: 'Dias' }).getByRole('checkbox', { name: 'Ter' }).press('Space');
  await page.getByLabel('Início').fill('19:00');
  await page.getByLabel('Fim').fill('20:00');
  await page.getByRole('button', { name: 'Salvar', exact: true }).press('Enter');
  await expect(title(page)).toHaveText('Semana');
  await expect(main(page).getByRole('status').filter({ hasText: 'Salvo.' })).toHaveText('Salvo.');

  await page.getByRole('navigation').getByRole('link', { name: 'Início', exact: true }).press('Enter');
  await expect(main(page).locator('.day-card')).toContainText('Curso');
  await expect(invite(page)).toHaveCount(0);
});

test('primeira atividade a encaixar: a Semana confirma que salvou e diz o próximo passo', async ({ page }) => {
  await main(page).getByRole('link', { name: 'Adicionar' }).press('Enter');
  await page.getByText('Atividade a encaixar', { exact: true }).click();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Academia');
  await page.getByLabel('Duração de cada vez').selectOption('60');
  await page.getByLabel('Vezes por semana').selectOption('2');
  await page.getByRole('button', { name: 'Salvar', exact: true }).press('Enter');
  await expect(title(page)).toHaveText('Semana');
  const saved = main(page).getByText('Salvo. Toque em Montar semana para encaixar Academia.');
  await expect(saved).toBeVisible();
  await check(page, 't068-semana-salvo');

  await page.getByRole('button', { name: 'Montar semana' }).press('Enter');
  await expect(page.locator('.blk.session')).toHaveCount(2);
  await expect(saved).toHaveCount(0);
});

test('com item cadastrado e nada hoje, o convite não aparece', async ({ page }) => {
  await main(page).getByRole('link', { name: 'Adicionar' }).press('Enter');
  await page.getByRole('textbox', { name: 'Nome' }).fill('Curso');
  await page.getByRole('group', { name: 'Dias' }).getByRole('checkbox', { name: 'Qua' }).press('Space');
  await page.getByLabel('Início').fill('19:00');
  await page.getByLabel('Fim').fill('20:00');
  await page.getByRole('button', { name: 'Salvar', exact: true }).press('Enter');
  await expect(title(page)).toHaveText('Semana');

  await page.getByRole('navigation').getByRole('link', { name: 'Início', exact: true }).press('Enter');
  await expect(main(page)).toContainText('Nada marcado para hoje');
  // "Mais" e volta: dá tempo de a leitura dos itens terminar antes de afirmar a ausência
  await page.getByRole('navigation').getByRole('link', { name: 'Mais', exact: true }).press('Enter');
  await page.getByRole('navigation').getByRole('link', { name: 'Início', exact: true }).press('Enter');
  await expect(main(page)).toContainText('Nada marcado para hoje');
  await expect(invite(page)).toHaveCount(0);
  await expect(main(page)).not.toContainText('só neste aparelho');
});

test('Android: sem a oferta só a instrução; com ela, o botão só pede ao toque', async ({ page }) => {
  await invite(page).press('Enter');
  await expect(title(page)).toHaveText('Instalar no celular');
  await expect(main(page)).toContainText('menu do navegador');
  await expect(installButton(page)).toHaveCount(0);
  await expect(main(page)).not.toContainText('Safari');
  await check(page, 't068-android-menu');

  const calls = () => page.evaluate(() => Number(document.body.dataset.prompts ?? 0));
  await page.evaluate(() => {
    const offer = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(offer, {
      prompt: () => {
        document.body.dataset.prompts = String(Number(document.body.dataset.prompts ?? 0) + 1);
        return Promise.resolve();
      },
    });
    window.dispatchEvent(offer);
  });
  await expect(installButton(page)).toBeEnabled();
  expect(await calls()).toBe(0);
  await check(page, 't068-android-botao');
  await installButton(page).press('Enter');
  await expect(installButton(page)).toHaveCount(0);
  expect(await calls()).toBe(1);

  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(main(page)).toContainText('O app já está instalado neste aparelho.');
  await expect(installButton(page)).toHaveCount(0);
  await main(page).getByRole('link', { name: 'Voltar' }).press('Enter');
  await expect(title(page)).toHaveText('Início');
  await expect(invite(page)).toHaveCount(0);
});

test('"Mais" leva à tela de instalar', async ({ page }) => {
  await page.getByRole('navigation').getByRole('link', { name: 'Mais', exact: true }).press('Enter');
  await page.waitForTimeout(600); // guarda de toque duplo (tap-guard.ts)
  await main(page).getByRole('link', { name: 'Instalar no celular' }).press('Enter');
  await expect(title(page)).toHaveText('Instalar no celular');
});

test.describe('iPhone (simulado pelo user agent)', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' });

  test('convite e instruções: instalar antes de cadastrar, exportar antes de instalar', async ({ page }) => {
    await expect(main(page)).toContainText('instale antes de cadastrar a rotina');
    await expect(main(page)).toContainText('exporte antes de instalar');
    const warning = (await main(page).locator('.warn').boundingBox())!;
    const add = (await main(page).getByRole('link', { name: 'Adicionar' }).boundingBox())!;
    expect(warning.y + warning.height).toBeLessThanOrEqual(add.y);
    await check(page, 't068-iphone-inicio');
    await invite(page).press('Enter');
    await expect(main(page)).toContainText('Instale antes de cadastrar a rotina.');
    await expect(main(page)).toContainText('exporte antes de instalar');
    await expect(main(page)).toContainText('Adicionar à Tela de Início');
    await expect(main(page)).toContainText('Ainda não testamos o app em um iPhone');
    await expect(main(page)).toContainText('pode abrir e funcionar sem internet; isso ainda não foi testado no iPhone');
    await expect(main(page)).not.toContainText('o app abre e funciona sem internet');
    await expect(installButton(page)).toHaveCount(0);
    await check(page, 't068-iphone');
    await main(page).getByRole('link', { name: 'Exportar meus dados' }).press('Enter');
    await expect(title(page)).toHaveText('Exportar e importar');
  });
});
