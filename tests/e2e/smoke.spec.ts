// T-007: fumaça a 360 px com a CSP ativa (SEC-01..05, SEC-04, SEC-30). Requer `npm run build` antes.
import { test, expect } from '@playwright/test';

test('carrega sem violação de CSP, só com requisições de mesma origem, sem cookie nem telemetria', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:4173').origin;
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));

  await page.addInitScript(() => {
    const w = window as unknown as { __violations: string[] };
    w.__violations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      w.__violations.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });

  await page.goto('/');
  await page.waitForLoadState('networkidle');

  // A CSP da meta chegou ao documento carregado.
  const csp = await page.locator('head > meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(await page.evaluate(() => document.head.firstElementChild?.getAttribute('http-equiv'))).toBe('Content-Security-Policy');

  // O app montou o contêiner e o JS rodou sem bloqueio.
  await expect(page.locator('#app')).toBeAttached();
  const violations = await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);
  expect(violations).toEqual([]);

  // Requisições registradas (aparecem no relatório) e todas de mesma origem.
  test.info().annotations.push({ type: 'requisições', description: requests.join('\n') });
  console.log(`requisições (${requests.length}):\n${requests.join('\n')}`);
  expect(requests.length).toBeGreaterThan(0);
  const externas = requests.filter((u) => new URL(u).origin !== origin);
  expect(externas, `requisições externas: ${externas.join(', ')}`).toEqual([]);

  // Sem cookie (SEC-30).
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => document.cookie)).toBe('');
});
