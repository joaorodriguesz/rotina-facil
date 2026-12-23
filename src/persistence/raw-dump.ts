// Despejo bruto da recuperação (T-060; DATA_MODEL "rotinafacil-raw", SEC-35): conteúdo CRU de todos os stores e, se
// existir, do registro de cópia. Só lê; não decodifica (pode haver registro corrompido) e não é importável.
import type { DataError } from '../domain/model/data-error';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { dump, readRawBackup, type BackupEntry, type BackupOptions } from './backup';
import { mapIdbError } from './db';
import { openCurrent } from './migration';

export interface RawData {
  /** `null` = o banco principal não existe. */
  readonly database: { readonly version: number; readonly data: Readonly<Record<string, readonly BackupEntry[]>> } | null;
  /** `null` = não há cópia de segurança. */
  readonly backup: unknown;
}

export async function readRawData(options: BackupOptions = {}): Promise<Result<RawData, DataError>> {
  const factory = options.factory ?? globalThis.indexedDB;
  if (factory === undefined) return err({ code: 'DB_UNAVAILABLE' });
  const current = await openCurrent(factory);
  if (!current.ok) return current;
  const db = current.value;
  let database: RawData['database'] = null;
  try {
    if (db !== null) database = { version: db.version, data: await dump(db) };
  } catch (e) {
    return err(mapIdbError(e));
  } finally {
    db?.close();
  }
  // cópia ilegível não impede salvar o resto
  const backup = await readRawBackup(options);
  return ok({ database, backup: backup.ok ? (backup.value ?? null) : { unreadable: backup.error.code } });
}
