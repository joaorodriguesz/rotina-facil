import { defineConfig } from '@playwright/test';

// E2E (T-007). Usa um navegador JÁ instalado, nunca baixa nenhum. Padrão: Microsoft Edge ('msedge').
// No CI (T-009) o runner ubuntu-latest já traz o Google Chrome: defina PW_CHANNEL=chrome.
// Sem WebKit aqui (T-008). Serve o pacote de `npm run build` por `vite preview`.
// Sem @types/node no projeto: leitura da variável por globalThis (tipagem mínima).
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const channel = env?.PW_CHANNEL || 'msedge';

export default defineConfig({
  testDir: 'tests/e2e',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel,
    // Os E2E de tela cortam a rede logo após carregar; com o service worker ainda instalando, o navegador registra
    // um erro de console. Ele fica bloqueado aqui e é testado em install.spec.ts, que abre o próprio contexto (T-094).
    serviceWorkers: 'block',
    // T-096: o tutorial conta como já visto; tutorial.spec.ts parte do aparelho vazio.
    storageState: {
      cookies: [],
      origins: ['http://127.0.0.1:4173', 'http://127.0.0.1:4174'].map((origin) => ({
        origin,
        localStorage: [{ name: 'rf-tutorial-seen', value: '1' }],
      })),
    },
    viewport: { width: 360, height: 640 },
  },
  // 4173: o app (vite preview). 4174: cópia do dist e páginas que o embutem em iframe (SEC-05).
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
  ],
});
