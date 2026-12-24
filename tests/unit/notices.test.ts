// T-080 (M1 da revisão de segurança): avisos já exibidos são fechados quando deixam de valer.
import { describe, expect, it } from 'vitest';
import { closeNotices, type NoticeHost } from '../../src/platform/notices';

function host(permission: string, tags: readonly string[]) {
  const closed: string[] = [];
  const value: NoticeHost = {
    Notification: { permission, requestPermission: async () => permission },
    navigator: {
      serviceWorker: {
        getRegistration: async () => ({
          showNotification: async () => undefined,
          getNotifications: async () => tags.map((tag) => ({ tag, close: () => void closed.push(tag) })),
        }),
      },
    },
  };
  return { value, closed };
}

describe('closeNotices', () => {
  const tags = ['rotinafacil-lembrete', 'rotinafacil-lembrete-1', 'rotinafacil-lembrete-2', 'outro'];

  it('fecha só os avisos de lembrete que já não valem', async () => {
    const all = host('granted', tags);
    await closeNotices(undefined, all.value);
    expect(all.closed).toEqual(tags.slice(0, 3));
    const some = host('granted', tags);
    await closeNotices((tag) => tag === 'rotinafacil-lembrete-2', some.value);
    expect(some.closed).toEqual(['rotinafacil-lembrete-2']);
  });

  it('sem permissão, ou com o navegador recusando, não faz nada e não quebra', async () => {
    const denied = host('denied', tags);
    await closeNotices(undefined, denied.value);
    expect(denied.closed).toEqual([]);
    const broken = host('granted', tags).value;
    broken.navigator!.serviceWorker!.getRegistration = () => Promise.reject(new Error('x'));
    await expect(closeNotices(undefined, broken)).resolves.toBeUndefined();
  });
});
