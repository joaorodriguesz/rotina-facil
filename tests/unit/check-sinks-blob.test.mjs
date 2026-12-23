// ADR-0006 (T-058): a única exceção ao `href` calculado é a URL `blob:` do download, num arquivo só.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scanSource } from '../../scripts/check-sinks.mjs';

const rules = (source, file) => scanSource(source, file).map((hit) => hit.rule);
const ALLOWED = 'link.href = URL.createObjectURL(blob);';
const FILE = '/x/src/platform/file-io.ts';

test('a exceção vale só para o download em platform/file-io.ts', () => {
  assert.deepEqual(rules(ALLOWED, FILE), []);
  assert.deepEqual(rules(ALLOWED, '/x/src/ui/screens/Other.tsx'), ['dynamic-url-attr']);
});

test('no próprio arquivo, outros valores continuam reprovados', () => {
  for (const source of [
    'link.href = url;',
    'link.href = URL.createObjectURL(blob) + hash;',
    'link.href = URL.createObjectURL(other);',
    'link.src = URL.createObjectURL(blob);',
    'window.location.href = URL.createObjectURL(blob);',
    'other.link.href = URL.createObjectURL(blob);',
  ]) {
    assert.deepEqual(rules(source, FILE), ['dynamic-url-attr'], source);
  }
});
