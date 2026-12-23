// `navigator.storage.persist()` (T-044; SEC-32, RN-76). O navegador decide: `false` é resposta normal.

/** `null` = o navegador não oferece o pedido. */
export function persistRequest(storage: Partial<StorageManager> | undefined = globalThis.navigator?.storage): (() => Promise<boolean>) | null {
  return typeof storage?.persist === 'function' ? () => storage.persist!() : null;
}

/** Bytes em uso segundo o navegador (estimativa do endereço inteiro); `null` = não informado. Nada sai do aparelho. */
export async function storageUsage(storage: Partial<StorageManager> | undefined = globalThis.navigator?.storage): Promise<number | null> {
  try {
    const usage = typeof storage?.estimate === 'function' ? (await storage.estimate()).usage : undefined;
    return typeof usage === 'number' && usage >= 0 ? usage : null;
  } catch {
    return null;
  }
}
