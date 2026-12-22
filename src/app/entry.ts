// Entrada por texto (T-032; RF-01, RN-30, RN-34, RN-73): o texto vai ao interpretador LOCAL e o resultado fica só em
// memória, para a revisão (T-033, `review.ts`). Este módulo não grava, não lê o banco e não usa a rede.
import { LIMITS, codePointLength } from '../domain/limits';
import type { DataError } from '../domain/model/data-error';
import { DEFAULT_SETTINGS } from '../domain/model/settings';
import type { Result } from '../domain/result';
import { applyAnswers, createRulesInterpreter, segmentsOf } from '../interpreter';
export { FIXED_DURATION_MAX } from '../interpreter';
import type { InterpretInput, InterpretResult, Interpreter, Question, Span } from '../interpreter/types';
import { systemClock, type Clock } from '../platform/clock';
import type { Review } from './review';

export const INPUT_TEXT_MAX = LIMITS.inputTextMax;
export const ITEMS_MAX = LIMITS.itemsPerInterpretation;

export type InputProblem = 'empty' | 'too-long' | 'too-many-items';

export const countCharacters = codePointLength;

export function checkInputText(text: string): 'empty' | 'too-long' | null {
  if (text.trim() === '') return 'empty';
  return countCharacters(text) > INPUT_TEXT_MAX ? 'too-long' : null;
}

export type Interpreted =
  | { readonly ok: true; readonly result: InterpretResult }
  | { readonly ok: false; readonly problem: InputProblem };

/**
 * Acima de 50 itens nada segue (nunca descartar em silêncio, RN-73). Esta primeira leitura serve às perguntas e não usa o
 * banco (sem tipos; padrões de RN-06/RN-08); a revisão relê o texto e as respostas com o contexto gravado (`review.ts`).
 */
export async function interpretEntry(
  text: string,
  clock: Clock = systemClock,
  interpreter: Interpreter = createRulesInterpreter(),
): Promise<Interpreted> {
  const problem = checkInputText(text);
  if (problem) return { ok: false, problem };
  const result = await interpreter.interpret({
    text,
    context: {
      today: clock.localNow().date,
      weekStart: DEFAULT_SETTINGS.weekStartDay,
      types: [],
      activeDay: { start: DEFAULT_SETTINGS.activeStart, end: DEFAULT_SETTINGS.activeEnd },
    },
  });
  if (result.unparsed.some((u) => u.reason === 'too-many-items')) return { ok: false, problem: 'too-many-items' };
  return { ok: true, result };
}

export type Answers = NonNullable<InterpretInput['answers']>;

export const answerEntry = (base: InterpretResult, answers: Answers): InterpretResult => applyAnswers(base, answers);

/**
 * Perguntas que ficam na tela: as da leitura, as pendentes e as respondidas que nasceram de outra resposta (a duração
 * que não cabe no início escolhido), para a pessoa ver e trocar o que respondeu.
 */
export function presentedQuestions(base: InterpretResult, answers: Answers): readonly Question[] {
  const later = new Map<string, Question>();
  const keep = (q: Question): void => {
    if (!base.questions.some((b) => b.id === q.id)) later.set(q.id, q);
  };
  applyAnswers(base, answers).questions.forEach(keep);
  for (const id of Object.keys(answers)) {
    const { [id]: _removed, ...others } = answers;
    // sem esta resposta a pergunta voltaria: ela continua valendo
    applyAnswers(base, others)
      .questions.filter((q) => q.id === id)
      .forEach(keep);
  }
  return [...base.questions, ...later.values()].sort((a, b) => a.itemIndex - b.itemIndex);
}

/** Trecho (o item, como o interpretador separa) em volta de `span`, truncado (SEC-14). Devolve texto puro. */
export function excerptAt(text: string, span: Span, max = 80): string {
  const [from, to] = segmentsOf(text)
    .filter(([start]) => start <= span[0])
    .pop() ?? [0, text.length];
  const segment = text.slice(from, to).trim();
  const points = [...segment];
  return points.length > max ? `${points.slice(0, max).join('')}…` : segment;
}

/** Estado em memória da entrada: sobrevive à troca de tela, some ao recarregar. */
export interface EntryState {
  readonly text: string;
  /** Resultado SEM respostas; as respostas ficam à parte para poderem mudar. */
  readonly base: InterpretResult | null;
  readonly answers: Answers;
  readonly step: 'input' | 'questions' | 'review' | 'saved';
  /** Rascunhos da revisão (T-033): só em memória, nada gravado. */
  readonly review: Review | null;
  readonly savedCount: number;
  /** Gravação em andamento ou que falhou: fica aqui para a tela remontada refletir o resultado. */
  readonly saving: boolean;
  readonly saveFailure: SaveFailure | null;
}

export interface SaveFailure {
  readonly code: DataError['code'] | 'UNEXPECTED';
  readonly store?: DataError['store'];
}

export const EMPTY_ENTRY: EntryState = { text: '', base: null, answers: {}, step: 'input', review: null, savedCount: 0, saving: false, saveFailure: null };

let entry: EntryState = EMPTY_ENTRY;

export const getEntry = (): EntryState => entry;

const listeners = new Set<(next: EntryState) => void>();

export function setEntry(next: EntryState): void {
  entry = next;
  listeners.forEach((listener) => listener(next));
}

export function subscribeEntry(listener: (next: EntryState) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Uma gravação por vez, mesmo que a tela seja trocada durante ela. `save` devolve quantos itens gravou. */
export async function saveEntry(save: () => Promise<Result<number, DataError>>): Promise<void> {
  if (entry.saving) return;
  setEntry({ ...entry, saving: true, saveFailure: null });
  let failure: SaveFailure;
  try {
    const out = await save();
    if (out.ok) return setEntry({ ...EMPTY_ENTRY, step: 'saved', savedCount: out.value });
    failure = out.error;
  } catch {
    failure = { code: 'UNEXPECTED' };
  }
  setEntry({ ...entry, saving: false, saveFailure: failure });
}
