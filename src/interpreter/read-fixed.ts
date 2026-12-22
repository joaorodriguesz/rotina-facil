// Compromisso fixo recorrente em uma frase (T-021; RF-03; RN-02, RN-30, RN-31, RN-34, RN-66; D-22, D-26).
// Função pura, sem rede, sem relógio. Fora do vocabulário NUNCA chuta: campo não lido fica ausente e vira pergunta;
// frase que não é compromisso fixo devolve "Não entendi". Atividades a encaixar (RF-04) são de T-022.
import type { DayOfWeek } from '../domain/time/calendar';
import { normalize, spanOf, type Normalized } from './normalize';
import { findDays } from './read-days';
import { readTime, readTimeRange, type TimeReading } from './read-time';
import type { Field, FixedField, InterpretInput, MinuteOfDay, ParsedItem, Question, Span } from './types';
import { HOUR_WORDS } from './vocab/pt-BR/numbers';
import { MIDDAY_PHRASE, MIDNIGHT_PHRASE, PERIOD_MARKERS } from './vocab/pt-BR/periods';
import { ACTIVITY_SIGNALS, TITLE_FILLERS, TYPE_KEYWORDS } from './vocab/pt-BR/types';
import { UNSUPPORTED_TIME_RE } from './vocab/pt-BR/unsupported-time';

/** Duplica `LIMITS.itemTitleMax` do domain (a camada só importa tipos de lá); um teste garante a igualdade. */
export const TITLE_MAX = 80;
export const GRID = 15;
/** Travessia da meia-noite (D-73): início a partir das 17:00, fim até 12:00 e duração até 24 h (plantão, RN-66); fora disso é "Não entendi" (D-22). */
export const OVERNIGHT_START_MIN = 1020;
export const OVERNIGHT_END_MAX = 720;
const DAY_MINUTES = 1440;
/** Durações sugeridas quando falta o fim (RN-31). */
export const DURATION_SUGGESTIONS: readonly number[] = [30, 60, 120];

/**
 * Arredondamento do horário de fixo (tabela de RN-02): 00-07 descem, 08-22 vão a :15, 23-37 a :30, 38-52 a :45,
 * 53-59 sobem. Reproduz `roundTimeToGrid` do domain (a camada só importa tipos); um teste compara os dois.
 */
export function roundToGrid(minutes: number): { readonly value: number; readonly adjustedFrom: number | null } {
  const rest = minutes % GRID;
  const value = Math.min(rest <= 7 ? minutes - rest : minutes + (GRID - rest), DAY_MINUTES);
  return { value, adjustedFrom: value === minutes ? null : minutes };
}

export type FixedOutcome =
  | { readonly kind: 'item'; readonly item: ParsedItem; readonly questions: readonly Question[] }
  | { readonly kind: 'unparsed'; readonly reason: string; readonly span: Span };

const alt = (words: readonly string[]): string => [...words].sort((a, b) => b.length - a.length).join('|');
const HOUR_ALT = alt(HOUR_WORDS.map(([w]) => w));
const MARK_ALT = alt(PERIOD_MARKERS.map((m) => m.phrase));
const SPECIAL = `(?:${MIDDAY_PHRASE.replace(' ', '[ -]')}|${MIDNIGHT_PHRASE.replace(' ', '[ -]')})`;
const UNIT = String.raw`\d{1,2}(?:(?: ?hs? ?\d{2}(?!\d))|(?: ?hs?(?![a-z0-9]))|(?::\d{2}(?!\d)))`;
const BARE = String.raw`\d{1,2}(?![\d:a-z])`;
const CORE = `(?:${SPECIAL}|${UNIT}|(?:${HOUR_ALT})(?![a-z])|${BARE})`;
const TIME = `${CORE}(?: e (?:meia|quinze|quarenta e cinco))?(?: (?:${MARK_ALT}))?`;
const PRE = String.raw`(?:(?:as|ao|das|dos|de|do|pelas)\s+)`;
const SEP = String.raw`(?<sep>\s+(?:as|a|ate)\s+|\s*[-–—]\s*)`;
/** "9 às 18" sem "das" antes: o "às"/"até" entre duas horas basta para ler o intervalo (G1). */
const WEAK_SEP_RE = /^\s+(?:as|ate)\s+$/;
const RANGE_RE = new RegExp(`(?<![a-z0-9])(?<pre>${PRE})?(?<l>${TIME})${SEP}(?:${PRE})?(?<r>${TIME})(?![a-z0-9])`, 'g');
const SINGLE_RE = new RegExp(`(?<![a-z0-9])(?<pre>${PRE})?(?<t>${TIME})(?![a-z0-9])`, 'g');
const STRONG_RE = new RegExp(`^(?:${SPECIAL}|${UNIT})|(?: (?:${MARK_ALT}))$`);

const DUR_HOUR_WORDS = 'um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito';
const HOUR_VALUE = new Map<string, number>(HOUR_WORDS);
const DURATION_RE = new RegExp(
  String.raw`(?<![a-z0-9])(?:por|durante)\s+(?:(?<half>meia) hora(?![a-z])|(?<h>\d{1,2}|${DUR_HOUR_WORDS})\s*(?:hs?|horas?)(?![a-z])(?:\s*(?:e\s*(?<f>meia|quinze|quarenta e cinco)|(?<m>\d{2})(?!\d)(?:\s*min(?:utos?)?(?![a-z]))?))?|(?<mm>\d{1,3})\s*(?:min|minutos?)(?![a-z]))`,
  'g',
);
const BY_RE = /(?<![a-z0-9])(?:por|durante)(?![a-z0-9])/g;
const FRACTION = new Map<string, number>([['meia', 30], ['quinze', 15], ['quarenta e cinco', 45]]);
const WORD_RE = /[\p{L}\p{N}]+/gu;

interface Mask {
  readonly used: boolean[];
}

function blank(work: string, a: number, b: number): string {
  return work.slice(0, a) + ' '.repeat(b - a) + work.slice(b);
}

function parseDuration(g: Record<string, string | undefined>): number {
  if (g['half']) return 30;
  if (g['mm']) return Number(g['mm']);
  const hText = g['h'] ?? '0';
  const h = /^\d/.test(hText) ? Number(hText) : (HOUR_VALUE.get(hText) ?? 0);
  const extra = g['f'] ? (FRACTION.get(g['f']) ?? 0) : g['m'] ? Number(g['m']) : 0;
  return h * 60 + extra;
}

interface Found {
  readonly index: number;
  readonly text: string;
  readonly pre: boolean;
}

export function typeFor(words: readonly { text: string; from: number; to: number }[], types: InterpretInput['context']['types'], n: Normalized, shift: number): Field<number> | undefined {
  const names = new Set<string>();
  let hit: { from: number; to: number } | undefined;
  for (const w of words) {
    const k = TYPE_KEYWORDS.find(([word]) => word === w.text);
    if (k) {
      names.add(k[1]);
      hit ??= w;
    }
  }
  if (names.size !== 1 || !hit) return undefined;
  const [name] = [...names];
  const ref = types.find((t) => normalize(t.name).text === name);
  if (!ref) return undefined;
  const sp = spanOf(n, hit.from, hit.to);
  return { value: ref.id, origin: 'deduced', span: [sp[0] + shift, sp[1] + shift] };
}

/** `shift`: posição do trecho no texto inteiro (spans voltam em coordenadas do texto original). */
export function interpretFixedSegment(segment: string, shift: number, itemIndex: number, context: InterpretInput['context']): FixedOutcome | null {
  const n = normalize(segment);
  const t = n.text;
  if (t === '') return null;
  const full = (a: number, b: number): Span => {
    const s = spanOf(n, a, Math.max(b, a + 1));
    return [s[0] + shift, s[1] + shift];
  };
  const whole = full(0, t.length);
  const unparsed = (reason: string, span: Span = whole): FixedOutcome => ({ kind: 'unparsed', reason, span });
  const mask: Mask = { used: new Array<boolean>(t.length).fill(false) };
  const use = (a: number, b: number): void => {
    for (let i = a; i < b; i += 1) mask.used[i] = true;
  };
  let work = t;
  const take = (a: number, b: number): void => {
    use(a, b);
    work = blank(work, a, b);
  };

  if (ACTIVITY_SIGNALS.some((re) => re.test(t))) return unparsed('not-a-fixed-commitment');

  // palavra temporal que não entendemos (hoje, amanhã, alternados, mês, "15/03"...) não vira título (D-22, D-72)
  const timeWord = UNSUPPORTED_TIME_RE.exec(t);
  if (timeWord) return unparsed('unsupported-time-word', full(timeWord.index, timeWord.index + timeWord[0].length));

  // dias (RF-03; D-69..D-71 ficam em find-days)
  const dayReadings = findDays(t);
  const bad = dayReadings.find((r) => r.kind === 'unparsed');
  if (bad) return unparsed(bad.reason, full(bad.span[0], bad.span[1]));
  if (dayReadings.length > 1) return unparsed('multiple-day-expressions');
  const day = dayReadings[0];
  let days: Field<readonly DayOfWeek[]> | undefined;
  if (day?.kind === 'days') {
    days = { value: day.days, origin: 'explicit', span: full(day.span[0], day.span[1]) };
    take(day.span[0], day.span[1]);
  }

  // duração dita ("por 1 hora"): distinta de horário
  const durs = [...work.matchAll(DURATION_RE)];
  const bys = [...work.matchAll(BY_RE)];
  if (durs.length > 1 || bys.length > durs.length) return unparsed('duration-not-understood');
  let duration: Field<number> | undefined;
  const dm = durs[0];
  if (dm) {
    const minutes = parseDuration(dm.groups ?? {});
    if (minutes <= 0 || minutes >= DAY_MINUTES) return unparsed('duration-out-of-range', full(dm.index, dm.index + dm[0].length));
    duration = { value: minutes, origin: 'explicit', span: full(dm.index, dm.index + dm[0].length) };
    take(dm.index, dm.index + dm[0].length);
  }

  // horário: intervalo ou horário único
  const ranges: Found[] = [];
  for (const m of work.matchAll(RANGE_RE)) {
    const g = m.groups ?? {};
    const strong = STRONG_RE.test(g['l'] ?? '') || STRONG_RE.test(g['r'] ?? '');
    if (!g['pre'] && !strong && !WEAK_SEP_RE.test(g['sep'] ?? '')) continue;
    ranges.push({ index: m.index, text: m[0], pre: Boolean(g['pre']) });
  }
  let startR: TimeReading | undefined;
  let endR: TimeReading | undefined;
  let crosses = false;
  let timeBase = 0;
  if (ranges.length > 1) return unparsed('multiple-times');
  const range = ranges[0];
  if (range) {
    timeBase = range.index;
    take(range.index, range.index + range.text.length);
    const r = readTimeRange(range.text);
    if (r.kind === 'range') {
      startR = r.start;
      endR = r.end;
    } else if (r.reason === 'end-not-after-start') {
      const o = overnight(range.text);
      if (!o) return unparsed('end-not-after-start', full(range.index, range.index + range.text.length));
      startR = o.start;
      endR = o.end;
      crosses = o.crosses;
    } else return unparsed(r.reason, full(range.index, range.index + range.text.length));
    if (duration) return unparsed('duration-and-end');
  } else {
    const singles: Found[] = [];
    for (const m of work.matchAll(SINGLE_RE)) {
      const strong = STRONG_RE.test(m.groups?.['t'] ?? '');
      if (!m.groups?.['pre'] && !strong) continue;
      if (!m.groups?.['pre'] && !days) continue; // "10h" sem "às" só vale com dia (senão pode ser duração de atividade)
      singles.push({ index: m.index, text: m[0], pre: Boolean(m.groups?.['pre']) });
    }
    if (singles.length > 1) return unparsed('multiple-times');
    const s = singles[0];
    if (!s) return unparsed('no-rule-matched');
    timeBase = s.index;
    take(s.index, s.index + s.text.length);
    startR = readTime(s.text, 'start');
    if (startR.kind === 'unparsed') return unparsed(startR.reason, full(s.index, s.index + s.text.length));
  }
  const at = (sp: Span): Span => full(timeBase + sp[0], timeBase + sp[1]);

  // título e tipo: o que sobrou
  const words = [...work.matchAll(WORD_RE)].map((m) => ({ text: m[0], from: m.index, to: m.index + m[0].length }));
  const pieces: (typeof words)[] = [];
  for (const w of words) {
    const cur = pieces[pieces.length - 1];
    const prev = cur?.[cur.length - 1];
    const gapUsed = prev ? mask.used.slice(prev.to, w.from).some(Boolean) : false;
    if (cur && !gapUsed) cur.push(w);
    else pieces.push([w]);
  }
  const trimmed = pieces
    .map((p) => {
      let a = 0;
      let b = p.length;
      while (a < b && TITLE_FILLERS.has(p[a]?.text ?? '')) a += 1;
      while (b > a && TITLE_FILLERS.has(p[b - 1]?.text ?? '')) b -= 1;
      return p.slice(a, b);
    })
    .filter((p) => p.length > 0);
  let title: Field<string> | undefined;
  if (trimmed.length > 0) {
    const texts = trimmed.map((p) => {
      const sp = full(p[0]?.from ?? 0, p[p.length - 1]?.to ?? 1);
      return { sp, text: segment.slice(sp[0] - shift, sp[1] - shift) };
    });
    const value = texts.map((x) => x.text).join(' ');
    if ([...value].length > TITLE_MAX) return unparsed('title-too-long');
    title = { value, origin: 'explicit', span: [texts[0]?.sp[0] ?? 0, texts[texts.length - 1]?.sp[1] ?? 0] };
  }
  if (title && /^\d+$/.test(trimmed.flat().at(-1)?.text ?? '')) return unparsed('title-loose-number', title.span);
  // duração sem "por" sobrando no texto ("correr 30 min às 6"): não vira título com duração embutida (T-022, M2)
  if (/(?<![a-z0-9])\d+\s*(?:minutos?|min|horas?)(?![a-z])|(?<![a-z])meia hora(?![a-z])/.test(work)) return unparsed('duration-not-understood');
  const typeId = typeFor(trimmed.flat(), context.types, n, shift);

  // campos de horário
  const questions: Question[] = [];
  const missing: FixedField[] = [];
  const ask = (field: string, reason: Question['reason'], span: Span, candidates: readonly number[]): void => {
    questions.push({ id: `${itemIndex}:${field}`, itemIndex, field, reason, span, candidates });
  };
  const timeField = (r: TimeReading & { kind: 'time' }): Field<MinuteOfDay> | null => {
    const rd = roundToGrid(r.minutes);
    const base = { value: rd.value, origin: r.origin, span: at(r.span) } as Field<MinuteOfDay>;
    const withNote = r.note ? { ...base, note: r.note } : base;
    return rd.adjustedFrom === null ? withNote : { ...withNote, origin: 'rounded', adjustedFrom: rd.adjustedFrom };
  };

  if (!days) {
    missing.push('days');
    ask('days', 'field-missing', whole, []);
  }
  let start: Field<MinuteOfDay> | undefined;
  let end: Field<MinuteOfDay> | undefined;
  if (startR?.kind === 'time') {
    start = timeField(startR) ?? undefined;
    if (start && start.value >= DAY_MINUTES) return unparsed('start-rounds-to-24h', start.span);
  } else if (startR?.kind === 'ask') {
    ask('start', startR.reason === 'no-marker' ? 'time-no-period' : 'time-marker-out-of-range', at(startR.span), startR.candidates);
  }
  if (!start) missing.push('start');

  if (endR?.kind === 'time') {
    end = timeField(endR) ?? undefined;
  } else if (endR?.kind === 'ask') {
    ask('end', endR.reason === 'no-marker' ? 'time-no-period' : 'time-marker-out-of-range', at(endR.span), endR.candidates);
  } else if (duration && start) {
    // fim = início (já na grade) + duração; passou de 24:00 atravessa a meia-noite (RN-66)
    const total = start.value + duration.value;
    const raw = total > DAY_MINUTES ? total - DAY_MINUTES : total;
    crosses = total > DAY_MINUTES;
    if (crosses && (start.value < OVERNIGHT_START_MIN || raw > OVERNIGHT_END_MAX)) return unparsed('overnight-out-of-range', duration.span);
    const rd = roundToGrid(raw);
    const f: Field<MinuteOfDay> = { value: rd.value, origin: 'deduced', span: duration.span, note: 'end-from-duration' };
    end = rd.adjustedFrom === null ? f : { ...f, origin: 'rounded', adjustedFrom: rd.adjustedFrom };
  }
  if (!end) {
    missing.push('end');
    if (endR?.kind !== 'ask' && !duration) ask('duration', 'field-missing', start?.span ?? whole, DURATION_SUGGESTIONS);
  }
  // RN-02: arredondamento que deixa início = fim não grava; pergunta o fim
  if (start && end && !crosses && end.value <= start.value) {
    if (end.value < start.value) return unparsed('end-not-after-start');
    end = undefined;
    missing.push('end');
    ask('duration', 'field-missing', start.span, DURATION_SUGGESTIONS);
  }
  if (start && end && crosses && end.value === start.value) return unparsed('range-too-short');
  if (!title) {
    missing.push('title');
    ask('title', 'field-missing', whole, []);
  }

  const fields: {
    title?: Field<string>;
    typeId?: Field<number>;
    days?: Field<readonly DayOfWeek[]>;
    start?: Field<MinuteOfDay>;
    end?: Field<MinuteOfDay>;
    duration?: Field<number>;
  } = {};
  if (title) fields.title = title;
  if (typeId) fields.typeId = typeId;
  if (days) fields.days = days;
  if (start) fields.start = start;
  if (end) fields.end = end;
  if (duration) fields.duration = duration;
  const item: ParsedItem = { kind: 'fixed', fields, missing, ...(crosses ? { crossesMidnight: true as const } : {}) };
  return { kind: 'item', item, questions };

  /** "22h às 6h": início explícito e fim que não vem depois dele no mesmo dia. Só marca a travessia (RN-66). */
  function overnight(text: string): { start: TimeReading; end: TimeReading; crosses: boolean } | null {
    const sep = /(?:^| )(?:as|a|ate)(?= )| ?[-–—] ?/g;
    for (const s of text.matchAll(sep)) {
      const e = s.index + s[0].length;
      const left = readTime(text.slice(0, s.index), 'start');
      const rightRaw = readTime(text.slice(e), 'end');
      if (left.kind !== 'time') continue;
      const right = shiftReading(rightRaw, e);
      if (left.minutes < OVERNIGHT_START_MIN) continue;
      // "22h às 0h" é 24:00 do mesmo dia: bloco único, sem travessia (igual a "meia-noite"; `splitOvernight`)
      if (right.kind === 'time' && right.minutes === 0) return { start: left, end: { ...right, minutes: DAY_MINUTES }, crosses: false };
      if (right.kind === 'time' && right.minutes < left.minutes && right.minutes <= OVERNIGHT_END_MAX) return { start: left, end: right, crosses: true };
      if (right.kind === 'ask') {
        // leitura única: só sobram candidatas abaixo do início, ou a candidata 12 h depois é o próprio início (19h às 7h)
        const below = right.candidates.filter((c) => c < left.minutes);
        const rest = right.candidates.filter((c) => c >= left.minutes);
        if (below.length > 0 && rest.every((c) => c === left.minutes) && Math.min(...below) <= OVERNIGHT_END_MAX) {
          return { start: left, end: { kind: 'time', minutes: Math.min(...below), origin: 'deduced', span: right.span, note: 'range-deduced' }, crosses: true };
        }
      }
    }
    return null;
  }
}

function shiftReading(r: TimeReading, by: number): TimeReading {
  const span: Span = [r.span[0] + by, r.span[1] + by];
  return { ...r, span };
}
