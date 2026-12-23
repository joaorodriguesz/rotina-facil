// Estado da abertura do banco (T-060; DATA_MODEL "Estratégia de migração", D-63): o que impede o app de abrir.
// Só memória. `failed` vale até a página ser recarregada.
import type { DataError } from '../domain/model/data-error';

export type StartupCause = 'migration' | 'not-verified' | 'newer' | 'other-window';
/** O que impede de abrir por causa do banco. */
export type RecoveryStartup = { readonly kind: 'blocked' } | { readonly kind: 'failed'; readonly cause: StartupCause };
export type Startup =
  | { readonly kind: 'ok' }
  | RecoveryStartup
  /** "Apagar tudo" confirmado e ainda não concluído nesta aba (T-061). */
  | { readonly kind: 'erase' }
  /** Outra aba está apagando (`erased: false`) ou já apagou. */
  | { readonly kind: 'elsewhere'; readonly erased: boolean };

/** Falha que não é de migração nem de versão (ex.: navegador sem banco) fica com o aviso de cada tela. */
export function startupFailure(error: DataError, migrating: boolean): Startup {
  if (error.code === 'NEWER_SCHEMA') return { kind: 'failed', cause: 'newer' };
  if (error.code === 'MIGRATION_FAILED') {
    const reason = error.details?.['reason'];
    const kept = reason === 'not_verified' || reason === 'unverified_copy' || reason === 'copy_unreadable';
    return { kind: 'failed', cause: kept ? 'not-verified' : 'migration' };
  }
  if (!migrating) return { kind: 'ok' };
  return { kind: 'failed', cause: error.code === 'READ_ONLY' ? 'other-window' : 'migration' };
}

let startup: Startup = { kind: 'ok' };
let fatal: DataError | null = null;
const listeners = new Set<(next: Startup) => void>();

export const getStartup = (): Startup => startup;
export const fatalStartupError = (): DataError | null => fatal;

export function setStartup(next: Startup, error?: DataError): void {
  // depois de "apagar tudo", uma abertura atrasada do banco não traz as telas de volta
  if (startup.kind === 'erase' && next.kind !== 'elsewhere') return;
  if (startup.kind === 'elsewhere' && next.kind !== 'elsewhere') return;
  startup = next;
  if (next.kind === 'failed') fatal = error ?? null;
  listeners.forEach((listener) => listener(next));
}

export function subscribeStartup(listener: (next: Startup) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
