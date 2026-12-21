// Dias da semana em pt-BR (RF-03, RN-30). 0 = segunda ... 6 = domingo (domain/time/calendar). Já normalizado (sem acento).
import type { DayOfWeek } from '../../../domain/time/calendar';

/** Nome completo, abreviado e plural ("terças", D-69). Variações "-feira"/" feira" são tratadas pelo leitor. "ter" nu é o verbo: ver read-days (D-71). */
export const DAY_NAMES: ReadonlyArray<readonly [string, DayOfWeek]> = [
  ['segunda', 0], ['seg', 0],
  ['terca', 1], ['ter', 1],
  ['quarta', 2], ['qua', 2],
  ['quinta', 3], ['qui', 3],
  ['sexta', 4], ['sex', 4],
  ['sabado', 5], ['sab', 5],
  ['domingo', 6], ['dom', 6],
  ['segundas', 0], ['tercas', 1], ['quartas', 2], ['quintas', 3], ['sextas', 4], ['sabados', 5], ['domingos', 6],
];

const ALL: readonly DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS: readonly DayOfWeek[] = [0, 1, 2, 3, 4];
const WEEKEND: readonly DayOfWeek[] = [5, 6];

/** Conjuntos fechados: "todo dia", "dias úteis", "fins de semana" (RF-03). */
export const DAY_GROUPS: ReadonlyArray<readonly [string, readonly DayOfWeek[]]> = [
  ['todo dia', ALL], ['todos os dias', ALL], ['diariamente', ALL],
  ['dias uteis', WEEKDAYS],
  ['fim de semana', WEEKEND], ['fins de semana', WEEKEND], ['final de semana', WEEKEND], ['finais de semana', WEEKEND],
];

/** Separadores de intervalo ("segunda a sexta") e de lista ("seg, qua e sex"). O hífen e a vírgula são tokens próprios. */
export const RANGE_WORDS: readonly string[] = ['a', 'ate'];
export const LIST_WORDS: readonly string[] = ['e'];

/** Palavras que podem preceder a expressão de dias ("de segunda a sexta", "toda terça"). */
export const DAY_PREFIXES: readonly string[] = ['de', 'em', 'na', 'nas', 'no', 'nos', 'toda', 'todo', 'todas as', 'todos os', 'as'];
