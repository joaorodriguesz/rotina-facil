// Única fonte de nomes de banco, cache, canal, lock e chaves (T-017; ARCHITECTURE seção 8; SEC-07, R13).
// Tudo começa com o prefixo `rf-`, inclusive chaves de localStorage/sessionStorage (decisão do revisor, D-67): o "apagar tudo"
// limpa `rf-*`. O prefixo evita colisão acidental na origem compartilhada; NÃO impede acesso malicioso. Nenhum outro arquivo
// de `src/` pode ter estes nomes como texto literal: um teste varre o código (tests/unit/storage-keys.test.ts).

export const NAME_PREFIX = 'rf-';
export const WEB_STORAGE_KEY_PREFIX = NAME_PREFIX;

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
  /** Web Lock compartilhado: alguma aba tem algo sem salvar (T-066). */
  unsavedLockName: 'rf-unsaved',
  /** Web Lock compartilhado: uma posse por janela aberta, para o "Reparar" (T-067). */
  openLockName: 'rf-open',
  /** Chaves de localStorage/sessionStorage. */
  webStorageKeyPrefix: WEB_STORAGE_KEY_PREFIX,
  /** localStorage: o tutorial já foi concluído, pulado ou dispensado (T-096). */
  tutorialSeenKey: `${WEB_STORAGE_KEY_PREFIX}tutorial-seen`,
  /** localStorage: versão dos termos aceita e data do aceite (T-102). */
  termsAcceptedKey: `${WEB_STORAGE_KEY_PREFIX}terms-accepted`,
  /** localStorage: "apagar tudo" foi confirmado e ainda não foi verificado (T-061, SEC-28). Sem dado pessoal. */
  erasePendingKey: `${WEB_STORAGE_KEY_PREFIX}erase-pending`,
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

/** Banco de cópia: versão própria (não é a do esquema), um store e um único registro (T-053). */
export const BACKUP_DB_VERSION = 1;
export const BACKUP_STORE = 'backup';
export const BACKUP_KEY = 'state';

/** Chaves fixas do store `kv`. */
export const KV_KEY = {
  settings: 'settings',
  usage: 'usage',
  meta: 'meta',
  device: 'device',
  /** Marcas dos lembretes da subrotina (T-078): chave própria, para a versão anterior continuar lendo `device`. */
  reminders: 'reminders',
  /** ID da cópia de segurança cuja substituição foi confirmada (SEC-34). */
  replaced: 'replaced',
} as const;

/** Nome de cache do build: `rf-<idDoBuild>`. */
export function cacheNameFor(buildId: string): string {
  return `${STORAGE_KEYS.cachePrefix}${buildId}`;
}
