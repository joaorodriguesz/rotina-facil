// Paleta fechada por tipo de rotina (T-004; D-34, UX_UI_SPECIFICATION "Cores por tipo de rotina").
// Contraste conferido por tests/unit/type-palette.test.mjs (razão WCAG calculada, mínimos 4,5:1 texto e 3:1 gráficos);
// resultado registrado em docs/ux/TYPE_PALETTE_CONTRAST.md. Cor nunca sozinha: todo tipo tem ícone e nome (D-34).
import type { ColorId, IconId } from '../../domain/model/type-catalog';

export interface TypeColor {
  /** Fixo: fundo sólido com texto/ícone branco; também a borda tracejada da sessão. */
  readonly strong: string;
  /** Sessão: fundo claro. */
  readonly soft: string;
  /** Texto sobre o fundo claro. */
  readonly onSoft: string;
}

export const TYPE_COLORS = {
  blue: { strong: '#1d4ed8', soft: '#dbeafe', onSoft: '#1e3a8a' },
  purple: { strong: '#6d28d9', soft: '#ede9fe', onSoft: '#4c1d95' },
  green: { strong: '#15803d', soft: '#dcfce7', onSoft: '#14532d' },
  orange: { strong: '#b45309', soft: '#ffedd5', onSoft: '#7c2d12' },
  slate: { strong: '#475569', soft: '#e2e8f0', onSoft: '#1e293b' },
} as const satisfies Record<ColorId, TypeColor>;

/** Ícone Font Awesome (nome do arquivo em fa-solid.ts) de cada iconId do catálogo. */
export const TYPE_ICON_NAMES = {
  briefcase: 'briefcase',
  'book-open': 'book-open',
  dumbbell: 'dumbbell',
  user: 'user',
  shapes: 'shapes',
} as const satisfies Record<IconId, string>;

export const PAGE_BACKGROUND = '#f8fafc';
export const WHITE = '#ffffff';
