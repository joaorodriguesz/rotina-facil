import type { IconDef } from '../icons/types';

/** Ícone decorativo: o nome acessível vem sempre do texto ao lado. */
export function Icon({ icon }: { icon: IconDef }) {
  return (
    <svg class="icon" viewBox={icon.viewBox} aria-hidden="true" focusable="false">
      <path d={icon.path} />
    </svg>
  );
}
