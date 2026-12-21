// Catálogo fechado de cor e ícone dos tipos de rotina (T-004; D-34, D-40, ARCHITECTURE seção 8 e seção 9 item 5).
// Só identificadores: nunca valor livre vira classe CSS, cor ou ícone. Os valores visuais (hex, caminhos SVG)
// ficam na camada ui (src/ui/styles/type-palette.ts e src/ui/icons/), que usa estes tipos por `import type`.
// Quem usa: T-019 (tipos de rotina) e o decodificador de importação (rejeita id fora do catálogo).

export const COLOR_IDS = ['blue', 'purple', 'green', 'orange', 'slate'] as const;
export type ColorId = (typeof COLOR_IDS)[number];

export const TYPE_ICON_IDS = ['briefcase', 'book-open', 'dumbbell', 'user', 'shapes'] as const;
export type IconId = (typeof TYPE_ICON_IDS)[number];

export interface TypePreset {
  readonly key: 'work' | 'study' | 'training' | 'personal' | 'other';
  readonly colorId: ColorId;
  readonly iconId: IconId;
}

/** Os cinco tipos iniciais (D-34); "Outros" é o padrão não removível (RN-40..42). Nomes em pt-BR ficam no i18n. */
export const INITIAL_TYPE_PRESETS: readonly TypePreset[] = [
  { key: 'work', colorId: 'blue', iconId: 'briefcase' },
  { key: 'study', colorId: 'purple', iconId: 'book-open' },
  { key: 'training', colorId: 'green', iconId: 'dumbbell' },
  { key: 'personal', colorId: 'orange', iconId: 'user' },
  { key: 'other', colorId: 'slate', iconId: 'shapes' },
];

export function isColorId(value: unknown): value is ColorId {
  return typeof value === 'string' && (COLOR_IDS as readonly string[]).includes(value);
}

export function isIconId(value: unknown): value is IconId {
  return typeof value === 'string' && (TYPE_ICON_IDS as readonly string[]).includes(value);
}
