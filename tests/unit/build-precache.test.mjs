// T-094: o pacote sai com sw.js de nome fixo e pré-cache completo, versionado por hash (SEC-12).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildPrecache } from '../../scripts/build-precache.mjs';

async function pack(files) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'rf-pre-'));
  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await writeFile(path.join(dir, name), content);
  }
  return dir;
}

const SW = 'const files=__RF_FILES__,build=__RF_BUILD__;';

async function run(files) {
  const dir = await pack(files);
  try {
    const result = await buildPrecache(dir);
    return { ...result, sw: await readFile(path.join(dir, 'sw.js'), 'utf8') };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const base = { 'index.html': '<p>a</p>', 'sw.js': SW, 'assets/a-1.js': 'x', '.gitkeep': '' };

test('lista todos os arquivos visíveis, menos o próprio sw.js, e preenche as marcas', async () => {
  const { files, build, sw } = await run(base);
  assert.deepEqual(files, ['assets/a-1.js', 'index.html']);
  assert.match(build, /^[0-9a-f]{12}$/);
  // cada arquivo leva o SHA-256 do conteúdo, conferido pelo service worker na instalação
  const sha = (text) => createHash('sha256').update(text).digest('hex');
  const list = JSON.stringify([['assets/a-1.js', sha('x')], ['index.html', sha('<p>a</p>')]]);
  assert.equal(sw, `const files=${list},build="${build}";`);
});

test('a versão muda com o conteúdo de qualquer arquivo, inclusive o do sw.js', async () => {
  const { build } = await run(base);
  assert.equal((await run(base)).build, build);
  assert.notEqual((await run({ ...base, 'index.html': '<p>b</p>' })).build, build);
  assert.notEqual((await run({ ...base, 'sw.js': `${SW};` })).build, build);
});

test('falha sem sw.js, sem as marcas ou sem index.html', async () => {
  await assert.rejects(run({ 'index.html': 'a' }));
  await assert.rejects(run({ 'index.html': 'a', 'sw.js': 'const x=1;' }));
  await assert.rejects(run({ 'sw.js': SW }));
});
