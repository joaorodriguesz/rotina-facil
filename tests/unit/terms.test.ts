// T-102: o aceite guarda versão e data, e as promessas do texto que dá para conferir no código.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { walkSources } from '../../scripts/lib/static-common.mjs';
import { TERMS_VERSION, acceptTerms, termsAccepted } from '../../src/app/terms';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

afterEach(() => vi.unstubAllGlobals());

describe('aceite dos termos', () => {
  it('grava a versão do texto e a data e hora', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    expect(termsAccepted()).toBe(false);
    acceptTerms();
    const stored = JSON.parse(localStorage.getItem('rf-terms-accepted')!) as { version: string; at: string };
    expect(stored.version).toBe(TERMS_VERSION);
    expect(new Date(stored.at).toISOString()).toBe(stored.at);
    expect(termsAccepted()).toBe(true);
  });

  it.each(['{"version":"0","at":"2026-01-01T00:00:00.000Z"}', '1', 'lixo', 'null'])('pede de novo com %s', (value) => {
    vi.stubGlobal('localStorage', fakeStorage({ 'rf-terms-accepted': value }));
    expect(termsAccepted()).toBe(false);
  });

  it('sem armazenamento, não presume o aceite', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(termsAccepted()).toBe(false);
    expect(() => acceptTerms()).not.toThrow();
  });
});

describe('promessas do texto', () => {
  const using = (pattern: RegExp): string[] =>
    walkSources(resolve('src')).filter((file: string) => pattern.test(readFileSync(file, 'utf8')));

  it('lembretes só com o app aberto: o código não usa push nem agendamento em segundo plano', () => {
    expect(using(/new Notification|pushManager|periodicSync|TimestampTrigger|showTrigger|addEventListener\(\s*['"](push|sync|periodicsync)['"]/)).toEqual([]);
  });

  it('SEC-32: aviso do sistema e pedido de permissão só no adaptador de avisos (T-080)', () => {
    const found = using(/\.showNotification\(|\.requestPermission\(/);
    expect(found.map((file) => file.replaceAll('\\', '/').split('/src/')[1])).toEqual(['platform/notices.ts']);
  });

  it('não alega conformidade nem revisão de advogado', () => {
    const texts = readFileSync(resolve('src/ui/i18n/pt-BR.ts'), 'utf8');
    expect(texts).not.toMatch(/em conformidade|aprovado por advogado/i);
  });
});
