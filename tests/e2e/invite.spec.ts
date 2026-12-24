// T-101: convite para o piloto. O compartilhamento e a área de transferência são simulados; nada sai do aparelho.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from './axe';

const URL_PUBLICA = 'https://joaorodriguesz.github.io/rotina-facil/';
const TEXTO = [
  'RotinaFácil',
  'Organize a sua semana: cadastre compromissos e atividades, deixe o app montar os horários, ajuste do seu jeito e acompanhe o dia e as tarefas.',
  'App em teste (piloto).',
  'Os dados ficam só no aparelho de cada um.',
].join('\n');

type Mode = 'ok' | 'cancel' | 'fail' | 'none';

/** Troca `navigator.share` e a área de transferência por registros em `window`. */
async function open(page: Page, share: Mode, clipboard = true) {
  await page.addInitScript(
    ([share, clipboard]) => {
      const log = { shared: [] as unknown[], copied: [] as string[] };
      Object.assign(window, { inviteLog: log });
      const fake = async (data: unknown) => {
        log.shared.push(data);
        if (share === 'cancel') throw new DOMException('cancelado', 'AbortError');
        if (share === 'fail') throw new DOMException('negado', 'NotAllowedError');
      };
      Object.defineProperty(navigator, 'share', { configurable: true, value: share === 'none' ? undefined : fake });
      const writeText = async (text: string) => {
        if (!clipboard) throw new DOMException('negado', 'NotAllowedError');
        log.copied.push(text);
      };
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    },
    [share, clipboard] as const,
  );
  await page.goto('/#/mais');
  await page.getByRole('main').getByRole('link', { name: 'Compartilhar o app' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compartilhar o app');
  // passa a guarda de toque duplo (tap-guard.ts): o botão pode estar sob o ponto do último toque
  await page.waitForTimeout(600);
}

const log = (page: Page) =>
  page.evaluate(() => (window as unknown as { inviteLog: { shared: unknown[]; copied: string[] } }).inviteLog);
const send = (page: Page) => page.getByRole('button', { name: 'Enviar convite' }).click();

test('compartilha só o convite fixo, e só ao toque', async ({ page }) => {
  await open(page, 'ok');
  expect(await log(page)).toEqual({ shared: [], copied: [] });
  await send(page);
  await expect(page.getByRole('status')).toHaveText('Convite compartilhado.');
  expect(await log(page)).toEqual({ shared: [{ title: 'RotinaFácil', text: TEXTO, url: URL_PUBLICA }], copied: [] });
});

test('quem cancela não recebe cópia nem aviso', async ({ page }) => {
  await open(page, 'cancel');
  await send(page);
  await expect.poll(async () => (await log(page)).shared.length).toBe(1);
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect((await log(page)).copied).toEqual([]);
});

for (const mode of ['none', 'fail'] as const) {
  test(`${mode === 'none' ? 'sem compartilhamento no aparelho' : 'se o compartilhamento falha'}, copia o texto e avisa`, async ({ page }) => {
    await open(page, mode);
    await send(page);
    await expect(page.getByRole('status')).toHaveText('Convite copiado. Agora é só colar na conversa.');
    expect((await log(page)).copied).toEqual([`${TEXTO}\n${URL_PUBLICA}`]);
  });
}

test('sem conseguir copiar, pede para copiar o texto do cartão', async ({ page }) => {
  await open(page, 'none', false);
  await send(page);
  await expect(page.getByRole('alert')).toContainText('Selecione o texto do cartão');
});

test('cartão legível a 320 px, acessível, sem imagem e sem pedido a outra origem', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => !r.url().startsWith('http://127.0.0.1:4173') && outside.push(r.url()));
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, 'ok');
  const card = page.getByRole('article');
  for (const line of [...TEXTO.split('\n'), URL_PUBLICA]) await expect(card).toContainText(line);
  await expect(page.locator('main img')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);
  expect(outside).toEqual([]);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.screenshot({ path: 'test-results/shots/t101-convite.png' });
});
