// Geometria pura da grade da semana (T-037; RF-13, RN-33). Sem DOM: minutos viram pixels.

/** 44 px por hora: bloco de 1 h já é um alvo de 44 px. */
export const PX_PER_HOUR = 44;
/** Altura mínima de um alvo (WCAG 2.2, 2.5.8): blocos menores crescem até aqui. */
export const MIN_BLOCK_PX = 24;
/** A partir daqui o bloco mostra o nome além do ícone. */
export const TITLE_MIN_PX = 44;
/** Menor desenho em que o ícone ainda se lê. */
export const ICON_MIN_PX = 14;
/** Abaixo disto o desenho usa borda fina e ícone menor. */
export const TINY_PX = 22;

export interface Span {
  readonly start: number;
  readonly end: number;
}

export interface Range {
  readonly from: number;
  readonly to: number;
}

const px = (minutes: number): number => (minutes * PX_PER_HOUR) / 60;

/** Horas inteiras que cobrem o dia ativo e todos os blocos. */
export function gridRange(spans: readonly Span[], activeStart: number, activeEnd: number): Range {
  const from = Math.min(activeStart, ...spans.map((s) => s.start));
  const to = Math.max(activeEnd, ...spans.map((s) => s.end));
  return { from: Math.floor(from / 60) * 60, to: Math.ceil(to / 60) * 60 };
}

export const gridHeight = (range: Range): number => px(range.to - range.from);

/** Marcas de hora à esquerda, de 2 em 2 horas. */
export function hourMarks(range: Range): readonly { readonly hour: number; readonly top: number }[] {
  const out: { hour: number; top: number }[] = [];
  for (let minute = range.from; minute < range.to; minute += 120) out.push({ hour: minute / 60, top: px(minute - range.from) });
  return out;
}

export interface Placed<T> {
  readonly item: T;
  /** Relativo ao topo do grupo. */
  readonly top: number;
  readonly height: number;
}

export interface Cluster<T> {
  readonly top: number;
  readonly height: number;
  readonly items: readonly Placed<T>[];
}

/**
 * Blocos de UM dia em grupos que não se tocam na tela: os que se cruzam (conflito) ou ficariam um sobre o outro por causa da
 * altura mínima viram um alvo só, que abre os detalhes de todos. Assim nenhum alvo encobre outro nem some.
 */
export function layoutDay<T extends Span>(spans: readonly T[], range: Range): readonly Cluster<T>[] {
  const total = gridHeight(range);
  const boxes = [...spans]
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map((item) => {
      const real = px(item.end - item.start);
      const size = Math.max(MIN_BLOCK_PX, real);
      const top = Math.max(0, Math.min(px(item.start - range.from), total - size));
      return { item, top, bottom: top + size, real };
    });
  const groups: (typeof boxes)[] = [];
  let bottom = -1;
  for (const box of boxes) {
    if (box.top < bottom) groups[groups.length - 1]!.push(box);
    else groups.push([box]);
    bottom = Math.max(bottom, box.bottom);
  }
  return groups.map((group) => {
    const top = Math.min(...group.map((b) => b.top));
    const height = Math.max(...group.map((b) => b.bottom)) - top;
    // um só, ou um punhado de curtos sem lugar para ícone na posição real: dividem o alvo por igual
    const even = group.length === 1 || group.every((b) => b.real < ICON_MIN_PX);
    const items = even
      ? group.map((b, i) => ({ item: b.item, top: (i * height) / group.length, height: height / group.length }))
      : group.map((b) => {
            const itemTop = Math.max(0, px(b.item.start - range.from) - top);
            return { item: b.item, top: itemTop, height: Math.min(b.real, height - itemTop) };
          });
    return { top, height, items };
  });
}
