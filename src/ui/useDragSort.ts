// Arraste para reordenar uma lista pela alça (T-103), só com Pointer Events. Durante o arraste o DOM não muda de ordem:
// as linhas se deslocam por `--drag-y` (CSSOM, a CSP não admite atributo `style`) e a ordem é gravada ao soltar.
// `pointercancel`, perda da captura e Esc desistem sem gravar. Perto das bordas a página rola sozinha.
import { useEffect, useRef } from 'preact/hooks';
import type { RefObject } from 'preact';

/** Menos que isto ainda é toque, não arraste. */
const SLOP_PX = 6;
/** Arraste que não passou disto nem mudou a posição é toque com tremor: o menu abre. */
const TAP_PX = 16;
/** Faixa junto às bordas que rola a página. */
const EDGE_PX = 56;
const SCROLL_PX = 8;

export function useDragSort(list: RefObject<HTMLUListElement | null>, onDrop: (from: number, to: number) => void) {
  const stop = useRef<(() => void) | null>(null);
  const moved = useRef(false);
  const drop = useRef(onDrop);
  drop.current = onDrop;

  const reset = () => {
    list.current?.classList.remove('sorting');
    for (const row of Array.from(list.current?.children ?? []) as HTMLElement[]) {
      row.classList.remove('dragging');
      row.style.removeProperty('--drag-y');
    }
  };
  const cancel = () => stop.current?.();
  useEffect(() => cancel, []);

  const start = (event: PointerEvent, from: number) => {
    if (stop.current || !event.isPrimary || event.button !== 0) return;
    moved.current = false;
    const handle = event.currentTarget as HTMLElement;
    const pointer = event.pointerId;
    const startY = event.clientY + window.scrollY;
    const startClientY = event.clientY;
    let y = event.clientY;
    let farthest = 0;
    let to = from;
    let frame = 0;
    let rows: HTMLElement[] = [];
    let boxes: { top: number; height: number }[] = [];
    handle.setPointerCapture(pointer);

    const update = () => {
      const own = boxes[from]!;
      const last = boxes[boxes.length - 1]!;
      const dy = Math.min(Math.max(y + window.scrollY - startY, boxes[0]!.top - own.top), last.top + last.height - own.top - own.height);
      // passa de posição quando a borda da linha arrastada cruza o meio da vizinha (vale para alturas diferentes)
      to = from;
      boxes.forEach((box, i) => {
        const middle = box.top + box.height / 2;
        if (i < from && own.top + dy < middle) to -= 1;
        if (i > from && own.top + own.height + dy > middle) to += 1;
      });
      rows.forEach((row, i) => {
        const shift = i === from ? dy : i > from && i <= to ? -own.height : i < from && i >= to ? own.height : 0;
        row.style.setProperty('--drag-y', `${shift}px`);
      });
    };

    const scroll = () => {
      // o título fixo cobre o começo da tela e a barra de baixo, o fim
      // título que rolou para fora (não fixo) não conta
      const top = Math.max(0, document.querySelector('.top')?.getBoundingClientRect().bottom ?? 0);
      const bottom = document.querySelector('.nav')?.getBoundingClientRect().top ?? window.innerHeight;
      // só na direção do gesto: começar o arraste junto de uma borda não rola contra o dedo
      const step = y < top + EDGE_PX && y < startClientY ? -SCROLL_PX : y > bottom - EDGE_PX && y > startClientY ? SCROLL_PX : 0;
      if (step !== 0) {
        window.scrollBy(0, step);
        update();
      }
      frame = requestAnimationFrame(scroll);
    };

    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      y = e.clientY;
      farthest = Math.max(farthest, Math.abs(y + window.scrollY - startY));
      if (!moved.current) {
        if (Math.abs(y + window.scrollY - startY) < SLOP_PX || !list.current) return;
        moved.current = true;
        rows = Array.from(list.current.children) as HTMLElement[];
        boxes = rows.map((row) => {
          const rect = row.getBoundingClientRect();
          return { top: rect.top + window.scrollY, height: rect.height };
        });
        list.current.classList.add('sorting');
        rows[from]!.classList.add('dragging');
        frame = requestAnimationFrame(scroll);
      }
      update();
    };

    const end = (commit: boolean) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', abort);
      window.removeEventListener('keydown', key);
      handle.removeEventListener('lostpointercapture', abort);
      cancelAnimationFrame(frame);
      stop.current = null;
      // ao gravar, as linhas ficam onde estão até a lista nova chegar (quem chama usa `reset`)
      if (commit && moved.current && to !== from) drop.current(from, to);
      else {
        if (commit && farthest < TAP_PX) moved.current = false;
        reset();
      }
    };
    const up = (e: PointerEvent) => e.pointerId === pointer && end(true);
    const abort = (e: PointerEvent) => e.pointerId === pointer && end(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      moved.current = true; // soltar depois do Esc não é um toque
      end(false);
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', abort);
    window.addEventListener('keydown', key);
    handle.addEventListener('lostpointercapture', abort);
    stop.current = () => end(false);
  };

  /** O `click` que o navegador manda depois de um arraste não vale como toque (teclado chega com `detail` 0). */
  const isDragClick = (event: MouseEvent): boolean => event.detail !== 0 && moved.current;

  return { start, cancel, reset, isDragClick };
}
