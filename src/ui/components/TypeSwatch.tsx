// Ícone do tipo com a contagem de pendentes do bloco ativo (T-079; RF-29, RN-82): vale onde o número no ícone do app não
// existe. O número é enfeite para o leitor de tela: a linha ao lado já diz quantos itens faltam.
import type { ColorId, IconId } from '../../domain/model/type-catalog';
import { TYPE_ICONS } from '../screens/ItemFields';
import { Icon } from './Icon';

export function TypeSwatch({ colorId, iconId, count }: { colorId: ColorId; iconId: IconId; count: number | undefined }) {
  return (
    <span class={`swatch c-${colorId}`}>
      <Icon icon={TYPE_ICONS[iconId]} />
      {count !== undefined && (
        <span class="type-count" aria-hidden="true">
          {count}
        </span>
      )}
    </span>
  );
}
