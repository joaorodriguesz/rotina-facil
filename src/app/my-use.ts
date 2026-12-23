// Tela 18 "Meu uso", base (T-045; RF-18, RN-76, SEC-30, SEC-32): o que se sabe sobre o armazenamento deste aparelho. Só lê.
import type { PersistResult } from '../domain/model/types';
import { persistRequest, storageUsage } from '../platform/storage-persist';
import { appDb } from './review';
import { loadPersistResult } from './storage-status';

export interface StorageReport {
  /** `not-asked`: ainda sem pedido; `unavailable`: o navegador não oferece o pedido. */
  readonly persist: PersistResult | 'not-asked' | 'unavailable';
  /** `null` = o navegador não informa. */
  readonly usedBytes: number | null;
}

/** `null` = não foi possível ler os dados do aparelho. */
export async function loadStorageReport(): Promise<StorageReport | null> {
  try {
    const db = await appDb();
    if (!db.ok) return null;
    const saved = await loadPersistResult(db.value);
    if (!saved.ok) return null;
    const persist = saved.value ?? (persistRequest() === null ? 'unavailable' : 'not-asked');
    return { persist, usedBytes: await storageUsage() };
  } catch {
    return null;
  }
}
