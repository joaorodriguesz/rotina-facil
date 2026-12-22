// Aplica as respostas às perguntas de campo faltante ou ambíguo (T-032; RN-31, RN-34, RN-66, E-02).
// Função pura e sem efeito: parte sempre do resultado SEM respostas e do conjunto de respostas. Nunca chuta:
// resposta inválida ou que não combina com os outros campos é ignorada e a pergunta continua pendente.
import { OVERNIGHT_END_MAX, OVERNIGHT_START_MIN, roundToGrid, TITLE_MAX } from './read-fixed';
import { SESSION_MAX, SESSION_MIN, SESSIONS_PER_WEEK_MAX } from './read-activity';
import type { DayOfWeek } from '../domain/time/calendar';
import type { Field, InterpretInput, InterpretResult, MinuteOfDay, ParsedItem, Question, Span } from './types';

type Answers = NonNullable<InterpretInput['answers']>;
type Answer = number | string | undefined;
type FixedItem = Extract<ParsedItem, { kind: 'fixed' }>;
type ActivityItem = Extract<ParsedItem, { kind: 'activity' }>;

const DAY_MINUTES = 1440;
const GRID = 15;
/** Duração máxima que um fixo aceita como resposta: um passo da grade abaixo de 24 h. */
export const FIXED_DURATION_MAX = DAY_MINUTES - GRID;
/** Controle ou surrogate solto. */
const BROKEN = /[\p{Cc}\p{Cs}]/u;
/** Pelo menos um caractere que aparece na tela (espaço, U+200B, U+202E e afins não contam). */
const VISIBLE = /[^\p{C}\p{Z}\p{M}\p{Default_Ignorable_Code_Point}\u2800]/u;
/** Regra única de "nome que aparece na tela": vale para as respostas e para a revisão. */
export const hasVisibleChar = (value: string): boolean => VISIBLE.test(value);

function titleFrom(answer: Answer, span: Span): Field<string> | undefined {
  if (typeof answer !== 'string') return undefined;
  const value = answer.trim();
  const length = [...value].length;
  if (length < 1 || length > TITLE_MAX || BROKEN.test(value) || !hasVisibleChar(value)) return undefined;
  return { value, origin: 'explicit', span };
}

/** "0,2,4" (0 = segunda). */
function daysFrom(answer: Answer, span: Span): Field<readonly DayOfWeek[]> | undefined {
  if (typeof answer !== 'string' || !/^[0-6](,[0-6])*$/.test(answer)) return undefined;
  const value = [...new Set(answer.split(',').map(Number))].sort((a, b) => a - b) as DayOfWeek[];
  return { value, origin: 'explicit', span };
}

function integerIn(answer: Answer, min: number, max: number, step = 1): number | undefined {
  if (typeof answer !== 'number' || !Number.isInteger(answer)) return undefined;
  return answer >= min && answer <= max && answer % step === 0 ? answer : undefined;
}

/** Só vale uma das opções oferecidas; o valor é levado à grade (RN-02) com o aviso. */
function timeFrom(answer: Answer, question: Question): Field<MinuteOfDay> | undefined {
  if (typeof answer !== 'number' || !question.candidates.includes(answer)) return undefined;
  const rounded = roundToGrid(answer);
  return rounded.adjustedFrom === null
    ? { value: rounded.value, origin: 'explicit', span: question.span }
    : { value: rounded.value, origin: 'rounded', span: question.span, adjustedFrom: rounded.adjustedFrom };
}

/** Início e fim combinam? Devolve se atravessa a meia-noite (RN-66) ou null se não combinam. */
function pairing(start: number, end: number): { readonly crosses: boolean } | null {
  if (end > start) return { crosses: false };
  if (end < start && start >= OVERNIGHT_START_MIN && end <= OVERNIGHT_END_MAX) return { crosses: true };
  return null;
}

function endFromDuration(start: number, duration: Field<number>): { readonly end: Field<MinuteOfDay>; readonly crosses: boolean } | null {
  const total = start + duration.value;
  const crosses = total > DAY_MINUTES;
  const raw = crosses ? total - DAY_MINUTES : total;
  if (crosses && (start < OVERNIGHT_START_MIN || raw > OVERNIGHT_END_MAX)) return null;
  const rounded = roundToGrid(raw);
  if (!pairing(start, rounded.value)) return null;
  const base: Field<MinuteOfDay> = { value: rounded.value, origin: 'deduced', span: duration.span, note: 'end-from-duration' };
  return { end: rounded.adjustedFrom === null ? base : { ...base, origin: 'rounded', adjustedFrom: rounded.adjustedFrom }, crosses };
}

interface Applied<I> {
  readonly item: I;
  readonly pending: readonly Question[];
}

function applyFixed(item: FixedItem, itemIndex: number, asked: readonly Question[], answers: Answers): Applied<FixedItem> {
  const fields = { ...item.fields };
  const by = (name: string): Question | undefined => asked.find((q) => q.field === name);
  const pending: Question[] = [];
  let crosses = item.crossesMidnight === true;

  const daysQ = by('days');
  if (daysQ) {
    const days = daysFrom(answers[daysQ.id], daysQ.span);
    if (days) fields.days = days;
    else pending.push(daysQ);
  }
  const titleQ = by('title');
  if (titleQ) {
    const title = titleFrom(answers[titleQ.id], titleQ.span);
    if (title) fields.title = title;
    else pending.push(titleQ);
  }

  let durationQ = by('duration');
  const startQ = by('start');
  if (startQ) {
    const start = timeFrom(answers[startQ.id], startQ);
    const end = fields.end;
    const pair = start && end ? pairing(start.value, end.value) : null;
    if (!start || start.value >= DAY_MINUTES || (end && !pair)) pending.push(startQ);
    else {
      fields.start = start;
      if (pair) crosses = pair.crosses;
      // duração dita no texto ("por 1 hora"): o fim sai dela; se não couber, pergunta a duração
      if (!fields.end && fields.duration && !durationQ) {
        const computed = endFromDuration(start.value, fields.duration);
        if (computed) {
          fields.end = computed.end;
          crosses = computed.crosses;
        } else {
          durationQ = { id: `${itemIndex}:duration`, itemIndex, field: 'duration', reason: 'field-missing', span: start.span, candidates: [30, 60, 120] };
        }
      }
    }
  }
  const endQ = by('end');
  if (endQ) {
    const end = timeFrom(answers[endQ.id], endQ);
    const pair = end && fields.start ? pairing(fields.start.value, end.value) : null;
    if (!end || (fields.start && !pair)) pending.push(endQ);
    else {
      fields.end = end;
      if (pair) crosses = pair.crosses;
    }
  }
  if (durationQ) {
    const minutes = integerIn(answers[durationQ.id], GRID, FIXED_DURATION_MAX, GRID);
    if (minutes === undefined) pending.push(durationQ);
    else {
      const duration: Field<number> = { value: minutes, origin: 'explicit', span: durationQ.span };
      const computed = fields.start ? endFromDuration(fields.start.value, duration) : null;
      if (fields.start && !computed) pending.push(durationQ);
      else {
        fields.duration = duration;
        if (computed) {
          fields.end = computed.end;
          crosses = computed.crosses;
        }
      }
    }
  }

  const missing = (['title', 'days', 'start', 'end'] as const).filter((name) => fields[name] === undefined);
  const { crossesMidnight: _previous, ...rest } = item;
  return { item: { ...rest, fields, missing, ...(crosses ? { crossesMidnight: true as const } : {}) }, pending };
}

function applyActivity(item: ActivityItem, asked: readonly Question[], answers: Answers): Applied<ActivityItem> {
  const fields = { ...item.fields };
  const pending: Question[] = [];
  for (const question of asked) {
    const answer = answers[question.id];
    let filled = false;
    if (question.field === 'title') {
      const title = titleFrom(answer, question.span);
      if (title) fields.title = title;
      filled = title !== undefined;
    } else if (question.field === 'sessions') {
      const value = integerIn(answer, 1, SESSIONS_PER_WEEK_MAX);
      if (value !== undefined) fields.sessions = { value, origin: 'explicit', span: question.span };
      filled = value !== undefined;
    } else if (question.field === 'minutes') {
      const value = integerIn(answer, SESSION_MIN, SESSION_MAX, SESSION_MIN);
      if (value !== undefined) fields.minutes = { value, origin: 'explicit', span: question.span };
      filled = value !== undefined;
    }
    if (!filled) pending.push(question);
  }
  const missing = (['title', 'sessions', 'minutes'] as const).filter((name) => fields[name] === undefined);
  return { item: { ...item, fields, missing }, pending };
}

/** `result` é o da interpretação sem respostas; `questions` do retorno são só as que seguem pendentes. */
export function applyAnswers(result: InterpretResult, answers: Answers): InterpretResult {
  const questions: Question[] = [];
  const items = result.items.map((item, index): ParsedItem => {
    const asked = result.questions.filter((q) => q.itemIndex === index);
    if (asked.length === 0 || item.kind === 'task') {
      questions.push(...asked);
      return item;
    }
    const applied = item.kind === 'fixed' ? applyFixed(item, index, asked, answers) : applyActivity(item, asked, answers);
    questions.push(...applied.pending);
    return applied.item;
  });
  return { items, questions, unparsed: result.unparsed };
}
