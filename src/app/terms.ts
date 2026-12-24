// Aceite dos termos de uso e privacidade (T-102). A versão aceita e a data e hora ficam só no localStorage do aparelho; "apagar tudo" a
// limpa com as demais chaves `rf-*`. Qualquer mudança no texto (`terms.*`) troca a versão e pede o aceite de novo.
import { STORAGE_KEYS } from '../persistence/storage-keys';

export const TERMS_VERSION = '1';

/** Sem acesso ao armazenamento, o aceite não é presumido. */
export function termsAccepted(): boolean {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.termsAcceptedKey) ?? 'null') as { version?: unknown } | null;
    return stored?.version === TERMS_VERSION;
  } catch {
    return false;
  }
}

export function acceptTerms(): void {
  try {
    localStorage.setItem(STORAGE_KEYS.termsAcceptedKey, JSON.stringify({ version: TERMS_VERSION, at: new Date().toISOString() }));
  } catch {
    // armazenamento bloqueado: o aceite vale até a página ser recarregada
  }
}

/** Aceite dado em outra aba. Só libera: apagar os dados tem o próprio caminho (RN-84). */
export function watchTermsAccepted(onAccepted: () => void): () => void {
  const changed = () => {
    if (termsAccepted()) onAccepted();
  };
  window.addEventListener('storage', changed);
  return () => window.removeEventListener('storage', changed);
}
