// O resultado da importação atravessa o recarregamento na própria entrada do histórico: nada vai para o armazenamento.
const NOTICES = ['ok', 'backup-pending', 'unverified', 'erased'] as const;
export type ImportNotice = (typeof NOTICES)[number];

/** Os dados foram substituídos: recarrega na Semana, sem nada antigo em memória (T-057, M5). */
export function reloadAfterImport(notice: ImportNotice, hash = '#/semana'): void {
  window.history.replaceState({ previous: false, imported: notice }, '', hash);
  window.location.reload();
}

/** Lê uma vez e apaga a marca. */
export function takeImportNotice(): ImportNotice | null {
  const marked = (window.history.state as { imported?: unknown } | null)?.imported;
  const found = NOTICES.find((n) => n === marked) ?? null;
  if (found) window.history.replaceState({ previous: false }, '');
  return found;
}
