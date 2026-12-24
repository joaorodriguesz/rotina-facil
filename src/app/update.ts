// Atualização só por toque (T-066; SEC-13, RN-74, ARCHITECTURE seção 10). Liga o registro do service worker (`pwa`,
// ligado em main.tsx) à tela. Só memória, mais um lock compartilhado que diz às outras abas "aqui há algo sem salvar".
import { STORAGE_KEYS } from '../persistence/storage-keys';
import { getEntry, subscribeEntry } from './entry';
import { retireForUpdate } from './storage-status';

declare const __APP_VERSION__: string;
/** Versão deste pacote (`versão+commit`), a mesma que vai no arquivo exportado. */
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0-dev';

/** `unsaved`: a pessoa tocou, mas há algo sem salvar nesta ou em outra aba. */
export type UpdateStatus = 'none' | 'available' | 'applying' | 'unsaved';

let status: UpdateStatus = 'none';
let apply: (() => void) | null = null;
const listeners = new Set<(next: UpdateStatus) => void>();

export const getUpdateStatus = (): UpdateStatus => status;

export function subscribeUpdate(listener: (next: UpdateStatus) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function publish(next: UpdateStatus): void {
  status = next;
  listeners.forEach((listener) => listener(status));
}

// Algo sem salvar: formulários abertos (um objeto por formulário) e o texto ou a revisão da entrada, que ficam só em
// memória mesmo depois de trocar de tela.
const forms = new Set<object>();
const entryUnsaved = (): boolean => getEntry().step !== 'saved' && getEntry().text.trim() !== '';
export const hasUnsaved = (): boolean => forms.size > 0 || entryUnsaved();

let release: (() => void) | null = null;

/** Segura o lock compartilhado enquanto houver algo sem salvar; o navegador o solta sozinho se a aba fechar. */
function syncLock(): void {
  const locks = globalThis.navigator?.locks;
  if (locks === undefined) return;
  if (!hasUnsaved()) {
    release?.();
    release = null;
  } else if (release === null) {
    const held = new Promise<void>((resolve) => (release = resolve));
    void locks.request(STORAGE_KEYS.unsavedLockName, { mode: 'shared' }, () => held).catch(() => undefined);
  }
}
subscribeEntry(syncLock);

/** Marca um formulário como não salvo; devolve a função que desfaz a marca. */
export function markUnsaved(): () => void {
  const form = {};
  forms.add(form);
  syncLock();
  return () => {
    forms.delete(form);
    syncLock();
  };
}

/** Há um formulário aberto com mudança nesta aba (o texto guardado da entrada não conta). */
export const hasOpenForm = (): boolean => forms.size > 0;

/** Há algo sem salvar nesta ou em outra aba. */
export async function unsavedAnywhere(): Promise<boolean> {
  if (hasUnsaved()) return true;
  try {
    const held = (await globalThis.navigator?.locks?.query())?.held ?? [];
    return held.some((lock) => lock.name === STORAGE_KEYS.unsavedLockName);
  } catch {
    return false; // sem consulta: a outra aba ainda se protege em `versionSwitched`
  }
}

/** Há uma versão nova esperando; `activate` pede a troca. */
export function offerUpdate(activate: () => void): void {
  apply = activate;
  if (status !== 'applying') publish('available');
}

/** O toque da pessoa em "Atualizar". */
export async function requestUpdate(): Promise<void> {
  if (apply === null || status === 'applying') return;
  if (await unsavedAnywhere()) return publish('unsaved');
  publish('applying');
  apply();
}

/**
 * A versão nova passou a valer. Aba sem nada a perder recarrega; com algo sem salvar (ou quando não dá para recarregar
 * sem a pessoa pedir, `mayReload`) fica na tela, só para leitura, e não grava mais com o código antigo.
 */
export function versionSwitched(mayReload: boolean, reload: () => void = () => window.location.reload()): void {
  if (mayReload && !hasUnsaved()) {
    // outra navegação pode cancelar o recarregamento (ex.: toque num link no mesmo instante): o botão fica para repetir
    apply = reload;
    publish('available');
    return reload();
  }
  publish('none');
  retireForUpdate();
}
