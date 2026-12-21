// Build do RotinaFácil (T-007): roda o Vite (base './') e injeta a CSP por <meta> no dist/index.html.
// ÚNICO dono da injeção da CSP (SEC-01..05); T-064 e o service worker não a alteram.
// Uso: node scripts/build.mjs [--outDir <pasta>]
import { build } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { injectCsp } from './lib/csp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const i = process.argv.indexOf('--outDir');
const outDir = path.resolve(root, i > -1 ? process.argv[i + 1] : 'dist');

await build({ root, base: './', logLevel: 'warn', build: { outDir, emptyOutDir: true } });

const file = path.join(outDir, 'index.html');
await writeFile(file, injectCsp(await readFile(file, 'utf8')));
console.log(`build: CSP injetada em ${path.relative(root, file)}`);
