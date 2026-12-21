// G9 (TEST_STRATEGY): registra o tamanho comprimido (gzip) do dist. INFORMATIVO: nunca falha por tamanho.
// Orçamento de referência: 500 KB comprimidos. Uso: node scripts/check-size.mjs [pasta]
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET = 500 * 1024;
const dir = path.resolve(process.argv[2] ?? 'dist');

async function* walk(d) {
  for (const e of await readdir(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}

try {
  await stat(dir);
} catch {
  console.log(`check:size: "${dir}" não existe; rode "npm run build" antes. (informativo, sem bloqueio)`);
  process.exit(0);
}

let raw = 0;
let gz = 0;
let files = 0;
for await (const f of walk(dir)) {
  const buf = await readFile(f);
  raw += buf.length;
  gz += gzipSync(buf, { level: 9 }).length;
  files++;
}
const kb = (n) => `${(n / 1024).toFixed(2)} KB`;
console.log(`check:size: ${files} arquivos, bruto ${raw} B (${kb(raw)}), gzip ${gz} B (${kb(gz)})`);
console.log(`check:size: orçamento de referência ${kb(BUDGET)} (informativo, não bloqueia): ${gz <= BUDGET ? 'dentro' : 'ACIMA'} do orçamento`);
