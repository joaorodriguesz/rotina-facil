// Leitura de dias da semana (RF-03, RN-30): nomes completos e abreviados, "de X a Y", listas, "todo dia",
// "dias úteis", "fins de semana". Função pura. Fora do vocabulário: "Não entendi", nunca chute.
import type { DayOfWeek } from '../domain/time/calendar';
import { exceedsInputLimit, normalize, spanOf, tooLongSpan, type Normalized } from './normalize';
import type { Span } from './types';
import { DAY_GROUPS, DAY_NAMES, DAY_PREFIXES, LIST_WORDS, RANGE_WORDS } from './vocab/pt-BR/days';

export type DaysReading =
  | { readonly kind: 'days'; readonly days: readonly DayOfWeek[]; readonly origin: 'explicit'; readonly span: Span }
  | { readonly kind: 'unparsed'; readonly reason: string; readonly span: Span };

interface Token {
  readonly text: string;
  readonly from: number;
  readonly to: number;
}

const TOKEN_RE = /[a-z]+|\d+|[,\-–—/&+]/g;
const NAMES = new Map<string, DayOfWeek>(DAY_NAMES);
const LIST_SEPS = new Set(['/', '&', '+']);
const PREFIXES = DAY_PREFIXES.map((p) => p.split(' '));
const GROUPS = DAY_GROUPS.map(([p, d]) => [p.split(' '), d] as const);

function tokenize(n: Normalized): Token[] {
  return [...n.text.matchAll(TOKEN_RE)].map((m) => ({ text: m[0], from: m.index, to: m.index + m[0].length }));
}

type Parsed = { kind: 'days'; days: DayOfWeek[]; end: number } | { kind: 'unparsed'; reason: string; end: number };

function matchWords(t: readonly Token[], i: number, words: readonly string[]): boolean {
  return words.every((w, k) => t[i + k]?.text === w);
}

/** Nome do dia em i, com "-feira"/" feira" opcional. Devolve [dia, próximo índice]. */
function readName(t: readonly Token[], i: number): [DayOfWeek, number] | null {
  const day = NAMES.get(t[i]?.text ?? '');
  if (day === undefined) return null;
  let j = i + 1;
  if (t[j]?.text === 'feira') j += 1;
  else if (t[j]?.text === '-' && t[j + 1]?.text === 'feira') j += 2;
  return [day, j];
}

function readItem(t: readonly Token[], i: number): Parsed | null {
  const first = readName(t, i);
  if (!first) return null;
  const [d1, j] = first;
  const sep = t[j]?.text ?? '';
  if (RANGE_WORDS.includes(sep) || sep === '-' || sep === '–' || sep === '—') {
    const second = readName(t, j + 1);
    if (second) {
      const [d2, end] = second;
      if (d2 === d1) return { kind: 'unparsed', reason: 'range-same-day', end };
      if (d2 < d1) return { kind: 'unparsed', reason: 'range-backwards', end };
      const days: DayOfWeek[] = [];
      for (let d = d1; d <= d2; d += 1) days.push(d as DayOfWeek);
      return { kind: 'days', days, end };
    }
  }
  return { kind: 'days', days: [d1], end: j };
}

function readBody(t: readonly Token[], i: number): Parsed | null {
  for (const [words, days] of GROUPS) {
    if (matchWords(t, i, words)) return { kind: 'days', days: [...days], end: i + words.length };
  }
  const first = readItem(t, i);
  if (!first || first.kind === 'unparsed') return first;
  const days = new Set<DayOfWeek>(first.days);
  let end = first.end;
  for (;;) {
    let j = end;
    const s = t[j]?.text ?? '';
    if (s === ',') {
      j += 1;
      if (LIST_WORDS.includes(t[j]?.text ?? '')) j += 1;
    } else if (LIST_WORDS.includes(s) || LIST_SEPS.has(s)) j += 1;
    else break;
    const next = readItem(t, j);
    if (!next) break;
    if (next.kind === 'unparsed') return next;
    next.days.forEach((d) => days.add(d));
    end = next.end;
  }
  return { kind: 'days', days: [...days].sort((x, y) => x - y), end };
}

function readFrom(t: readonly Token[], i: number): Parsed | null {
  for (const words of PREFIXES) {
    if (matchWords(t, i, words)) {
      const r = readBody(t, i + words.length);
      if (r) return r;
    }
  }
  return readBody(t, i);
}

function toReading(n: Normalized, t: readonly Token[], i: number, p: Parsed): DaysReading {
  const span = spanOf(n, t[i]?.from ?? 0, t[p.end - 1]?.to ?? n.text.length);
  return p.kind === 'days' ? { kind: 'days', days: p.days as readonly DayOfWeek[], origin: 'explicit', span } : { kind: 'unparsed', reason: p.reason, span };
}

/** O texto inteiro deve ser a expressão de dias ("seg, qua e sex", "de segunda a sexta", "todo dia"). */
export function readDays(text: string): DaysReading {
  if (exceedsInputLimit(text)) return { kind: 'unparsed', reason: 'text-too-long', span: tooLongSpan() };
  const n = normalize(text);
  const t = tokenize(n);
  const whole = spanOf(n, 0, Math.max(n.text.length, 1));
  if (t.length === 0) return { kind: 'unparsed', reason: 'empty', span: whole };
  const p = readFrom(t, 0);
  if (!p) return { kind: 'unparsed', reason: 'not-days', span: whole };
  if (p.end !== t.length) return { kind: 'unparsed', reason: 'trailing-text', span: whole };
  return toReading(n, t, 0, p);
}

/**
 * Acha as expressões de dias dentro de uma frase, da esquerda para a direita, sem sobrepor.
 * "ter" sozinho, sem ponto, não conta (é o verbo; só vale em lista, intervalo ou com "-feira"/"feira").
 */
export function findDays(text: string): DaysReading[] {
  if (exceedsInputLimit(text)) return [{ kind: 'unparsed', reason: 'text-too-long', span: tooLongSpan() }];
  const n = normalize(text);
  const t = tokenize(n);
  const found: DaysReading[] = [];
  let i = 0;
  while (i < t.length) {
    const p = readFrom(t, i);
    if (p && !isBareVerbTer(n, t, i, p)) {
      found.push(toReading(n, t, i, p));
      i = Math.max(p.end, i + 1);
    } else i += 1;
  }
  return found;
}

function isBareVerbTer(n: Normalized, t: readonly Token[], i: number, p: Parsed): boolean {
  if (p.kind !== 'days' || p.end - i !== 1 || t[i]?.text !== 'ter') return false;
  return n.text[t[i]?.to ?? 0] !== '.';
}
