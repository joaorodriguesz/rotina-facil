import { defineConfig } from 'vite';
import { appVersion } from './scripts/app-version.mjs';
import { STORAGE_KEYS } from './src/persistence/storage-keys.ts';

// base relativo em desenvolvimento e produção (ARCHITECTURE seção 3).
// JSX do Preact via oxc (Vite 8 substituiu o esbuild); sem plugin extra.
export default defineConfig({
  base: './',
  define: {
    __RF_CACHE_PREFIX__: JSON.stringify(STORAGE_KEYS.cachePrefix),
    __APP_VERSION__: JSON.stringify(appVersion()), // vai no arquivo exportado (T-057)
  },
  // Duas entradas: o app e o service worker, que sai na raiz com nome fixo `sw.js` (ARCHITECTURE seção 10).
  build: {
    rolldownOptions: {
      input: { index: 'index.html', sw: 'src/pwa/sw.ts' },
      output: { entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') },
    },
  },
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'preact' },
  },
});
