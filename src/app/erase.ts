// "Apagar todos os meus dados" (T-061; RF-19, D-32, SEC-28, RN-84). Só a aba escritora apaga.
// A marca de pendência é gravada antes de tudo e só sai depois de os bancos serem conferidos: enquanto ela existir, o
// app não abre o banco nem mostra dados, mesmo depois de fechar e abrir de novo.
import { eraseDatabases, type EraseOptions, type EraseStage } from '../persistence/erase';
import { postChannelMessage, type ChannelLike, type ChannelMessageType } from '../persistence/channel';
import { STORAGE_KEYS } from '../persistence/storage-keys';
import { claimWriterRole } from './storage-status';

export type { EraseStage };

export type EraseOutcome =
  | { readonly kind: 'done' }
  /** Outra janela é a escritora: esta não apaga nada. */
  | { readonly kind: 'read-only' }
  | { readonly kind: 'failed'; readonly blocked: boolean; readonly stage: EraseStage };

export interface EraseAllOptions extends EraseOptions {
  readonly claim?: () => Promise<boolean>;
  readonly notify?: (type: ChannelMessageType) => void;
}

export function erasePending(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.erasePendingKey) !== null;
  } catch {
    return false;
  }
}

function markPending(): void {
  try {
    localStorage.setItem(STORAGE_KEYS.erasePendingKey, '1');
  } catch {
    // armazenamento bloqueado ou cheio: apaga mesmo assim, sem retomada automática
  }
}

/** Chaves `rf-*` do localStorage e do sessionStorage. A marca de pendência sai por último. */
function clearWebStorage(): void {
  for (const area of [() => localStorage, () => sessionStorage]) {
    try {
      const storage = area();
      const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
      for (const key of keys) {
        if (key?.startsWith(STORAGE_KEYS.webStorageKeyPrefix) && key !== STORAGE_KEYS.erasePendingKey) storage.removeItem(key);
      }
    } catch {
      // sem acesso: não há o que limpar
    }
  }
  try {
    localStorage.removeItem(STORAGE_KEYS.erasePendingKey);
  } catch {
    // idem
  }
}

/** Selo do ícone e avisos abertos. Melhor esforço, sem esperar: nenhum dos dois guarda a agenda. */
function clearNotices(): void {
  const nav = globalThis.navigator as
    | (Navigator & { clearAppBadge?: () => Promise<void> })
    | undefined;
  void nav?.clearAppBadge?.().catch(() => undefined);
  void nav?.serviceWorker
    ?.getRegistration()
    .then((registration) => registration?.getNotifications())
    .then((open) => open?.forEach((notification) => notification.close()))
    .catch(() => undefined);
}

function notifyTabs(type: ChannelMessageType): void {
  if (typeof BroadcastChannel !== 'function') return;
  const channel = new BroadcastChannel(STORAGE_KEYS.channelName) as ChannelLike;
  postChannelMessage(channel, type);
  channel.close();
}

/** Só depois do "sim" da pessoa (ou para terminar um apagar já confirmado). */
export async function eraseEverything({ claim = claimWriterRole, notify = notifyTabs, ...options }: EraseAllOptions = {}): Promise<EraseOutcome> {
  if (!(await claim())) return { kind: 'read-only' };
  markPending();
  const tell = (type: ChannelMessageType): void => {
    try {
      notify(type);
    } catch {
      // o aviso às outras abas é melhor esforço
    }
  };
  tell('close-connection');
  const erased = await eraseDatabases(options);
  if (!erased.ok) {
    return { kind: 'failed', blocked: erased.error.code === 'DELETE_BLOCKED', stage: erased.error.details?.['stage'] === 'data' ? 'data' : 'copy' };
  }
  clearWebStorage();
  clearNotices();
  tell('data-erased');
  return { kind: 'done' };
}
