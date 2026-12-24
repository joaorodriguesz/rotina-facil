// T-012: o pacote publicável não carrega script de outra origem nem cita URL externa (SEC-04).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanDir, scanText } from '../../scripts/check-bundle.mjs';

const root = path.resolve(import.meta.dirname, '..', '..');

test('reprova <script src> de outra origem, com ou sem esquema', () => {
  for (const src of ['https://cdn.example.com/a.js', '//cdn.example.com/a.js', 'data:text/javascript,1']) {
    const found = scanText('index.html', `<script src="${src}"></script>`);
    assert.ok(found.some((f) => f.rule === 'script-outra-origem'), src);
  }
  assert.deepEqual(scanText('index.html', '<script type="module" src="./assets/a.js"></script>'), []);
});

test('reprova URL externa em JS e CSS', () => {
  assert.equal(scanText('a.js', 'fetch("https://api.example.com/x")').length, 1);
  assert.equal(scanText('a.js', 'const u="https:\\/\\/api.example.com"').length, 1);
  assert.equal(scanText('a.css', 'body{background:url(//img.example.com/a.png)}').length, 1);
  assert.equal(scanText('a.css', '@import "https://fonts.example.com/css";').length, 1);
});

test('só o namespace XML exato passa', () => {
  assert.deepEqual(scanText('a.js', 'd="http://www.w3.org/2000/svg"'), []);
  assert.equal(scanText('a.js', 'd="http://www.w3.org/2000/svg/x.js"').length, 1);
});

test('T-101: só o endereço exato do convite passa, e nunca como <script src>', () => {
  const link = 'https://joaorodriguesz.github.io/rotina-facil/';
  assert.deepEqual(scanText('a.js', `const u="${link}"`), []);
  for (const other of [`${link}x.js`, 'https://joaorodriguesz.github.io/', 'http://joaorodriguesz.github.io/rotina-facil/']) {
    assert.equal(scanText('a.js', `const u="${other}"`).length, 1, other);
  }
  assert.equal(scanText('a.html', `<script src="${link}"></script>`).length, 1);
});

test('o pacote do F0-V é construído sem achados', async () => {
  const out = mkdtempSync(path.join(os.tmpdir(), 'rf-f0v-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs'), '--f0v', '--outDir', out], { stdio: 'pipe' });
    const { files, findings } = await scanDir(out);
    assert.equal(files, 3);
    assert.deepEqual(findings, []);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
