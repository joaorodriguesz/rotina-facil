// Marcas de um aparelho que já aceitou os termos (T-102) e já viu o tutorial (T-096). O fluxo de primeira abertura é
// testado em terms.spec.ts e tutorial.spec.ts.
import type { BrowserContext, Page } from '@playwright/test';

export const TERMS_ACCEPTED = { name: 'rf-terms-accepted', value: '{"version":"1","at":"2026-12-01T12:00:00.000Z"}' };
export const SEEN = [{ name: 'rf-tutorial-seen', value: '1' }, TERMS_ACCEPTED];

/** Grava as marcas a cada carregamento, antes do app. */
export const markSeen = (target: BrowserContext | Page) =>
  target.addInitScript((marks) => marks.forEach((m) => localStorage.setItem(m.name, m.value)), SEEN);
