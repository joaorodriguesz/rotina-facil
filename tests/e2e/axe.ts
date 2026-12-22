// Helper de acessibilidade (T-030, gate G8): use `expectAccessible(page)` em toda tela nova.
// O axe é avaliado pelo Playwright (protocolo do navegador): não entra no dist nem afrouxa a CSP.
import { expect, type Page } from '@playwright/test';
import axe from 'axe-core';

const BLOCKING = ['serious', 'critical'];

/** Violações `serious` e `critical` da página atual, resumidas para a mensagem de falha. */
export async function blockingViolations(page: Page): Promise<string[]> {
  await page.evaluate(axe.source);
  const results = await page.evaluate(() => (window as unknown as { axe: typeof axe }).axe.run(document));
  expect(results.passes.length, 'o axe não avaliou nada').toBeGreaterThan(0);
  return results.violations
    .filter((v) => BLOCKING.includes(v.impact ?? ''))
    .map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

export async function expectAccessible(page: Page): Promise<void> {
  expect(await blockingViolations(page)).toEqual([]);
}
