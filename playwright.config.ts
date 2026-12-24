import { defineConfig } from '@playwright/test';
import { SEEN } from './tests/e2e/seen';

// E2E (T-007). Usa um navegador JÁ instalado, nunca baixa nenhum. Padrão: Microsoft Edge ('msedge').
// No CI (T-009) o runner ubuntu-latest já traz o Google Chrome: defina PW_CHANNEL=chrome.
// Serve o pacote de `npm run build` por `vite preview`.
// Dois projetos (T-008): `chromium` (obrigatório, `npm run test:e2e`) e `webkit` (informativo, G10,
// `npm run test:webkit`). O WebKit do Playwright NÃO substitui o Safari do iPhone (R-03).
// Sem @types/node no projeto: leitura da variável por globalThis (tipagem mínima).
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const channel = env?.PW_CHANNEL || 'msedge';

export default defineConfig({
  testDir: 'tests/e2e',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    // Os E2E de tela cortam a rede logo após carregar; com o service worker ainda instalando, o navegador registra
    // um erro de console. Ele fica bloqueado aqui e é testado em install.spec.ts, que abre o próprio contexto (T-094).
    serviceWorkers: 'block',
    // T-096, T-102: termos aceitos e tutorial visto; tutorial.spec.ts e terms.spec.ts partem sem as marcas.
    storageState: {
      cookies: [],
      origins: ['http://127.0.0.1:4173', 'http://127.0.0.1:4174', 'http://127.0.0.1:4175'].map((origin) => ({
        origin,
        localStorage: SEEN,
      })),
    },
    viewport: { width: 360, height: 640 },
  },
  projects: [
    // O canal (Edge/Chrome instalado) vale só aqui: o WebKit não aceita `channel`.
    { name: 'chromium', use: { channel } },
    // install.spec.ts e pwa-*.spec.ts ficam fora: abrem o próprio Chromium (PWA), não exercitariam o WebKit.
    { name: 'webkit', use: { browserName: 'webkit' }, testIgnore: ['install.spec.ts', 'pwa-*.spec.ts'] },
  ],
  // 4173: o app (vite preview). 4174: cópia do dist e páginas que o embutem em iframe (SEC-05).
  // 4175: harness de T-060 (app recompilado com esquema v2 fictício) e o dist em /v1/.
  webServer: [
    {
      command: 'npm run preview',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'node tests/e2e/frame-server.mjs',
      url: 'http://127.0.0.1:4174',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'node tests/e2e/harness/server.mjs',
      url: 'http://127.0.0.1:4175/blank.html',
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
