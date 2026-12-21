// Mensagens do BroadcastChannel (T-017; ARCHITECTURE seção 8, SEC-07, R13).
// O canal é da ORIGEM inteira: qualquer página do mesmo domínio pode postar nele. Por isso a mensagem tem `type` de uma
// lista fechada, forma exata e só causa ações NÃO destrutivas (fechar a conexão, mostrar "recarregue"). Nunca "apagar"
// nem "importar": não existe tipo de mensagem que dispare isso.
export const CHANNEL_MESSAGE_TYPES = ['close-connection', 'data-changed', 'data-erased'] as const;
export type ChannelMessageType = (typeof CHANNEL_MESSAGE_TYPES)[number];

export interface ChannelMessage {
  readonly type: ChannelMessageType;
}

/** O que quem recebe faz com cada tipo. Toda ação aqui é não destrutiva por construção. */
export const CHANNEL_ACTIONS = {
  'close-connection': 'closeConnection',
  'data-changed': 'showReload',
  'data-erased': 'showReload',
} as const satisfies Record<ChannelMessageType, 'closeConnection' | 'showReload'>;
export type ChannelAction = (typeof CHANNEL_ACTIONS)[ChannelMessageType];

/** Valida o que chegou do canal: objeto simples com SÓ a chave `type` de lista fechada; senão `null` (ignorar). */
export function parseChannelMessage(data: unknown): ChannelMessage | null {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const proto: unknown = Object.getPrototypeOf(data);
  if (proto !== Object.prototype && proto !== null) return null;
  const keys = Object.keys(data);
  if (keys.length !== 1 || keys[0] !== 'type' || !Object.hasOwn(data, 'type')) return null;
  const type = (data as { type: unknown }).type;
  const found = CHANNEL_MESSAGE_TYPES.find((t) => t === type);
  return found === undefined ? null : { type: found };
}

/** Forma mínima do `BroadcastChannel` usada aqui (permite um falso nos testes). */
export interface ChannelLike {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  close(): void;
}

/** Liga o canal: mensagens inválidas são ignoradas em silêncio (sem lançar, sem registrar o conteúdo). */
export function listenChannel(channel: ChannelLike, onAction: (action: ChannelAction, message: ChannelMessage) => void): () => void {
  channel.onmessage = (event) => {
    const message = parseChannelMessage(event.data);
    if (message !== null) onAction(CHANNEL_ACTIONS[message.type], message);
  };
  return () => {
    channel.onmessage = null;
    channel.close();
  };
}

export function postChannelMessage(channel: ChannelLike, type: ChannelMessageType): void {
  channel.postMessage({ type });
}
