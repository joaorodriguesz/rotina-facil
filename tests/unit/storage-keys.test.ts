import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripSource, walkSources } from '../../scripts/lib/static-common.mjs';
import { DB_VERSION, KV_KEY, STORAGE_KEYS, STORE, cacheNameFor } from '../../src/persistence/storage-keys';

const SRC = resolve(__dirname, '..', '..', 'src');
const HOME = resolve(SRC, 'persistence', 'storage-keys.ts');

// Nome de armazenamento escrito como texto fora de storage-keys.ts: prefixo `rf-` em qualquer string
// ou nome de banco, cache, canal e lock passados como literal às APIs do navegador.
const LITERAL_PREFIX = /(['"`])rf-[^'"`\n]*\1/;
const LITERAL_API = /\b(?:indexedDB\s*\.\s*open|BroadcastChannel|caches\s*\.\s*(?:open|delete)|locks\s*\.\s*request|localStorage\s*\.\s*\w+|sessionStorage\s*\.\s*\w+)\s*\(\s*(['"`])/;

export function offendingLines(source: string): string[] {
  const { text } = stripSource(source);
  return text.split(/\r?\n/).filter((line) => LITERAL_PREFIX.test(line) || LITERAL_API.test(line));
}

describe('SEC-07: storage-keys.ts é a única fonte de nomes (prefixo rf-)', () => {
  it('banco, cópia, cache, canal e lock começam com rf-', () => {
    for (const name of [STORAGE_KEYS.dbName, STORAGE_KEYS.backupDbName, STORAGE_KEYS.cachePrefix, STORAGE_KEYS.channelName, STORAGE_KEYS.writerLockName, STORAGE_KEYS.unsavedLockName]) {
      expect(name.startsWith('rf-')).toBe(true);
    }
    expect(STORAGE_KEYS.dbName).toBe('rf-rotinafacil');
    expect(STORAGE_KEYS.backupDbName).toBe('rf-rotinafacil-backup');
    expect(cacheNameFor('abc123')).toBe('rf-abc123');
    expect(STORAGE_KEYS.webStorageKeyPrefix).toBe('rf-'); // D-67: um prefixo só, também no Web Storage
    expect(DB_VERSION).toBe(1);
  });

  it('os stores e as chaves kv são os do DATA_MODEL', () => {
    expect(Object.values(STORE).sort()).toEqual(['activities', 'fixed', 'kv', 'subroutine_items', 'tasks', 'types', 'weeks']);
    expect(Object.values(KV_KEY).sort()).toEqual(['device', 'meta', 'reminders', 'replaced', 'settings', 'usage']);
  });

  it('nenhum arquivo de src/ (fora de storage-keys.ts) tem nome de armazenamento literal', () => {
    const offenders: string[] = [];
    let scanned = 0;
    for (const file of walkSources(SRC)) {
      if (resolve(file) === HOME) continue;
      scanned += 1;
      for (const line of offendingLines(readFileSync(file, 'utf8'))) offenders.push(`${file}: ${line.trim()}`);
    }
    expect(scanned).toBeGreaterThan(10);
    expect(offenders).toEqual([]);
  });

  it('o detector pega os casos que deve pegar e ignora comentário', () => {
    expect(offendingLines("const n = 'rf-rotinafacil';")).toHaveLength(1);
    expect(offendingLines('indexedDB.open("outro", 1);')).toHaveLength(1);
    expect(offendingLines("new BroadcastChannel('x');")).toHaveLength(1);
    expect(offendingLines("navigator.locks.request('x', fn);")).toHaveLength(1);
    expect(offendingLines("localStorage.getItem('rf-algo');")).not.toHaveLength(0);
    expect(offendingLines('indexedDB.open(STORAGE_KEYS.dbName, 1);')).toHaveLength(0);
    expect(offendingLines("// 'rf-rotinafacil' só em comentário\nconst a = 1;")).toHaveLength(0);
  });
});
