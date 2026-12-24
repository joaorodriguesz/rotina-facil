// Convite para o piloto (T-101): só o texto fixo recebido, nada dos dados da pessoa. Só chame a partir de um toque.
import { copyText, shareLink } from '../platform/file-io';

export type InviteOutcome = 'shared' | 'cancelled' | 'copied' | 'failed';

/** Compartilha pelo aparelho; sem suporte ou em caso de falha, copia. Quem cancela não recebe cópia. */
export async function sendInvite(invite: { title: string; text: string; url: string }): Promise<InviteOutcome> {
  const outcome = await shareLink(invite);
  if (outcome !== 'failed') return outcome;
  return (await copyText(`${invite.text}\n${invite.url}`)) ? 'copied' : 'failed';
}
