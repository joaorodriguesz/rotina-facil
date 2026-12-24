// T-058 (RF-19, RN-62, RN-70, SEC-34, SEC-35): tela 16, com o download real do pacote (CSP estrita). Dados fictícios.
import { test, expect, type Page } from '@playwright/test';
import { expectAccessible } from './axe';
import { markSeen, SEEN } from './seen';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const item = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const fileInput = (page: Page) => page.locator('input[type="file"]');
const content = (text: string) => text.replace(/^ {2}"(exportedAt|appVersion)": .*$/gm, '');

/** Passa a guarda de toque duplo (tap-guard.ts): os botões podem estar sob o ponto do último toque. */
const settle = (page: Page) => page.waitForTimeout(600);

async function addFixed(page: Page, title: string, day = 'Seg') {
  await page.goto('/#/novo');
  await page.getByRole('textbox', { name: 'Nome' }).fill(title);
  await page.getByRole('group', { name: 'Dias' }).getByText(day, { exact: true }).click();
  await page.getByLabel('Início').fill('09:00');
  await page.getByLabel('Fim').fill('10:00');
  await button(page, 'Salvar').click();
  await expect(item(page, title)).toBeVisible();
}

async function download(page: Page): Promise<{ name: string; text: string }> {
  await page.goto('/#/exportar');
  await settle(page);
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Baixar arquivo').click()]);
  const chunks: Uint8Array[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk as Uint8Array);
  const decoder = new TextDecoder();
  const text = chunks.map((c) => decoder.decode(c, { stream: true })).join('') + decoder.decode();
  return { name: file.suggestedFilename(), text };
}

const choose = (page: Page, name: string, text: string) =>
  fileInput(page).evaluate(
    (input: HTMLInputElement, file) => {
      const data = new DataTransfer();
      data.items.add(new File([file.text], file.name));
      input.files = data.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    { name, text },
  );

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('baixar, importar em aparelho vazio e conferir os dados; a outra aba é avisada', async ({ page, browser, baseURL }) => {
  await addFixed(page, 'Curso');
  const file = await download(page);
  expect(file.name).toMatch(/^rotinafacil-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(page.getByRole('status')).toContainText(file.name);
  await expect(page.getByText('Última exportação: hoje.')).toBeVisible();

  // aparelho novo (nada gravado), com duas abas
  const other = await browser.newContext({ baseURL: baseURL!, viewport: { width: 320, height: 640 } });
  await markSeen(other);
  const problems: string[] = [];
  const target = await other.newPage();
  target.on('pageerror', (e) => problems.push(e.message));
  const outside: string[] = [];
  target.on('request', (r) => r.url().startsWith(baseURL!) || r.url().startsWith('blob:') || outside.push(r.url()));
  await target.goto('/#/exportar');
  await expect(button(target, 'Baixar arquivo')).toBeVisible();
  const reader = await other.newPage();
  await reader.goto('/#/itens');
  await expect(reader.getByText('Aberto em outra aba')).toBeVisible();

  await choose(target, file.name, file.text);
  await expect(target.getByText('Compromissos fixos: 1')).toBeVisible();
  await expect(target.getByText('Tipos de rotina: 5')).toBeVisible();
  await expect(button(target, 'Cancelar')).toBeFocused();
  expect(await noHorizontalScroll(target)).toBe(true);
  await expectAccessible(target);
  await target.screenshot({ path: 'test-results/shots/exportar-resumo-320.png', fullPage: true });
  await settle(target);
  await button(target, 'Substituir tudo').click();

  await expect(target.getByText('Dados substituídos.')).toBeVisible();
  await expect(target.getByRole('heading', { level: 1 })).toHaveText('Semana');
  await expect(reader.getByText('Os dados mudaram na outra aba.')).toBeVisible();
  await target.goto('/#/itens');
  await expect(item(target, 'Curso')).toBeVisible();
  expect(content((await download(target)).text)).toBe(content(file.text));
  expect(outside).toEqual([]);
  expect(problems).toEqual([]);
  await other.close();
});

test('o arquivo baixado substitui o que veio depois; "Cancelar" não muda nada', async ({ page }) => {
  await addFixed(page, 'Curso');
  const file = await download(page);
  await addFixed(page, 'Extra', 'Ter');
  await page.goto('/#/exportar');

  await choose(page, file.name, file.text);
  await button(page, 'Cancelar').click();
  await expect(button(page, 'Substituir tudo')).toHaveCount(0);
  await page.goto('/#/itens');
  await expect(item(page, 'Extra')).toBeVisible();

  await page.goto('/#/exportar');
  await choose(page, file.name, file.text);
  await settle(page);
  await button(page, 'Substituir tudo').click();
  await expect(page.getByText('Dados substituídos.')).toBeVisible();
  await page.goto('/#/itens');
  await expect(item(page, 'Curso')).toBeVisible();
  await expect(item(page, 'Extra')).toHaveCount(0);
});

test('arquivo inválido mostra o erro e não muda nada', async ({ page }) => {
  await addFixed(page, 'Curso');
  const before = await download(page);

  await choose(page, 'nota.json', 'oi');
  await expect(page.getByRole('alert')).toContainText('Arquivo inválido. Nada foi alterado.');
  await expect(page.getByRole('alert')).toContainText('O arquivo não é um backup legível.');
  await expect(button(page, 'Substituir tudo')).toHaveCount(0);

  const broken = before.text.replace('"Curso"', '12');
  expect(broken).not.toBe(before.text);
  await choose(page, 'quebrado.json', broken);
  await expect(page.getByRole('alert')).toContainText('Campo: data.fixed[0].title');
  await expectAccessible(page);
  expect(content((await download(page)).text)).toBe(content(before.text));
});

test('a tela não age sozinha; aviso à vista antes dos botões; copiar e compartilhar só por toque', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { sent: string[] };
    w.sent = [];
    navigator.clipboard.writeText = async (text) => void w.sent.push(`copy ${text.length > 0}`);
    navigator.canShare = () => true;
    navigator.share = async (data) => void w.sent.push(`share ${data?.files?.[0]?.name}`);
  });
  const sent = () => page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  let downloads = 0;
  page.on('download', () => (downloads += 1));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/#/mais');
  await page.getByRole('main').getByRole('link', { name: 'Exportar e importar' }).click();
  await expect(page.getByText('O arquivo é texto claro, sem senha')).toBeVisible();
  await expect(button(page, 'Copiar o texto')).toBeVisible();
  await expect(page.getByText('Você ainda não exportou.')).toBeVisible();
  expect(await sent()).toEqual([]);
  expect(downloads).toBe(0);
  expect(await noHorizontalScroll(page)).toBe(true);
  await expectAccessible(page);
  await page.screenshot({ path: 'test-results/shots/exportar-320.png', fullPage: true });

  await settle(page);
  await button(page, 'Copiar o texto').click();
  await expect(page.getByRole('status')).toContainText('Texto copiado.');
  await button(page, 'Compartilhar').click();
  await expect(page.getByRole('status')).toContainText('Arquivo compartilhado.');
  expect(await sent()).toEqual(['copy true', expect.stringMatching(/^share rotinafacil-.*\.txt$/)]);
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(SEEN.map((mark) => mark.name).sort());
});

// O foco em "Cancelar" não pode chegar depois da prévia: quem já estivesse em "Substituir tudo" o perderia e o
// Enter cancelaria em silêncio. O observador roda antes de qualquer tarefa ou quadro seguinte à montagem.
test('a prévia já aparece com "Cancelar" em foco, sem roubar o foco depois', async ({ page }) => {
  await page.goto('/#/exportar');
  await page.evaluate(() => {
    new MutationObserver((_, observer) => {
      if (![...document.querySelectorAll('button')].some((b) => b.textContent === 'Substituir tudo')) return;
      observer.disconnect();
      document.body.dataset.focusAtPreview = document.activeElement?.textContent ?? '';
    }).observe(document.body, { childList: true, subtree: true });
  });
  await fileInput(page).setInputFiles('tests/fixtures/export-v1.json');
  await expect(page.locator('body')).toHaveAttribute('data-focus-at-preview', 'Cancelar');
});
