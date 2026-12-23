// Service worker do RotinaFácil (T-094; SEC-12, SEC-13, ARCHITECTURE seção 10). Saída fixa: dist/sw.js.
// Só responde GET de mesma origem, dentro do escopo, e só com os arquivos do pré-cache. Nada é cacheado em uso,
// nada é lido do IndexedDB. Sem `skipWaiting` automático (SEC-13): a versão nova
// espera o toque em "Atualizar" (mensagem `SKIP_WAITING`) ou o fechamento de todas as janelas.
// A origem github.io é compartilhada com outros sites: os caches têm o prefixo `rf-<caminho do escopo>|` e só
// eles são apagados. Este arquivo não importa nada (roda como script clássico).

// Preenchidos depois do empacotamento por scripts/build-precache.mjs.
declare const __RF_FILES__: readonly (readonly [file: string, sha256: string])[];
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
interface Messaging {
  readonly data: unknown;
  readonly source: { readonly url?: string } | null;
}
interface WorkerScope {
  readonly registration: { readonly scope: string };
  skipWaiting(): Promise<void>;
  addEventListener(type: 'message', listener: (event: Messaging) => void): void;
  addEventListener(type: 'install' | 'activate', listener: (event: Lifecycle) => void): void;
  addEventListener(type: 'fetch', listener: (event: Fetching) => void): void;
}

const worker = self as unknown as WorkerScope;
const scope = new URL(worker.registration.scope);
const prefix = `${__RF_CACHE_PREFIX__}${scope.pathname}|`;
const cacheName = prefix + __RF_BUILD__;
const hashes = new Map(__RF_FILES__.map(([file, hash]) => [new URL(file, scope).href, hash]));
const page = new URL('index.html', scope).href;

// Um 200 não basta: um arquivo velho (ex.: index.html da versão anterior) guardado no cache novo deixaria o app
// em branco até a versão seguinte. Cada arquivo é conferido pelo hash do build, e nada é gravado antes de todos
// baterem. Se um falhar, a instalação falha, a versão atual continua e o navegador tenta de novo depois.
async function precache(): Promise<void> {
  const files = await Promise.all(
    [...hashes].map(async ([url, expected]) => {
      // `reload`: não aproveitar o cache HTTP, que pode ter a versão anterior.
      const response = await fetch(url, { cache: 'reload' });
      if (response.status !== 200) throw new Error(`pré-cache: ${response.status} em ${url}`);
      const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
      const actual = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      if (actual !== expected) throw new Error(`pré-cache: conteúdo diferente do build em ${url}`);
      return [url, response] as const;
    }),
  );
  const cache = await caches.open(cacheName);
  await Promise.all(files.map(([url, response]) => cache.put(url, response)));
}

worker.addEventListener('install', (event) => {
  event.waitUntil(precache());
});

// SEC-12: a única mensagem aceita é `{ type: 'SKIP_WAITING' }`, só com essa chave e só de uma janela deste app (a origem
// é compartilhada com outros sites). Qualquer outra é ignorada.
worker.addEventListener('message', ({ data, source }) => {
  if (!source?.url?.startsWith(scope.href)) return;
  if (typeof data !== 'object' || data === null || Object.keys(data).join() !== 'type') return;
  if ((data as { type: unknown }).type === 'SKIP_WAITING') void worker.skipWaiting();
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
  if (!hashes.has(key)) return;
  event.respondWith(
    caches
      .open(cacheName)
      .then((cache) => cache.match(key, { ignoreVary: true }))
      .then((cached) => cached ?? fetch(request)),
  );
});
