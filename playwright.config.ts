import { defineConfig } from '@playwright/test';

// E2E (T-007). Usa o Microsoft Edge JÁ instalado (channel 'msedge'): nenhum navegador é baixado.
// Sem WebKit aqui (T-008). Serve o pacote de `npm run build` por `vite preview`.
// Para usar o Chrome instalado, troque o channel para 'chrome'.
export default defineConfig({
  testDir: 'tests/e2e',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'msedge',
    viewport: { width: 360, height: 640 },
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
