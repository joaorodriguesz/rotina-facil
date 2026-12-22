// Pré-cache do service worker (T-094; SEC-12). Depois do build e da CSP, preenche dist/sw.js com a lista de
// todos os arquivos do pacote (URLs relativas ao escopo) e com o hash do conteúdo, que dá o nome ao cache.
// Não toca no index.html. Chamado por scripts/build.mjs.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function buildPrecache(dir) {
  const files = (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    // Arquivos ocultos ficam fora: a publicação no Pages não os leva, e um 404 derrubaria o pré-cache inteiro.
    .filter((f) => f !== 'sw.js' && !f.split('/').some((part) => part.startsWith('.')))
    .sort();
  if (!files.includes('index.html')) throw new Error('pré-cache: pacote sem index.html.');

  const swFile = path.join(dir, 'sw.js');
  const sw = await readFile(swFile, 'utf8');
  for (const mark of ['__RF_FILES__', '__RF_BUILD__']) {
    if (!sw.includes(mark)) throw new Error(`pré-cache: sw.js sem a marca ${mark}.`);
  }

  // O próprio sw.js entra no hash: mudar só o service worker também troca o nome do cache.
  const hash = createHash('sha256').update(sw);
  for (const f of files) {
    const content = await readFile(path.join(dir, f));
    hash.update(`\0${f}\0${content.length}\0`).update(content);
  }
  const build = hash.digest('hex').slice(0, 12);

  // encodeURI: os nomes viram URLs relativas. Substituição por função: sem interpretar `$`.
  const list = JSON.stringify(files.map((f) => encodeURI(f)));
  await writeFile(swFile, sw.replaceAll('__RF_FILES__', () => list).replaceAll('__RF_BUILD__', () => JSON.stringify(build)));
  return { build, files };
}
