// T-063 (RF-19, RF-20, RF-24, SEC-12, SEC-13): com o service worker no controle e o servidor desligado DE VERDADE,
// o lembrete de exportar, exportar e "apagar todos os meus dados" funcionam, e apagar não quebra a abertura sem
// rede. Relógio do navegador fixo; dados fictícios. Não é o app instalado numa janela própria: é o mesmo pacote,
// service worker e armazenamento, numa aba do Chromium.
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { cached, openControlled, test } from './pwa';

test.use({ serviceWorkers: 'allow' });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const reminder = (page: Page) => page.getByRole('region', { name: 'Lembrete de exportar' });
const item = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

/** Instala o service worker, pula o tutorial e desliga o servidor: daqui em diante tudo é sem rede. */
async function openOffline(app: BrowserContext, server: { app: string; stop: () => Promise<unknown> }) {
  await app.clock.setFixedTime('2026-12-01T12:00:00');
  const page = await app.newPage();
  const problems: string[] = [];
  // no contexto, e não na página: a janela aberta depois também é vigiada (console, CSP e exceções)
  app.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && problems.push(m.text()));
  app.on('weberror', (e) => problems.push(e.error().message));
  await openControlled(page, server.app);
  // por teclado em todo o teste: não depende da guarda de toque duplo
  await page.getByRole('dialog').getByRole('button', { name: 'Pular' }).press('Enter');
  const before = await cached(page);
  await server.stop();
  // prova de que o servidor caiu: o que não está no pré-cache falha
  expect(await page.evaluate(() => fetch('./manifest.webmanifest?x=1').then(() => 'respondeu', () => 'falhou'))).toBe(
    'falhou',
  );
  problems.length = 0; // o erro desse pedido é esperado
  return { page, before, problems };
}

/** Recarrega de verdade (trocar só o `#` não recarrega): quem entrega o app é o service worker. */
async function reopen(page: Page, url: string) {
  await page.goto(url);
  await page.reload();
  await expect(page.getByRole('navigation')).toBeVisible();
}

async function addFixed(page: Page, app: string, name: string) {
  await page.goto(`${app}#/novo`);
  await page.getByRole('textbox', { name: 'Nome' }).fill(name);
  await page.getByRole('group', { name: 'Dias' }).getByText('Seg', { exact: true }).click();
  await page.getByLabel('Início').fill('09:00');
  await page.getByLabel('Fim').fill('10:00');
  await button(page, 'Salvar').press('Enter');
  await expect(item(page, name)).toBeVisible();
}

/** Baixa pela tela 16 e devolve o conteúdo. */
async function download(page: Page): Promise<string> {
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Baixar arquivo').press('Enter')]);
  expect(file.suggestedFilename()).toMatch(/^rotinafacil-2026-12-\d\d\.json$/);
  const chunks: Uint8Array[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk as Uint8Array);
  const decoder = new TextDecoder();
  return chunks.map((c) => decoder.decode(c, { stream: true })).join('') + decoder.decode();
}

/** O service worker continua o mesmo, sem versão à espera, e o cache não mudou (nada da pessoa entrou nele). */
async function expectSameWorker(page: Page, before: Record<string, string[]>) {
  expect(await cached(page)).toEqual(before);
  expect(
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return [navigator.serviceWorker.controller !== null, registration?.active?.state, registration?.waiting ?? null];
    }),
  ).toEqual([true, 'activated', null]);
}

test('sem rede: o lembrete aparece, adia, leva a exportar e some depois do download', async ({ app, server }) => {
  const { page, before, problems } = await openOffline(app, server);
  await addFixed(page, server.app, 'Curso');

  await page.clock.setFixedTime('2026-12-15T12:00:00');
  await reopen(page, `${server.app}#/inicio`);
  await expect(reminder(page)).toContainText('Você ainda não exportou seus dados');
  await button(page, 'Depois').press('Enter');
  await expect(page.getByText('Certo. Lembro de novo em 3 dias.')).toBeVisible();

  await page.clock.setFixedTime('2026-12-18T12:00:00');
  await reopen(page, `${server.app}#/inicio`);
  await reminder(page).getByRole('link', { name: 'Exportar agora' }).press('Enter');
  expect(await download(page)).toContain('Curso');
  await expect(page.getByText('Última exportação: hoje.')).toBeVisible();

  // a data da exportação ficou gravada: continua sem lembrete depois de reabrir
  await reopen(page, `${server.app}#/inicio`);
  await expect(page.getByRole('link', { name: 'Ver o dia' })).toBeVisible();
  await expect(reminder(page)).toHaveCount(0);

  await expectSameWorker(page, before);
  expect(problems).toEqual([]);
});

test('sem rede: exportar, apagar tudo, reabrir o app vazio e importar de volta', async ({ app, server }) => {
  const { page, before, problems } = await openOffline(app, server);
  await addFixed(page, server.app, 'Curso');
  await page.goto(`${server.app}#/exportar`);
  const exported = await download(page);
  expect(exported).toContain('Curso');

  await page.goto(`${server.app}#/apagar`);
  await page.getByRole('textbox', { name: 'Para confirmar, digite APAGAR' }).fill('APAGAR');
  await button(page, 'Apagar tudo').press('Enter');
  // o app se recarrega sozinho, sem rede, como na primeira abertura
  await page.getByRole('dialog').getByRole('button', { name: 'Pular' }).press('Enter');
  await expect(page.getByText('Tudo foi apagado deste aparelho.')).toBeVisible();
  await expectSameWorker(page, before);

  // janela nova, pelos dois endereços do app: abre e não sobrou o item
  const next = await app.newPage();
  await page.close();
  for (const url of [server.app, `${server.app}index.html`]) {
    await next.goto(url);
    await expect(next.getByRole('navigation')).toBeVisible();
  }
  await next.goto(`${server.app}#/itens`);
  await expect(next.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(item(next, 'Curso')).toHaveCount(0);

  // o app vazio continua utilizável sem rede: o arquivo baixado volta
  await next.goto(`${server.app}#/exportar`);
  await next.locator('input[type=file]').evaluate((el: HTMLInputElement, content) => {
    const data = new DataTransfer();
    data.items.add(new File([content], 'exportado.json'));
    el.files = data.files;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, exported);
  await button(next, 'Substituir tudo').press('Enter');
  await expect(next.getByText('Dados substituídos.')).toBeVisible();
  await reopen(next, `${server.app}#/itens`);
  await expect(item(next, 'Curso')).toBeVisible();

  await expectSameWorker(next, before);
  expect(problems).toEqual([]);
});
