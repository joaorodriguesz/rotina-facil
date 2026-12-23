// Build do RotinaFácil (T-007): roda o Vite (base './') e injeta a CSP por <meta> no dist/index.html.
// ÚNICO dono da injeção da CSP (SEC-01..05); T-064 e o service worker não a alteram.
// --f0v (T-012): copia a página mínima do teste F0-V (f0v/, sem dados e sem dependências) para dist-f0v/.
// Nos dois modos o pacote passa por check-bundle (sem script de outra origem nem URL externa).
// Uso: node scripts/build.mjs [--f0v] [--outDir <pasta>]
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPrecache } from './build-precache.mjs';
import { checkBundle } from './check-bundle.mjs';
import { injectCsp } from './lib/csp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const f0v = process.argv.includes('--f0v');
const i = process.argv.indexOf('--outDir');
const outDir = path.resolve(root, i > -1 ? process.argv[i + 1] : f0v ? 'dist-f0v' : 'dist');

if (f0v) {
  await rm(outDir, { recursive: true, force: true });
  await cp(path.join(root, 'f0v'), outDir, { recursive: true });
} else {
  // Import tardio: o modo --f0v roda no workflow sem `npm ci`.
  const { build } = await import('vite');
  await build({ root, base: './', logLevel: 'warn', build: { outDir, emptyOutDir: true } });
}

const file = path.join(outDir, 'index.html');
let html = injectCsp(await readFile(file, 'utf8'));
// Recuperação (T-067): script clássico, antes do módulo do app, para rodar mesmo que o app não inicie.
if (!f0v) {
  const app = '<script type="module"';
  if (!html.includes(app)) throw new Error('build: index.html sem o script do app.');
  html = html.replace(app, `<script src="./recover.js"></script>\n    ${app}`);
}
await writeFile(file, html);
console.log(`build: CSP injetada em ${path.relative(root, file)}`);
// Depois da CSP: a versão do pré-cache é o hash do conteúdo final (T-094).
if (!f0v) {
  const { build, files } = await buildPrecache(outDir);
  console.log(`build: pré-cache ${build} com ${files.length} arquivos em sw.js`);
}
if (!(await checkBundle(outDir))) process.exit(1);
