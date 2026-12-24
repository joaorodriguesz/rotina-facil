// Tela 18 "Meu uso" (T-045, T-049; RF-18, RF-23, RN-70, RN-76, SEC-30, SEC-32): armazenamento deste aparelho e semanas aceitas. Só lê.
import type { PersistResult } from '../domain/model/types';
import { useStats, type UseStats } from '../domain/rules/use-stats';
import { runTransaction } from '../persistence/db';
import { listWeeks } from '../persistence/repositories/weeks-repository';
import { systemClock, type Clock } from '../platform/clock';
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

/** Semanas aceitas e ajustes (RF-23 parte 2). `null` = não foi possível ler. Nada é gravado nem enviado (RN-70). */
export async function loadUseStats(clock: Clock = systemClock, open: typeof appDb = appDb): Promise<UseStats | null> {
  try {
    const db = await open();
    if (!db.ok) return null;
    const weeks = await listWeeks(db.value);
    if (!weeks.ok) return null;
    const settings = await runTransaction(db.value, [], 'readonly', (tx) => tx.settings());
    if (!settings.ok) return null;
    return useStats(weeks.value, clock.localNow().date, settings.value.weekStartDay);
  } catch {
    return null;
  }
}
