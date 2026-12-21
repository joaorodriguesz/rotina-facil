// Atividade a encaixar em uma frase (T-022; RF-04; RN-10..RN-15, RN-31, RN-40; D-22, D-23, D-26).
// Função pura, sem rede, sem relógio, vocabulário fechado: o que não está nele vira pergunta ou "Não entendi", nunca chute.
//
// DESAMBIGUAÇÃO fixo x atividade (`isActivityPhrase`), nesta ordem:
//  1. sinal de atividade na frase (vez/vezes, "Nx", "por semana", prioridade, "só/apenas", janela "de manhã"...) = atividade;
//  2. sem sinal: se tem duração ("2h", "30 minutos"; "Nh" solto de 5 a 24 é horário, não duração), nenhum indício de horário do dia ("às 7", "9 às 18", "meio-dia",
//     "10 da noite") e nenhum dia da semana NOMEADO = atividade ("estudar 2h");
//  3. o resto = fixo ("seg 9 às 18", "academia terça 7h", "almoço todo dia ao meio-dia por 1 hora").
// Dia nomeado junto de sinal de atividade ("academia terça, 3 vezes") não é atividade nem fixo: "Não entendi" (o contrato
// não tem dias por atividade).
import { normalize, spanOf } from './normalize';
import { findDays } from './read-days';
import { DURATION_SUGGESTIONS, TITLE_MAX, typeFor, type FixedOutcome } from './read-fixed';
import type { Priority } from '../domain/model/types';
import type { ActivityField, Field, InterpretInput, ParsedItem, Question, Span, WindowPreference } from './types';
import { DAY_GROUPS } from './vocab/pt-BR/days';
import {
  DEFAULT_PRIORITY, MINUTE_WORDS, OUT_OF_VOCABULARY, PRIORITY_PHRASES, STRICT_WORDS, WINDOW_PERIODS, WINDOW_PREPOSITIONS,
} from './vocab/pt-BR/activities';
import { HOUR_WORDS } from './vocab/pt-BR/numbers';
import { UNSUPPORTED_TIME_RE } from './vocab/pt-BR/unsupported-time';
import { ACTIVITY_SIGNALS, TITLE_FILLERS } from './vocab/pt-BR/types';

/** Duplicam `LIMITS` e as regras de RN-10, RN-11 e RN-14 do domínio (a camada só importa tipos de lá); um teste compara. */
export const SESSION_MIN = 15;
export const SESSION_MAX = 480;
export const SESSIONS_PER_WEEK_MAX = 7;
/** Teto de uma sessão na divisão automática de total semanal (RN-14). */
export const SPLIT_SESSION_MAX = 90;

export type ActivityOutcome = FixedOutcome;

const alt = (words: readonly string[]): string => [...words].sort((a, b) => b.length - a.length).join('|');
const HOUR_ALT = alt(HOUR_WORDS.map(([w]) => w));
const HOUR_VALUE = new Map<string, number>(HOUR_WORDS);
const MINUTE_ALT = alt(MINUTE_WORDS.map(([w]) => w));
const MINUTE_VALUE = new Map<string, number>(MINUTE_WORDS);
const FRACTION = new Map<string, number>([['meia', 30], ['quinze', 15], ['quarenta e cinco', 45]]);
const PRIORITY_ALT = alt(PRIORITY_PHRASES.map(([p]) => p));
const PRIORITY_VALUE = new Map(PRIORITY_PHRASES);
const PERIOD_ALT = alt(WINDOW_PERIODS.flatMap(([w]) => [w, `${w}s`]));
const PERIOD_VALUE = new Map(WINDOW_PERIODS.flatMap(([w, p]) => [[w, p], [`${w}s`, p]] as const));
const PREP_ALT = alt(WINDOW_PREPOSITIONS);
const STRICT_ALT = alt(STRICT_WORDS);

const TIMES_RE = new RegExp(
  String.raw`(?<![a-z0-9])(?<n>\d{1,3}|${HOUR_ALT})\s*(?:vez(?:es)?(?![a-z])|x(?![a-z0-9]))(?:\s+por\s+semana(?![a-z]))?`,
  'g',
);
const GROUP_PREFIX = String.raw`(?:(?:no|nos|aos|em|nas|durante)\s+)?`;
const GROUP_RE = new RegExp(`(?<![a-z])${GROUP_PREFIX}(?<g>${alt(DAY_GROUPS.map(([p]) => p))})(?![a-z])`, 'g');
const DURATION_SRC = String.raw`(?<![a-z0-9])(?:(?:por|durante)\s+)?(?:(?<half>meia)\s+hora(?![a-z])|(?<h>\d{1,2}|${HOUR_ALT})\s*(?:hs|horas?|h)(?![a-z])(?:\s*e\s*(?<f>meia|quinze|quarenta e cinco)(?![a-z])|\s*e\s*(?<m2>\d{1,2})\s*min(?:utos?)?(?![a-z])|\s*(?<m>\d{2})(?!\d|\s*x|\s*vez)(?:\s*min(?:utos?)?(?![a-z]))?)?|(?<mm>\d{1,3})\s*(?:minutos?|min)(?![a-z])|(?<mw>${MINUTE_ALT})\s+minutos?(?![a-z]))`;
const DURATION_RE = new RegExp(DURATION_SRC, 'g');
const BARE_HOUR_RE = new RegExp(String.raw`^(?<h>\d{1,2}|${HOUR_ALT})\s*hs?$`);
/** Hora inteira solta de 5 a 24 é horário; de 1 a 4 h segue sendo duração ("estudar 2h"). */
const CLOCK_HOUR_MIN = 5;
const CLOCK_HOUR_MAX = 24;
const WEEK_RE = /(?<![a-z])por semana(?![a-z])/g;
const PRIORITY_RE = new RegExp(`(?<![a-z])(?<p>${PRIORITY_ALT})(?![a-z])`, 'g');
const WINDOW_RE = new RegExp(
  `(?<![a-z])(?:(?<strict>${STRICT_ALT})\\s+(?:(?:${PREP_ALT})\\s+)?(?<p1>${PERIOD_ALT})|(?:${PREP_ALT})\\s+(?<p2>${PERIOD_ALT}))(?![a-z])`,
  'g',
);
/** Indício de horário do dia (e não de duração): "às 7", "9 às 18", "meio-dia", "10 da noite". */
const CLOCK_CUE_RE = new RegExp(
  `(?:^| )(?:as|ao|das|pelas|ate) (?:\\d|(?:${HOUR_ALT})(?![a-z]))|meio[ -]dia|meia[ -]noite|\\d{1,2} (?:da|de) (?:manha|tarde|noite|madrugada)|\\d(?:hs?|:\\d\\d)? ?(?:as|ate|-|–|—) ?\\d`,
);
const WORD_RE = /[\p{L}\p{N}]+/gu;

/** RN-02/RN-10: duração sobe ao próximo múltiplo de 15, com mínimo de 15. */
export function roundUpTo15(minutes: number): number {
  return Math.max(SESSION_MIN, Math.ceil(minutes / SESSION_MIN) * SESSION_MIN);
}

function blank(work: string, a: number, b: number): string {
  return work.slice(0, a) + ' '.repeat(b - a) + work.slice(b);
}

/** Texto com as expressões de grupo de dias ("todo dia", "dias úteis"...) apagadas: sobra só dia NOMEADO. */
function withoutGroups(t: string): string {
  return t.replace(GROUP_RE, (m) => ' '.repeat(m.length));
}

function hasNamedDay(t: string): boolean {
  return findDays(withoutGroups(t)).some((r) => r.kind === 'days');
}

/** Decide se a frase (já normalizada) é atividade a encaixar; se não, segue para a leitura de fixos. Ver regra no topo. */
export function isActivityPhrase(t: string): boolean {
  if (ACTIVITY_SIGNALS.some((re) => re.test(t))) return true;
  const durations = [...t.matchAll(DURATION_RE)];
  if (durations.length === 0 || CLOCK_CUE_RE.test(t) || hasNamedDay(t)) return false;
  // "Nh" solto de 5 a 24 (sem "por", sem minutos, sem unidade por extenso) é hora do relógio, não duração (G1; D-74)
  return durations.some((m) => !isBareClockHour(m[0]));
}

/** "7h", "dez h", "14hs" sem "por/durante", sem minutos e com valor de 5 a 24: parece horário do dia. */
export function isBareClockHour(matched: string): boolean {
  const m = BARE_HOUR_RE.exec(matched);
  if (!m) return false;
  const text = m.groups?.['h'] ?? '';
  const h = /^\d/.test(text) ? Number(text) : (HOUR_VALUE.get(text) ?? 0);
  return h >= CLOCK_HOUR_MIN && h <= CLOCK_HOUR_MAX;
}

function parseDuration(g: Record<string, string | undefined>): number {
  if (g['half']) return 30;
  if (g['mm']) return Number(g['mm']);
  if (g['mw']) return MINUTE_VALUE.get(g['mw']) ?? 0;
  const hText = g['h'] ?? '0';
  const h = /^\d/.test(hText) ? Number(hText) : (HOUR_VALUE.get(hText) ?? 0);
  const extra = g['f'] ? (FRACTION.get(g['f']) ?? 0) : g['m2'] ? Number(g['m2']) : g['m'] ? Number(g['m']) : 0;
  return h * 60 + extra;
}

/** RN-14: divide o total T (já múltiplo de 15) em k = teto(T / 90) partes iguais em unidades de 15; as que sobram vão para as primeiras. */
export function splitWeeklyTotal(total: number): readonly number[] | null {
  const k = Math.ceil(total / SPLIT_SESSION_MAX);
  if (k < 1 || k > SESSIONS_PER_WEEK_MAX) return null;
  const units = total / SESSION_MIN;
  const base = Math.floor(units / k);
  const extra = units % k;
  return Array.from({ length: k }, (_, i) => (base + (i < extra ? 1 : 0)) * SESSION_MIN);
}

/** `shift`: posição do trecho no texto inteiro (spans voltam em coordenadas do texto original). */
export function interpretActivitySegment(segment: string, shift: number, itemIndex: number, context: InterpretInput['context']): ActivityOutcome | null {
  const n = normalize(segment);
  const t = n.text;
  if (t === '') return null;
  const full = (a: number, b: number): Span => {
    const s = spanOf(n, a, Math.max(b, a + 1));
    return [s[0] + shift, s[1] + shift];
  };
  const whole = full(0, t.length);
  const unparsed = (reason: string, span: Span = whole): ActivityOutcome => ({ kind: 'unparsed', reason, span });
  const used = new Array<boolean>(t.length).fill(false);
  let work = t;
  const take = (a: number, b: number): void => {
    for (let i = a; i < b; i += 1) used[i] = true;
    work = blank(work, a, b);
  };

  // dia da semana nomeado não cabe em atividade (RN-15 só tem "todo dia", "dias úteis", "fins de semana")
  const named = findDays(withoutGroups(t)).find((r) => r.kind === 'days');
  if (named) return unparsed('activity-with-named-days', full(named.span[0], named.span[1]));

  // frequência (RN-15): "N vez(es) [por semana]", "Nx", ou grupo de dias
  const times = [...work.matchAll(TIMES_RE)];
  const groups = [...work.matchAll(GROUP_RE)];
  if (times.length + groups.length > 1) return unparsed('multiple-frequencies');
  let sessions: Field<number> | undefined;
  let sessionsAsk: { span: Span; value: number } | undefined;
  const tm = times[0];
  if (tm) {
    const text = tm.groups?.['n'] ?? '';
    const value = /^\d/.test(text) ? Number(text) : (HOUR_VALUE.get(text) ?? 0);
    const span = full(tm.index, tm.index + tm[0].length);
    if (value >= 1 && value <= SESSIONS_PER_WEEK_MAX) sessions = { value, origin: 'explicit', span };
    else sessionsAsk = { span, value };
    take(tm.index, tm.index + tm[0].length);
  }
  const gm = groups[0];
  if (gm) {
    const phrase = gm.groups?.['g'] ?? '';
    const days = DAY_GROUPS.find(([p]) => p === phrase)?.[1].length ?? 0;
    sessions = { value: days, origin: 'explicit', span: full(gm.index, gm.index + gm[0].length) };
    take(gm.index, gm.index + gm[0].length);
  }

  // duração
  const durs = [...work.matchAll(DURATION_RE)];
  if (durs.length > 1) return unparsed('multiple-durations');
  const dm = durs[0];
  let rawMinutes: number | undefined;
  let durSpan: Span | undefined;
  if (dm) {
    rawMinutes = parseDuration(dm.groups ?? {});
    durSpan = full(dm.index, dm.index + dm[0].length);
    take(dm.index, dm.index + dm[0].length);
  }

  // "por semana" solto: com duração e sem contagem, a duração é o TOTAL semanal (RN-14, D-23)
  const weeks = [...work.matchAll(WEEK_RE)];
  let totalMode = false;
  if (weeks.length > 0) {
    const wm = weeks[0];
    if (weeks.length > 1) return unparsed('multiple-frequencies');
    if (wm && rawMinutes !== undefined && durSpan) {
      if (sessions || sessionsAsk) return unparsed('total-and-count-ambiguous', full(wm.index, wm.index + wm[0].length));
      totalMode = true;
      durSpan = [Math.min(durSpan[0], full(wm.index, wm.index + 1)[0]), Math.max(durSpan[1], full(wm.index, wm.index + wm[0].length)[1])];
    }
    if (wm) take(wm.index, wm.index + wm[0].length);
  }

  // prioridade (RN-15)
  const prios = [...work.matchAll(PRIORITY_RE)];
  const values = new Set(prios.map((m) => PRIORITY_VALUE.get(m.groups?.['p'] ?? '')));
  if (values.size > 1) return unparsed('priority-conflict');
  const pm = prios[0];
  const priority: Field<Priority> = pm
    ? { value: PRIORITY_VALUE.get(pm.groups?.['p'] ?? '') ?? DEFAULT_PRIORITY, origin: 'explicit', span: full(pm.index, pm.index + pm[0].length) }
    : { value: DEFAULT_PRIORITY, origin: 'deduced', span: whole, note: 'default-priority' };
  for (const m of prios) take(m.index, m.index + m[0].length);

  // janela (RN-12) e restrição (RN-13)
  const wins = [...work.matchAll(WINDOW_RE)];
  const periods = new Set(wins.map((m) => PERIOD_VALUE.get(m.groups?.['p1'] ?? m.groups?.['p2'] ?? '')));
  if (periods.size > 1) return unparsed('multiple-windows');
  const strictAny = wins.some((m) => Boolean(m.groups?.['strict']));
  let window: Field<WindowPreference> | undefined;
  const wm0 = wins[0];
  const period = PERIOD_VALUE.get(wm0?.groups?.['p1'] ?? wm0?.groups?.['p2'] ?? '');
  if (wm0 && period) {
    window = { value: { period, strict: strictAny }, origin: 'explicit', span: full(wm0.index, wm0.index + wm0[0].length) };
  }
  for (const m of wins) take(m.index, m.index + m[0].length);

  // o que sobrou não pode ser vocabulário que não conhecemos (RN-15: nunca é suposto)
  for (const [re, reason] of OUT_OF_VOCABULARY) {
    const m = re.exec(work);
    if (m) return unparsed(reason, full(m.index, m.index + m[0].length));
  }

  // palavra temporal que não entendemos (hoje, amanhã, alternados, mês, "15/03"...) não vira título (D-22, D-72)
  const timeWord = UNSUPPORTED_TIME_RE.exec(work);
  if (timeWord) return unparsed('unsupported-time-word', full(timeWord.index, timeWord.index + timeWord[0].length));

  // título e tipo: o que sobrou
  const words = [...work.matchAll(WORD_RE)].map((m) => ({ text: m[0], from: m.index, to: m.index + m[0].length }));
  const pieces: (typeof words)[] = [];
  for (const w of words) {
    const cur = pieces[pieces.length - 1];
    const prev = cur?.[cur.length - 1];
    const gapUsed = prev ? used.slice(prev.to, w.from).some(Boolean) : false;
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
  const typeId = typeFor(trimmed.flat(), context.types, n, shift);

  // sessões e minutos
  const questions: Question[] = [];
  const missing: ActivityField[] = [];
  const ask = (field: string, reason: Question['reason'], span: Span, candidates: readonly number[]): void => {
    questions.push({ id: `${itemIndex}:${field}`, itemIndex, field, reason, span, candidates });
  };
  let minutes: Field<number> | undefined;
  let split: Field<readonly number[]> | undefined;
  if (totalMode && rawMinutes !== undefined && durSpan) {
    // RN-14 / D-23
    const span = durSpan;
    const total = rawMinutes > 0 ? roundUpTo15(rawMinutes) : 0;
    const parts = total > 0 ? splitWeeklyTotal(total) : null;
    if (parts) {
      const note = 'total-split' as const;
      sessions = { value: parts.length, origin: 'deduced', span, note };
      minutes = { value: Math.max(...parts), origin: 'deduced', span, note };
      split = total === rawMinutes
        ? { value: parts, origin: 'deduced', span, note }
        : { value: parts, origin: 'rounded', span, note, adjustedFrom: rawMinutes };
    } else {
      const reason = total === 0 ? 'out-of-range' : 'total-too-large';
      ask('sessions', reason, span, []);
      ask('minutes', reason, span, DURATION_SUGGESTIONS);
    }
  } else if (rawMinutes !== undefined && durSpan) {
    // duração por sessão (RN-10, RN-02): sobe ao múltiplo de 15; acima de 8 h ou zero, pergunta
    if (rawMinutes <= 0 || rawMinutes > SESSION_MAX) {
      ask('minutes', 'out-of-range', durSpan, DURATION_SUGGESTIONS);
    } else {
      const value = roundUpTo15(rawMinutes);
      minutes = value === rawMinutes
        ? { value, origin: 'explicit', span: durSpan }
        : { value, origin: 'rounded', span: durSpan, adjustedFrom: rawMinutes };
    }
  } else {
    ask('minutes', 'field-missing', whole, DURATION_SUGGESTIONS);
  }
  if (sessionsAsk) ask('sessions', 'out-of-range', sessionsAsk.span, []);
  else if (!sessions && !questions.some((q) => q.field === 'sessions')) ask('sessions', 'field-missing', whole, []);
  if (!sessions) missing.push('sessions');
  if (!minutes) missing.push('minutes');
  if (!title) {
    missing.push('title');
    ask('title', 'field-missing', whole, []);
  }

  const fields: {
    title?: Field<string>;
    typeId?: Field<number>;
    sessions?: Field<number>;
    minutes?: Field<number>;
    split?: Field<readonly number[]>;
    priority?: Field<Priority>;
    window?: Field<WindowPreference>;
  } = { priority };
  if (title) fields.title = title;
  if (typeId) fields.typeId = typeId;
  if (sessions) fields.sessions = sessions;
  if (minutes) fields.minutes = minutes;
  if (split) fields.split = split;
  if (window) fields.window = window;
  const item: ParsedItem = { kind: 'activity', fields, missing };
  return { kind: 'item', item, questions };
}
