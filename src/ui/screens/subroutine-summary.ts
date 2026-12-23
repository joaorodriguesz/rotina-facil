// "2 pendentes de 3" ou "vazia": o mesmo texto nos cartões do Dia, em Tipos e na própria lista.
import type { Progress } from '../../app/subroutine';
import { t } from '../i18n/pt-BR';

export function progressLabel(progress: Progress | undefined): string {
  if (!progress) return t('subroutine.none');
  return t(progress.pending === 1 ? 'subroutine.count.one' : 'subroutine.count.other', { pending: progress.pending, total: progress.total });
}
