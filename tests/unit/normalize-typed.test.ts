// M5 da T-055 (SEC-08): texto digitado enorme não passa por normalize.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanTitle } from '../../src/app/review';
import { checkItemText } from '../../src/domain/rules/subroutine';

const hostile = 'a' + '\u0301'.repeat(5000) + '\u0316'.repeat(5000);

afterEach(() => vi.restoreAllMocks());

describe('limite antes de normalizar', () => {
  it('cleanTitle e checkItemText não normalizam o texto acima do teto', () => {
    const normalize = vi.spyOn(String.prototype, 'normalize');
    const title = cleanTitle(hostile);
    const item = checkItemText(hostile);
    const calls = normalize.mock.calls.length;
    expect(calls).toBe(0);
    expect(title).toBe(hostile);
    expect(item).toMatchObject({ ok: false, error: { issues: [{ code: 'OUT_OF_RANGE', path: 'text' }] } });
  });

  it('texto decomposto de tamanho normal continua virando NFC', () => {
    expect(cleanTitle('  Me\u0301dico \t hoje ')).toBe('M\u00e9dico hoje');
  });
});
