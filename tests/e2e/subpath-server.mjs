// Só para os E2E de PWA (T-094, T-064): serve o `dist` sob um subcaminho (padrão /rotina-facil/, como no GitHub
// Pages), numa porta livre, e permite desligar o servidor de verdade. /outro-site/ imita outro site da mesma origem (github.io é compartilhado).
import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

export async function startServer(base = '/rotina-facil/') {
  // tudo o que foi pedido ao servidor, inclusive pelo service worker
  const requests = [];
  // conteúdo entregue com 200 no lugar do arquivo do dist (simula publicação inconsistente)
  const overrides = new Map();
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://127.0.0.1');
    const send = (status, type, body) => {
      requests.push({ pathname, status });
      res.writeHead(status, { 'content-type': type, 'cache-control': 'max-age=600' });
      res.end(body);
    };
    if (pathname === '/outro-site/') return send(200, TYPES['.html'], '<!doctype html><title>outro site</title>');
    const file = join(dist, pathname === base ? 'index.html' : pathname.slice(base.length));
    try {
      if (!pathname.startsWith(base) || !file.startsWith(dist + sep)) throw new Error('fora do app');
      send(200, TYPES[extname(file)] ?? 'application/octet-stream', overrides.get(pathname) ?? (await readFile(file)));
    } catch {
      send(404, 'text/plain', '');
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    app: `${origin}${base}`,
    requests,
    // arquivos do pacote lidos do disco (não da lista do sw.js): é contra eles que o pré-cache é conferido
    files: async () =>
      (await readdir(dist, { recursive: true, withFileTypes: true }))
        .filter((e) => e.isFile())
        .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
        .filter((f) => f !== 'sw.js' && !f.split('/').some((part) => part.startsWith('.'))),
    override: (name, body) => void overrides.set(`${base}${name}`, body),
    // volta a entregar os arquivos do dist
    restore: () => overrides.clear(),
    // o `sw.js` publicado antes da T-066 (modelo com as marcas do pré-cache)
    previousWorker: () => readFile(join(dist, '..', 'tests', 'e2e', 'fixtures', 'sw-t094.js'), 'utf8'),
    stop: () =>
      new Promise((done) => {
        if (!server.listening) return done();
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
