// T-084, T-102: "Sobre e privacidade" em Mais > Sobre (D-52, SEC-33, D-40). Trechos obrigatórios, sem voz (D-81).
import { expect, test } from '@playwright/test';
import { expectAccessible } from './axe';

const REQUIRED = [
  'pessoal e experimental',
  'fica só neste aparelho',
  'GitHub',
  'endereço IP',
  'Os dados guardados no app não são cifrados',
  'O arquivo exportado, o texto copiado e o arquivo baixado na tela de recuperação também não são cifrados',
  'pode ser sensível',
  'Android (Chrome)',
  'iPhone (Safari)',
  'No iPhone, isso ainda não foi testado',
];

test('SEC-33: texto de privacidade, instalação e crédito dos ícones em Mais > Sobre, legível a 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/#/mais');
  await expect(page.getByRole('main')).not.toContainText('Sobre e privacidade');
  await page.getByRole('main').getByRole('link', { name: 'Sobre', exact: true }).click();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Mais' })).toHaveAttribute('aria-current', 'page');
  const main = page.getByRole('main');
  const about = main.getByRole('region', { name: 'Sobre e privacidade' });
  for (const text of REQUIRED) await expect(about).toContainText(text);
  await expect(about).not.toContainText(/\bvoz\b|microfone/i);

  await expect(main).toContainText('Ícones: Font Awesome Free, CC BY 4.0');
  await expect(main).toContainText('creativecommons.org/licenses/by/4.0');
  await expect(main).toContainText('Criado por RotinaFácil Corp');
  await expect(main.getByRole('link', { name: 'Termos de uso e privacidade' })).toBeVisible();

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectAccessible(page);

  const link = about.getByRole('link', { name: 'Ver como instalar' });
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // guarda de toque: clique logo após a troca de tela é ignorado
  await page.waitForTimeout(600);
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Instalar no celular');
});
