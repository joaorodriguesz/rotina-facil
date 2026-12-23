// Harness de T-060, só para E2E: o MESMO app, recompilado com o esquema v2 fictício, em 127.0.0.1:4175/.
// Na mesma origem, /v1/ serve o `dist` publicado (para criar dados v1 de verdade). A saída vai para dist-harness/.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { injectCsp } from '../../../scripts/lib/csp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..', '..');
const harnessDir = join(root, 'dist-harness');
const dist = join(root, 'dist');
const faults = join(here, 'faults.ts').replaceAll('\\', '/');

const swap = (code, from, to) => {
  if (!code.includes(from)) throw new Error(`harness: trecho não encontrado: ${from}`);
  return code.replace(from, to);
};

const syntheticSchema = {
  name: 'rf-harness-v2',
  enforce: 'pre',
  transform(code, id) {
    const file = id.replaceAll('\\', '/');
    if (file.endsWith('/src/persistence/storage-keys.ts')) return swap(code, 'DB_VERSION = 1;', 'DB_VERSION = 2;');
    if (!file.endsWith('/src/persistence/migration.ts')) return null;
    let out = swap(code, 'ReadonlyMap<number, MigrationStep> = new Map();', 'ReadonlyMap<number, MigrationStep> = HARNESS_MIGRATIONS;');
    out = swap(out, 'options.verify ?? readAll', 'options.verify ?? harnessVerify');
    return `import { HARNESS_MIGRATIONS, harnessVerify } from '${faults}';\n${out}`;
  },
};

await build({ root, base: './', logLevel: 'warn', plugins: [syntheticSchema], build: { outDir: harnessDir, emptyOutDir: true } });
const index = join(harnessDir, 'index.html');
await writeFile(index, injectCsp(await readFile(index, 'utf8')));

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://127.0.0.1');
  // página sem app: o teste usa para ler o IndexedDB e para ser "a outra janela"
  if (pathname === '/blank.html') {
    res.writeHead(200, { 'content-type': TYPES['.html'] });
    res.end('<!doctype html><title>outra janela</title>');
    return;
  }
  const [base, path] = pathname.startsWith('/v1/') ? [dist, pathname.slice(4)] : [harnessDir, pathname.slice(1)];
  const file = join(base, path === '' ? 'index.html' : path);
  try {
    if (!file.startsWith(base + sep)) throw new Error('fora do pacote');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(4175, '127.0.0.1');
