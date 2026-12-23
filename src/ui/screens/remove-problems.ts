// Mensagem de cada motivo de uma remoção recusada (telas 11 e "Meus itens").
import type { RemoveProblem } from '../../app/items';
import type { MessageKey } from '../i18n/pt-BR';

export const REMOVE_PROBLEMS: Record<RemoveProblem, MessageKey> = {
  'read-only': 'storage.readOnlyWrite',
  full: 'review.full',
  gone: 'items.gone',
  frozen: 'adjust.error.WEEK_FROZEN',
  failed: 'items.removeFailed',
};
