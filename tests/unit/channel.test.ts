import { describe, expect, it, vi } from 'vitest';
import {
  CHANNEL_ACTIONS,
  CHANNEL_MESSAGE_TYPES,
  listenChannel,
  parseChannelMessage,
  postChannelMessage,
} from '../../src/persistence/channel';
import type { ChannelLike } from '../../src/persistence/channel';

function fakeChannel(): ChannelLike & { deliver(data: unknown): void; posted: unknown[]; closed: boolean } {
  const ch = {
    posted: [] as unknown[],
    closed: false,
    onmessage: null as ChannelLike['onmessage'],
    postMessage(m: unknown) {
      ch.posted.push(m);
    },
    close() {
      ch.closed = true;
    },
    deliver(data: unknown) {
      ch.onmessage?.({ data });
    },
  };
  return ch;
}

describe('SEC-07: mensagens do BroadcastChannel (lista fechada, só ação não destrutiva)', () => {
  it('aceita cada tipo da lista fechada', () => {
    for (const type of CHANNEL_MESSAGE_TYPES) expect(parseChannelMessage({ type })).toEqual({ type });
  });

  it('nenhum tipo nem ação da lista é destrutivo (sem apagar nem importar)', () => {
    expect([...CHANNEL_MESSAGE_TYPES]).toEqual(['close-connection', 'data-changed', 'data-erased']);
    for (const action of Object.values(CHANNEL_ACTIONS)) expect(['closeConnection', 'showReload']).toContain(action);
    expect(parseChannelMessage({ type: 'delete-all' })).toBeNull();
    expect(parseChannelMessage({ type: 'import' })).toBeNull();
    expect(parseChannelMessage({ type: 'erase' })).toBeNull();
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['texto', 'close-connection'],
    ['número', 1],
    ['lista', [{ type: 'data-changed' }]],
    ['objeto vazio', {}],
    ['tipo não texto', { type: 1 }],
    ['tipo inexistente', { type: 'whatever' }],
    ['chave extra', { type: 'data-changed', payload: 'x' }],
    ['protótipo trocado', Object.create({ type: 'data-changed' })],
    ['instância de classe', new (class M { type = 'data-changed'; })()],
  ])('ignora mensagem inválida: %s', (_name, data) => {
    expect(parseChannelMessage(data)).toBeNull();
  });

  it('aceita objeto sem protótipo com a forma exata', () => {
    const o = Object.create(null) as Record<string, unknown>;
    o.type = 'close-connection';
    expect(parseChannelMessage(o)).toEqual({ type: 'close-connection' });
  });

  it('listenChannel dispara só a ação não destrutiva e ignora mensagem inválida sem lançar', () => {
    const ch = fakeChannel();
    const onAction = vi.fn();
    const stop = listenChannel(ch, onAction);
    ch.deliver({ type: 'close-connection' });
    ch.deliver({ type: 'data-erased' });
    ch.deliver({ type: 'apagar tudo' });
    ch.deliver('lixo');
    expect(onAction.mock.calls.map((c) => c[0])).toEqual(['closeConnection', 'showReload']);
    stop();
    expect(ch.closed).toBe(true);
    expect(ch.onmessage).toBeNull();
  });

  it('postChannelMessage envia só { type }', () => {
    const ch = fakeChannel();
    postChannelMessage(ch, 'data-changed');
    expect(ch.posted).toEqual([{ type: 'data-changed' }]);
  });
});
