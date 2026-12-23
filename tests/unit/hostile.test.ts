// Fixtures hostis por categoria (T-056; SEC-07..11, SEC-14). Cada caso troca um trecho de `export-v1.json`; o que é gigante
// é gerado aqui. Todo valor de texto injetado leva o marcador HOSTIL, que não pode aparecer em erro nem em mensagem.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { listenChannel } from '../../src/persistence/channel';
import type { ChannelLike } from '../../src/persistence/channel';
import { validateBackupText } from '../../src/persistence/exchange';
import { importErrorMessage } from '../../src/ui/i18n/import-error-message';

interface HostileCase {
  readonly name: string;
  readonly find: string;
  readonly put: string;
  readonly expect: readonly string[];
  readonly giant?: { readonly unit: string; readonly bytes: number };
}

const DIR = new URL('../fixtures/hostile/', import.meta.url);
const json = (name: string): any => JSON.parse(readFileSync(new URL(name, DIR), 'utf8'));
const V1 = readFileSync(new URL('../fixtures/export-v1.json', import.meta.url), 'utf8');

function build(c: HostileCase): string {
  expect(V1).toContain(c.find);
  let put = c.put;
  if (c.giant !== undefined) {
    const giant = c.giant.unit.repeat(Math.ceil(c.giant.bytes / c.giant.unit.length));
    put = put.replace('{{GIANT}}', () => giant);
  }
  return V1.replace(c.find, () => put);
}

const CATEGORIES = [
  'unknown-field', 'wrong-type', 'incoherent-counter', 'proto-pollution', 'giant-text', 'html-in-field', 'future-version',
  'dangling-reference',
];

it('toda fixture da pasta tem teste', () => {
  expect(readdirSync(DIR).sort()).toEqual([...CATEGORIES, 'channel-messages'].map((c) => c + '.json').sort());
});

describe.each(CATEGORIES)('%s', (category) => {
  const cases: readonly HostileCase[] = json(category + '.json').cases;

  it.each(cases)('$name', (c) => {
    const r = validateBackupText(build(c));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.map((e) => e.code + '@' + e.path)).toEqual(c.expect);
    for (const error of r.error) {
      const message = importErrorMessage(error);
      expect(message.length).toBeLessThan(200);
      expect(message).toContain(error.path);
      expect(JSON.stringify([error, message])).not.toMatch(/HOSTIL|987654321|[<>]/);
    }
    expect(({} as Record<string, unknown>).HOSTIL).toBeUndefined();
  }, 30_000);
});

describe('eco de texto (SEC-14)', () => {
  it('HTML curto em texto livre é aceito como texto, sem alterar', () => {
    const html = '<img src=x onerror=a()>';
    const r = validateBackupText(V1.replace('"name":"Trabalho"', () => '"name":"' + html + '"'));
    expect(r.ok && r.value.backup.state.types[0]!.name).toBe(html);
  });

  it('o caminho exibido é cortado em 80 caracteres', () => {
    const message = importErrorMessage({ code: 'WRONG_TYPE', path: 'a'.repeat(500) });
    expect(message).toContain('a'.repeat(80) + '…');
    expect(message).not.toContain('a'.repeat(81));
  });

  it('sem caminho, a mensagem é só a frase do código', () => {
    expect(importErrorMessage({ code: 'NOT_JSON', path: '' })).toBe('O arquivo não é um backup legível.');
  });
});

describe('BroadcastChannel (SEC-07)', () => {
  it('ignora toda mensagem inválida, sem ação e sem lançar', () => {
    const channel: ChannelLike = { postMessage: () => {}, onmessage: null, close: () => {} };
    const onAction = vi.fn();
    listenChannel(channel, onAction);
    const messages: unknown[] = json('channel-messages.json').messages;
    expect(messages.length).toBeGreaterThan(0);
    for (const data of messages) channel.onmessage!({ data });
    expect(onAction).not.toHaveBeenCalled();
  });
});
