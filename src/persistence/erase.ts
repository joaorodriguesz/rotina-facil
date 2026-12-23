// "Apagar tudo": remove os dois bancos e confere que sumiram (T-061; D-32, SEC-28, SEC-34).
// A cópia vai primeiro: assim nunca sobra o principal apagado e a cópia com dados. Repetir é seguro.
// `deleteDatabase` não se cancela: depois do prazo o pedido continua na fila do navegador e é reaproveitado na tentativa
// seguinte (um segundo pedido ficaria atrás do primeiro, sem evento nenhum).
import type { DataError, DataErrorCode } from '../domain/model/data-error';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { STORAGE_KEYS } from './storage-keys';

export interface EraseOptions {
  readonly factory?: IDBFactory | undefined;
  /** Espera máxima por remoção e por conferência. */
  readonly timeoutMs?: number | undefined;
  /** Outra janela segura o banco: é espera, ainda não é falha. */
  readonly onBlocked?: (() => void) | undefined;
}

/** `copy` = nada foi confirmado como apagado; `data` = a cópia já não existe, falta o banco principal. */
export type EraseStage = 'copy' | 'data';

const TIMEOUT_MS = 5000;

interface Removal {
  readonly done: Promise<boolean>;
  blocked: boolean;
  onBlocked?: (() => void) | undefined;
}

const removals = new WeakMap<IDBFactory, Map<string, Removal>>();

function removal(factory: IDBFactory, name: string): Removal {
  const byName = removals.get(factory) ?? new Map<string, Removal>();
  removals.set(factory, byName);
  const running = byName.get(name);
  if (running) return running;
  const request = factory.deleteDatabase(name);
  const entry: Removal = {
    done: new Promise<boolean>((resolve) => {
      const finish = (removed: boolean): void => {
        byName.delete(name);
        resolve(removed);
      };
      request.onsuccess = () => finish(true);
      request.onerror = (event) => {
        event.preventDefault();
        finish(false);
      };
    }),
    blocked: false,
  };
  request.onblocked = () => {
    entry.blocked = true;
    entry.onBlocked?.();
  };
  byName.set(name, entry);
  return entry;
}

/** `true` = não existe (e continua sem existir: a abertura que o criaria é abortada). */
function absent(factory: IDBFactory, name: string): Promise<boolean> {
  return new Promise((resolve) => {
    let created = false;
    const request = factory.open(name);
    request.onupgradeneeded = () => {
      created = true;
      request.transaction?.abort();
    };
    request.onsuccess = () => {
      request.result.close();
      resolve(false);
    };
    request.onerror = (event) => {
      event.preventDefault();
      resolve(created);
    };
  });
}

/** `null` = o prazo acabou. */
function within<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export async function eraseDatabases(options: EraseOptions = {}): Promise<Result<void, DataError>> {
  const factory = options.factory ?? globalThis.indexedDB;
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  let stage: EraseStage = 'copy';
  const fail = (code: DataErrorCode) => err<DataError>({ code, details: { stage } });
  if (factory === undefined) return fail('DELETE_NOT_VERIFIED');
  try {
    for (const [next, name] of [
      ['copy', STORAGE_KEYS.backupDbName],
      ['data', STORAGE_KEYS.dbName],
    ] as const) {
      stage = next;
      const running = removal(factory, name);
      running.onBlocked = options.onBlocked;
      if (running.blocked) options.onBlocked?.();
      const removed = await within(running.done, timeoutMs);
      if (removed === null) return fail('DELETE_BLOCKED');
      if (!removed || (await within(absent(factory, name), timeoutMs)) !== true) return fail('DELETE_NOT_VERIFIED');
    }
    // a cópia é conferida de novo: algo pode tê-la recriado enquanto o principal saía
    stage = 'copy';
    if ((await within(absent(factory, STORAGE_KEYS.backupDbName), timeoutMs)) !== true) return fail('DELETE_NOT_VERIFIED');
    return ok(undefined);
  } catch {
    return fail('DELETE_NOT_VERIFIED');
  }
}
