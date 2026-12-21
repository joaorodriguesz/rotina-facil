// Testes (Node puro, T-004) do verificador de ícones: ícone válido passa; inválidos falham pela regra certa.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { checkIcons } from '../../scripts/check-icons.mjs';

const real = resolve(import.meta.dirname, '../../src/ui/icons');
const HEADER =
  '/*! Font Awesome Free 6.7.2 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free (Icons: CC BY 4.0, Fonts: SIL OFL 1.1, Code: MIT License) Copyright 2024 Fonticons, Inc. */';

function sandbox(mutate) {
  const dir = mkdtempSync(join(tmpdir(), 'icons-'));
  cpSync(real, dir, { recursive: true });
  mutate?.(dir);
  try {
    return checkIcons({ iconsDir: dir, scan: [dir] }).violations.map((v) => v.rule);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const addFile = (name, content) => (dir) => writeFileSync(join(dir, name), content);

test('os ícones embutidos de verdade passam', () => {
  assert.deepEqual(checkIcons({ iconsDir: real, scan: [resolve(real, '..')] }).violations, []);
});

test('ícone válido novo (aprovado, com cabeçalho) passa', () => {
  const rules = sandbox((dir) => {
    const list = JSON.parse(readFileSync(join(dir, 'approved-icons.json'), 'utf8'));
    list.icons.push({ name: 'star', style: 'solid', origin: 'x', license: 'CC BY 4.0' });
    writeFileSync(join(dir, 'approved-icons.json'), JSON.stringify(list));
    addFile('extra.ts', `${HEADER}\nexport const faStar = { name: 'star', style: 'solid', viewBox: '0 0 576 512', path: 'M0 0L10 10z' };\n`)(dir);
  });
  assert.deepEqual(rules, []);
});

test('ícone fora da lista aprovada falha', () => {
  const rules = sandbox(addFile('x.ts', `${HEADER}\nexport const faSkull = { name: 'skull', viewBox: '0 0 1 1', path: 'M0 0z' };\n`));
  assert.deepEqual(rules, ['icon-not-approved']);
});

test('ícone sem cabeçalho de licença falha', () => {
  const rules = sandbox(addFile('x.ts', `export const faPlus2 = { name: 'plus', viewBox: '0 0 1 1', path: 'M0 0z' };\n`));
  assert.deepEqual(rules, ['icon-no-license']);
});

test('ATTRIBUTION removida falha', () => {
  assert.deepEqual(sandbox((dir) => writeFileSync(join(dir, 'ATTRIBUTION'), 'sem nada')), ['icon-no-license']);
});

test('entrada aprovada sem licença falha', () => {
  const rules = sandbox((dir) => {
    const list = JSON.parse(readFileSync(join(dir, 'approved-icons.json'), 'utf8'));
    delete list.icons[0].license;
    writeFileSync(join(dir, 'approved-icons.json'), JSON.stringify(list));
  });
  assert.deepEqual(rules, ['icon-no-license']);
});

test('ícone ou CDN por URL externa falha', () => {
  const url = `${HEADER}\nexport const faPlus3 = { name: 'plus', viewBox: '0 0 1 1', path: 'M0 0z', src: 'https://example.com/plus.svg' };\n`;
  assert.deepEqual(sandbox(addFile('x.ts', url)), ['icon-external-source']);
  const protocolRelative = `${HEADER}\nexport const u = "//cdn.example.com/a.svg";\n`;
  assert.deepEqual(sandbox(addFile('y.ts', protocolRelative)), ['icon-external-source']);
});

test('CDN em HTML, CSS ou código fora da pasta de ícones falha', () => {
  const dir = mkdtempSync(join(tmpdir(), 'scan-'));
  try {
    writeFileSync(join(dir, 'index.html'), '<link rel="stylesheet" href="https://use.fontawesome.com/releases/v6/css/all.css">');
    writeFileSync(join(dir, 'a.css'), '@import url("https://cdnjs.cloudflare.com/x.css");');
    writeFileSync(join(dir, 'ok.ts'), '// https://fontawesome.com/license/free só em comentário\nexport const x = 1;\n');
    const r = checkIcons({ iconsDir: real, scan: [dir] }).violations;
    assert.equal(r.length, 2);
    assert.ok(r.every((v) => v.rule === 'icon-external-source'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('caminho SVG com injeção falha; SVG com script, on* ou href falha', () => {
  assert.deepEqual(
    sandbox(addFile('x.ts', `${HEADER}\nexport const faPlus4 = { name: 'plus', viewBox: '0 0 1 1', path: 'M0 0"><script>1</script>' };\n`)),
    ['icon-unsafe-content'],
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><!--! Font Awesome Free 6.7.2 CC BY 4.0 --><script>1</script><path onload="x()" d="M0 0z"/></svg>`;
  assert.deepEqual(sandbox(addFile('plus.svg', svg)), ['icon-unsafe-content']);
  const clean = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><!--! Font Awesome Free 6.7.2 CC BY 4.0 --><path d="M0 0z"/></svg>`;
  assert.deepEqual(sandbox(addFile('plus.svg', clean)), []);
  assert.deepEqual(sandbox(addFile('nope.svg', clean)), ['icon-not-approved']);
});
