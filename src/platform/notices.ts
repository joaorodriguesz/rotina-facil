// Avisos do sistema dos lembretes (T-080; RF-28, D-41, D-47, SEC-32). Só pelo service worker, com o app aberto: não há
// push, servidor nem agendamento. A permissão é pedida apenas por `requestNoticePermission`, chamada num toque da pessoa.

export type NoticeState = 'default' | 'granted' | 'denied' | 'unavailable';

interface NoticeRegistration {
  getNotifications?(): Promise<readonly { readonly tag: string; close(): void }[]>;
  showNotification(title: string, options?: { tag?: string; renotify?: boolean }): Promise<void>;
}

export interface NoticeHost {
  Notification?: { readonly permission: string; requestPermission(): Promise<string> };
  navigator?: { serviceWorker?: { getRegistration(): Promise<NoticeRegistration | undefined> } };
}

const current = (): NoticeHost => globalThis as unknown as NoticeHost;

export function noticeState(host: NoticeHost = current()): NoticeState {
  const api = host.Notification;
  if (!api || !host.navigator?.serviceWorker) return 'unavailable';
  return api.permission === 'granted' || api.permission === 'denied' ? api.permission : 'default';
}

export async function requestNoticePermission(host: NoticeHost = current()): Promise<NoticeState> {
  if (noticeState(host) === 'default') await host.Notification!.requestPermission().catch(() => undefined);
  return noticeState(host);
}

/** Melhor esforço: sem permissão ou sem service worker registrado não faz nada. A mesma `tag` substitui o aviso anterior. */
export async function showNotice(title: string, tag: string, host: NoticeHost = current()): Promise<void> {
  if (noticeState(host) !== 'granted') return;
  try {
    const registration = await host.navigator!.serviceWorker!.getRegistration();
    await registration?.showNotification(title, { tag, renotify: true });
  } catch {
    // o navegador recusou: a faixa no app continua valendo
  }
}

export const NOTICE_TAG = 'rotinafacil-lembrete';

/** Fecha os avisos de lembrete já exibidos que `stale` aceitar (pela `tag`). Melhor esforço, sem pedir permissão. */
export async function closeNotices(stale: (tag: string) => boolean = () => true, host: NoticeHost = current()): Promise<void> {
  if (noticeState(host) !== 'granted') return;
  try {
    const registration = await host.navigator!.serviceWorker!.getRegistration();
    const open = (await registration?.getNotifications?.()) ?? [];
    for (const notice of open) if (notice.tag.startsWith(NOTICE_TAG) && stale(notice.tag)) notice.close();
  } catch {
    // o navegador recusou: o aviso fica até a pessoa dispensar
  }
}

/** O app está aberto, mas fora da vista (outra aba, outro app ou tela apagada). */
export const pageHidden = (): boolean => globalThis.document?.visibilityState === 'hidden';
