// Só para o E2E de T-094: serve o `dist` sob /rotina-facil/ (como no GitHub Pages), numa porta livre, e permite
// desligar o servidor de verdade. /outro-site/ imita outro site da mesma origem (github.io é compartilhado).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
const BASE = '/rotina-facil/';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

export async function startServer() {
  // conteúdo entregue com 200 no lugar do arquivo do dist (simula publicação inconsistente)
  const overrides = new Map();
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://127.0.0.1');
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'max-age=600' });
      res.end(body);
    };
    if (pathname === '/outro-site/') return send(200, TYPES['.html'], '<!doctype html><title>outro site</title>');
    const file = join(dist, pathname === BASE ? 'index.html' : pathname.slice(BASE.length));
    try {
      if (!pathname.startsWith(BASE) || !file.startsWith(dist + sep)) throw new Error('fora do app');
      send(200, TYPES[extname(file)] ?? 'application/octet-stream', overrides.get(pathname) ?? (await readFile(file)));
    } catch {
      send(404, 'text/plain', '');
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    app: `${origin}${BASE}`,
    override: (name, body) => void overrides.set(`${BASE}${name}`, body),
    stop: () =>
      new Promise((done) => {
        if (!server.listening) return done();
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
