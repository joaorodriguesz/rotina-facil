// Leitura de horas pela tabela de RN-34 (T-020). Função pura. Nunca chuta (D-22, D-26):
// horário só é aceito se inequívoco; 1..12 sem marcador PERGUNTA o período; o resto é "Não entendi".
// Não arredonda à grade (RN-02, T-021) e não decide duração nem dia.
import { exceedsInputLimit, normalize, spanOf, tooLongSpan, type Normalized } from './normalize';
import type { MinuteOfDay, NoteCode, Span } from './types';
import { FRACTION_WORDS, HOUR_WORDS } from './vocab/pt-BR/numbers';
import { MIDDAY_PHRASE, MIDNIGHT_PHRASE, PERIOD_MARKERS, type PeriodMarker } from './vocab/pt-BR/periods';

export type TimeRole = 'start' | 'end';

export type TimeReading =
  | { readonly kind: 'time'; readonly minutes: MinuteOfDay; readonly origin: 'explicit' | 'deduced'; readonly span: Span; readonly note?: NoteCode }
  | { readonly kind: 'ask'; readonly reason: 'no-marker' | 'marker-out-of-range'; readonly candidates: readonly MinuteOfDay[]; readonly span: Span }
  | { readonly kind: 'unparsed'; readonly reason: string; readonly span: Span };

export type TimeRangeReading =
  | { readonly kind: 'range'; readonly start: TimeReading; readonly end: TimeReading; readonly span: Span }
  | { readonly kind: 'unparsed'; readonly reason: string; readonly span: Span };

const escapeAlt = (words: readonly string[]): string => [...words].sort((a, b) => b.length - a.length).join('|');
const HOUR_ALT = escapeAlt(HOUR_WORDS.map(([w]) => w));
const FRAC_ALT = escapeAlt(FRACTION_WORDS.map(([w]) => w));
const MARK_ALT = escapeAlt(PERIOD_MARKERS.map((m) => m.phrase));
const TIME_RE = new RegExp(
  `^(?:(?<mid>${MIDDAY_PHRASE}|${MIDNIGHT_PHRASE})|(?<h>\\d{1,2}|${HOUR_ALT})(?<sep> ?(?<unit>:|hs?) ?(?<m>\\d{2})?)?)(?: e (?<frac>${FRAC_ALT}))?(?: (?<mark>${MARK_ALT}))?$`,
);
const PREFIX_RE = /^(?:as|a|ao|das|de|do)\s+/;

const WORD_VALUES = new Map<string, number>(HOUR_WORDS);
const FRAC_VALUES = new Map<string, number>(FRACTION_WORDS);
const MARKERS = new Map<string, PeriodMarker>(PERIOD_MARKERS.map((m) => [m.phrase, m]));

interface Single {
  readonly reading: TimeReading;
  readonly marker: PeriodMarker | null;
  readonly hour: number;
  readonly extra: number;
}

/** Hora 1..12 lida sob um marcador: minutos do dia ou null se fora da faixa (RN-34). */
function withMarker(hour: number, extra: number, marker: PeriodMarker): number | null {
  if (hour < marker.from || hour > marker.to) return null;
  return (hour + marker.add) * 60 + extra;
}

function candidatesFor(hour: number, extra: number, role: TimeRole): readonly number[] {
  if (hour === 12) return extra === 0 && role === 'end' ? [720, 1440] : [extra, 720 + extra];
  return [hour * 60 + extra, (hour + 12) * 60 + extra];
}

/** A maior hora por extenso tem ~45 caracteres; acima disso nunca é uma hora. Mantém a leitura linear (G1). */
const MAX_TIME_PIECE = 64;

function readSingle(n: Normalized, from: number, to: number, role: TimeRole): Single {
  let a = from;
  let b = to;
  while (a < b && n.text[a] === ' ') a += 1;
  while (b > a && n.text[b - 1] === ' ') b -= 1;
  const whole = (): Span => spanOf(n, from, Math.max(to, from + 1));
  const fail = (reason: string, span: Span = whole()): Single => ({ reading: { kind: 'unparsed', reason, span }, marker: null, hour: 0, extra: 0 });
  if (a >= b) return fail('empty');
  if (b - a > MAX_TIME_PIECE) return fail('too-long-for-time', spanOf(n, a, a + 1));
  // hífen vira espaço só aqui ("meio-dia"); as posições não mudam
  let piece = n.text.slice(a, b).replace(/-/g, ' ');
  const pre = PREFIX_RE.exec(piece);
  if (pre) {
    a += pre[0].length;
    piece = piece.slice(pre[0].length);
  }
  const span = spanOf(n, a, b);
  const bad = (reason: string): Single => fail(reason, span);
  const m = TIME_RE.exec(piece);
  const g = m?.groups;
  if (!g) return bad('not-a-time');
  const marker = g['mark'] ? (MARKERS.get(g['mark']) ?? null) : null;
  const frac = g['frac'] ? (FRAC_VALUES.get(g['frac']) ?? 0) : 0;
  const mk = (minutes: number, hour = 0, extra = 0): Single => ({ reading: { kind: 'time', minutes, origin: 'explicit', span }, marker, hour, extra });

  if (g['mid']) {
    if (marker) return bad('marker-conflict');
    if (g['mid'] === MIDDAY_PHRASE) return mk(720 + frac);
    return mk(role === 'end' && frac === 0 ? 1440 : frac);
  }
  const hText = g['h'] ?? '';
  const isDigits = /^\d/.test(hText);
  const hour = isDigits ? Number(hText) : (WORD_VALUES.get(hText) ?? -1);
  const sep = g['sep'] ?? '';
  const hasMinutes = g['m'] !== undefined;
  if (hour < 0 || hour > 24) return bad('hour-out-of-range');
  if (sep !== '' && (!isDigits || frac > 0)) return bad('clock-form-not-allowed');
  if (g['unit'] === ':' && !hasMinutes) return bad('incomplete-clock');
  const minutes = hasMinutes ? Number(g['m']) : 0;
  if (minutes > 59) return bad('minutes-out-of-range');
  const extra = minutes + frac;

  if (hour === 24) return extra === 0 && !marker && role === 'end' ? mk(1440) : bad('hour-out-of-range');
  if (hour === 0 || hour >= 13) return marker ? bad('marker-conflict') : mk(hour * 60 + extra);
  // 1 a 12
  if (marker) {
    const v = withMarker(hour, extra, marker);
    if (v !== null) return mk(v, hour, extra);
    return { reading: { kind: 'ask', reason: 'marker-out-of-range', candidates: candidatesFor(hour, extra, role), span }, marker, hour, extra };
  }
  return { reading: { kind: 'ask', reason: 'no-marker', candidates: candidatesFor(hour, extra, role), span }, marker: null, hour, extra };
}

/** Lê UMA hora ("18h30", "meio-dia", "às 6", "10 da noite", "nove e meia"). O texto inteiro deve ser a hora. */
export function readTime(text: string, role: TimeRole = 'start'): TimeReading {
  if (exceedsInputLimit(text)) return { kind: 'unparsed', reason: 'text-too-long', span: tooLongSpan() };
  const n = normalize(text);
  return readSingle(n, 0, n.text.length, role).reading;
}

const SEP_RE = /(?:^| )(?:as|a|ate)(?= )| ?[-–—] ?/g;

/** Lê "das 7 às 9 da noite", "9h às 18h", "22h à meia-noite": marcador final vale para as duas pontas; dedução única (RN-34). */
export function readTimeRange(text: string): TimeRangeReading {
  if (exceedsInputLimit(text)) return { kind: 'unparsed', reason: 'text-too-long', span: tooLongSpan() };
  const n = normalize(text);
  const total = spanOf(n, 0, Math.max(n.text.length, 1));
  for (const sep of n.text.matchAll(SEP_RE)) {
    const s = sep.index;
    const e = s + sep[0].length;
    const left = readSingle(n, 0, s, 'start');
    const right = readSingle(n, e, n.text.length, 'end');
    if (left.reading.kind === 'unparsed' || right.reading.kind === 'unparsed') continue;
    return combine(left, right, total);
  }
  return { kind: 'unparsed', reason: 'not-a-range', span: total };
}

function combine(left: Single, right: Single, total: Span): TimeRangeReading {
  let l = left.reading;
  const r = right.reading;
  if (l.kind === 'ask' && l.reason === 'no-marker' && r.kind === 'time' && right.marker) {
    const v = withMarker(left.hour, left.extra, right.marker);
    if (v !== null && v < r.minutes) l = { kind: 'time', minutes: v, origin: 'deduced', span: l.span, note: 'marker-shared-by-range' };
  }
  const noReading = (): TimeRangeReading => ({ kind: 'unparsed', reason: 'end-not-after-start', span: total });
  if (l.kind === 'time' && r.kind === 'time') return l.minutes < r.minutes ? { kind: 'range', start: l, end: r, span: total } : noReading();
  if (l.kind === 'ask' && r.kind === 'time') {
    const valid = l.candidates.filter((c) => c < r.minutes);
    if (valid.length === 0) return noReading();
    if (valid.length === 1) return { kind: 'range', start: { kind: 'time', minutes: valid[0] ?? 0, origin: 'deduced', span: l.span, note: 'range-deduced' }, end: r, span: total };
  }
  if (l.kind === 'time' && r.kind === 'ask') {
    const valid = r.candidates.filter((c) => c > l.minutes);
    if (valid.length === 0) return noReading();
    if (valid.length === 1) return { kind: 'range', start: l, end: { kind: 'time', minutes: valid[0] ?? 0, origin: 'deduced', span: r.span, note: 'range-deduced' }, span: total };
  }
  return { kind: 'range', start: l, end: r, span: total };
}
