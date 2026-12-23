import { defineConfig } from 'vite';
import { appVersion } from './scripts/app-version.mjs';
import { BACKUP_KEY, BACKUP_STORE, STORAGE_KEYS } from './src/persistence/storage-keys.ts';
import { ptBR } from './src/ui/i18n/pt-BR.ts';

// pwa/recover.ts não pode importar nada (SEC-13): textos e nomes entram no empacotamento.
const recover = (version: string) => ({
  text: Object.fromEntries(Object.entries(ptBR).filter(([key]) => /^(recovery|repair|erase|backup)\./.test(key))),
  version,
  db: STORAGE_KEYS.dbName,
  backupDb: STORAGE_KEYS.backupDbName,
  backupStore: BACKUP_STORE,
  backupKey: BACKUP_KEY,
  cachePrefix: STORAGE_KEYS.cachePrefix,
  storagePrefix: STORAGE_KEYS.webStorageKeyPrefix,
  erasePendingKey: STORAGE_KEYS.erasePendingKey,
  writerLock: STORAGE_KEYS.writerLockName,
  channel: STORAGE_KEYS.channelName,
  openLock: STORAGE_KEYS.openLockName,
});
const version = appVersion();

// base relativo em desenvolvimento e produção (ARCHITECTURE seção 3).
// JSX do Preact via oxc (Vite 8 substituiu o esbuild); sem plugin extra.
export default defineConfig({
  base: './',
  define: {
    __RF_CACHE_PREFIX__: JSON.stringify(STORAGE_KEYS.cachePrefix),
    __APP_VERSION__: JSON.stringify(version), // vai no arquivo exportado (T-057)
    __RF_RECOVER__: JSON.stringify(recover(version)),
  },
  // Três entradas: o app, o service worker (`sw.js`) e a recuperação (`recover.js`), as duas últimas na raiz com
  // nome fixo (ARCHITECTURE seção 10).
  build: {
    rolldownOptions: {
      input: { index: 'index.html', sw: 'src/pwa/sw.ts', recover: 'src/pwa/recover.ts' },
      output: { entryFileNames: (chunk) => (chunk.name === 'sw' || chunk.name === 'recover' ? '[name].js' : 'assets/[name]-[hash].js') },
    },
  },
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'preact' },
  },
});
