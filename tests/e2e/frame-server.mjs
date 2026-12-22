// Só para os E2E de SEC-05: serve o `dist` em 127.0.0.1:4174 e duas páginas que o embutem num iframe
// (mesma origem: este servidor; outra origem: o `vite preview` em 127.0.0.1:4173). Sem CSP nas páginas-mãe.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const PARENTS = {
  '/moldura-mesma-origem.html': '/',
  '/moldura-outra-origem.html': 'http://127.0.0.1:4173/',
};

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://127.0.0.1');
  if (Object.hasOwn(PARENTS, pathname)) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><title>moldura</title><iframe src="${PARENTS[pathname]}" width="360" height="600" title="app"></iframe>`);
    return;
  }
  const file = join(dist, pathname === '/' ? 'index.html' : pathname);
  try {
    if (!file.startsWith(dist + sep)) throw new Error('fora do dist');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(4174, '127.0.0.1');
