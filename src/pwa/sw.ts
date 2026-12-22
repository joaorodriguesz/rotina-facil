// Service worker do RotinaFácil (T-094; SEC-12, SEC-13, ARCHITECTURE seção 10). Saída fixa: dist/sw.js.
// Só responde GET de mesma origem, dentro do escopo, e só com os arquivos do pré-cache. Nada é cacheado em uso,
// nada é lido do IndexedDB. Sem `skipWaiting`: a versão nova entra na próxima abertura (o botão é de T-066).
// A origem github.io é compartilhada com outros sites: os caches têm o prefixo `rf-<caminho do escopo>|` e só
// eles são apagados. Este arquivo não importa nada (roda como script clássico).

// Preenchidos depois do empacotamento por scripts/build-precache.mjs.
declare const __RF_FILES__: readonly string[];
declare const __RF_BUILD__: string;
// Vem de storage-keys.ts (fonte única, SEC-07) pelo `define` do vite.config.ts: `pwa` não importa outras camadas.
declare const __RF_CACHE_PREFIX__: string;

interface Lifecycle {
  waitUntil(work: Promise<unknown>): void;
}
interface Fetching {
  readonly request: Request;
  respondWith(response: Promise<Response>): void;
}
interface WorkerScope {
  readonly registration: { readonly scope: string };
  addEventListener(type: 'install' | 'activate', listener: (event: Lifecycle) => void): void;
  addEventListener(type: 'fetch', listener: (event: Fetching) => void): void;
}

const worker = self as unknown as WorkerScope;
const scope = new URL(worker.registration.scope);
const prefix = `${__RF_CACHE_PREFIX__}${scope.pathname}|`;
const cacheName = prefix + __RF_BUILD__;
const urls = new Set(__RF_FILES__.map((file) => new URL(file, scope).href));
const page = new URL('index.html', scope).href;

worker.addEventListener('install', (event) => {
  // `reload`: não aproveitar o cache HTTP do servidor, que pode ter a versão anterior do index.html.
  const requests = [...urls].map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)));
});

worker.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((name) => name.startsWith(prefix) && name !== cacheName).map((name) => caches.delete(name))),
    ),
  );
});

worker.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const bare = url.origin + url.pathname;
  const opensApp = request.mode === 'navigate' && (bare === scope.href || bare === page);
  const key = opensApp ? page : url.href;
  if (!urls.has(key)) return;
  event.respondWith(
    caches
      .open(cacheName)
      .then((cache) => cache.match(key, { ignoreVary: true }))
      .then((cached) => cached ?? fetch(request)),
  );
});
