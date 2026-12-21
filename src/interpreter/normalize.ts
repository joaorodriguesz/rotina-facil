// Normalização para comparar (RN-30): minúsculas, sem acento, espaços colapsados e aparados.
// Mantém o mapa de posições para devolver o trecho de origem no texto original (ARCHITECTURE seção 6).
import type { Span } from './types';

export interface Normalized {
  readonly source: string;
  readonly text: string;
  /** map[i] = posição UTF-16 em `source` do caractere i de `text`. */
  readonly map: readonly number[];
}

const MARKS = /\p{M}/gu;

export function normalize(source: string): Normalized {
  const chars: string[] = [];
  const map: number[] = [];
  let pos = 0;
  let pendingSpace = -1;
  for (const ch of source) {
    const at = pos;
    pos += ch.length;
    if (/\s/u.test(ch)) {
      if (chars.length > 0 && pendingSpace < 0) pendingSpace = at;
      continue;
    }
    const flat = ch.toLowerCase().normalize('NFD').replace(MARKS, '');
    if (flat === '') continue;
    if (pendingSpace >= 0) {
      chars.push(' ');
      map.push(pendingSpace);
      pendingSpace = -1;
    }
    for (const c of flat) {
      for (let k = 0; k < c.length; k += 1) {
        chars.push(c[k] ?? '');
        map.push(at);
      }
    }
  }
  return { source, text: chars.join(''), map };
}

/** Trecho original de [from, to) do texto normalizado (to > from). */
export function spanOf(n: Normalized, from: number, to: number): Span {
  const last = Math.max(from, to - 1);
  const start = n.map[from] ?? 0;
  const lastAt = n.map[last] ?? start;
  // o último caractere original pode ter 2 unidades UTF-16 (par substituto)
  const code = n.source.codePointAt(lastAt) ?? 0;
  return [start, lastAt + (code > 0xffff ? 2 : 1)];
}
