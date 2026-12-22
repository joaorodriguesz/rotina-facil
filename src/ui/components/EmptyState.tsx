import type { IconDef } from '../icons/types';
import { Icon } from './Icon';

export function EmptyState({ icon, message, hint }: { icon: IconDef; message: string; hint: string }) {
  return (
    <div class="empty">
      <Icon icon={icon} />
      <p class="empty-message">{message}</p>
      <p class="hint">{hint}</p>
    </div>
  );
}
