import { describe, expect, it } from 'vitest';
import { isFramed } from '../../src/platform/framing';

describe('anti-moldura (SEC-05)', () => {
  it('janela principal não é moldura', () => {
    const win = {};
    expect(isFramed({ top: win, self: win })).toBe(false);
  });

  it('top diferente de self é moldura', () => {
    expect(isFramed({ top: {}, self: {} })).toBe(true);
  });

  it('sem top (acesso negado como null) é moldura', () => {
    expect(isFramed({ top: null, self: {} })).toBe(true);
  });

  it('exceção ao ler top (origem cruzada) conta como moldura', () => {
    const win = {
      self: {},
      get top(): unknown {
        throw new Error('SecurityError');
      },
    };
    expect(isFramed(win)).toBe(true);
  });
});
