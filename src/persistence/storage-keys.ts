// Única fonte de nomes de banco, cache, canal, lock e chaves (T-017; ARCHITECTURE seção 8; SEC-07, R13).
// Tudo começa com o prefixo `rf-` (chaves de localStorage/sessionStorage: `rf.`, ver nota). O prefixo evita colisão
// acidental na origem compartilhada; NÃO impede acesso malicioso. Nenhum outro arquivo de `src/` pode ter estes nomes
// como texto literal: um teste varre o código (tests/unit/storage-keys.test.ts).
//
// Nota: ARCHITECTURE seção 8 e DATA_MODEL ("limpa chaves `rf.*`") usam `rf.` para chaves de Web Storage, enquanto o
// backlog (T-017) diz `rf-` para todos. O app não guarda dado da pessoa em Web Storage; até a pessoa decidir, nenhuma chave
// existe e só o prefixo está registrado.

export const NAME_PREFIX = 'rf-';
export const WEB_STORAGE_KEY_PREFIX = 'rf.';

export const STORAGE_KEYS = {
  /** Banco principal; a versão do banco é a versão do esquema (ver `DB_VERSION`). */
  dbName: 'rf-rotinafacil',
  /** Cópia de segurança temporária (migração e importação; DATA_MODEL). */
  backupDbName: 'rf-rotinafacil-backup',
  /** Caches são `<cachePrefix><idDoBuild>`. */
  cachePrefix: 'rf-',
  /** BroadcastChannel entre abas da mesma origem. */
  channelName: 'rf-channel',
  /** Web Lock do escritor único (RN-75). */
  writerLockName: 'rf-writer',
  /** Chaves de localStorage/sessionStorage (nenhuma por enquanto). */
  webStorageKeyPrefix: WEB_STORAGE_KEY_PREFIX,
} as const;

/** Versão numérica do banco = versão do esquema (1 no MVP). */
export const DB_VERSION = 1;

/** Stores de objetos do banco principal (DATA_MODEL: 6 stores de objetos + o store `kv`). */
export const STORE = {
  types: 'types',
  fixed: 'fixed',
  activities: 'activities',
  weeks: 'weeks',
  tasks: 'tasks',
  subroutineItems: 'subroutine_items',
  kv: 'kv',
} as const;

export type EntityStoreName = Exclude<(typeof STORE)[keyof typeof STORE], 'kv'>;

/** Chaves fixas do store `kv`. */
export const KV_KEY = {
  settings: 'settings',
  usage: 'usage',
  meta: 'meta',
  device: 'device',
} as const;

/** Nome de cache do build: `rf-<idDoBuild>`. */
export function cacheNameFor(buildId: string): string {
  return `${STORAGE_KEYS.cachePrefix}${buildId}`;
}
