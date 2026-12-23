// `navigator.storage.persist()` (T-044; SEC-32, RN-76). O navegador decide: `false` é resposta normal.

/** `null` = o navegador não oferece o pedido. */
export function persistRequest(storage: Partial<StorageManager> | undefined = globalThis.navigator?.storage): (() => Promise<boolean>) | null {
  return typeof storage?.persist === 'function' ? () => storage.persist!() : null;
}
