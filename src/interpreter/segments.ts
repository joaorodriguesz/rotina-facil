// Separação do texto em itens (RN-73): ";", quebra de linha e ponto final seguido de espaço e letra, ou no fim do
// texto ou da linha. Vírgula e "e" NÃO separam (ambíguos). Número ("6.30") não separa: depois do ponto não há espaço.
// Trecho depois de ponto que só complementa (sem nome de atividade ou compromisso) volta a se juntar ao anterior.
import { normalize } from './normalize';
import { MINUTE_WORDS, PRIORITY_PHRASES, STRICT_WORDS, WINDOW_PERIODS, WINDOW_PREPOSITIONS } from './vocab/pt-BR/activities';
import { DAY_GROUPS, DAY_NAMES, DAY_PREFIXES, LIST_WORDS, RANGE_WORDS } from './vocab/pt-BR/days';
import { FRACTION_WORDS, HOUR_WORDS } from './vocab/pt-BR/numbers';
import { MIDDAY_PHRASE, MIDNIGHT_PHRASE, PERIOD_MARKERS } from './vocab/pt-BR/periods';
import { TITLE_FILLERS } from './vocab/pt-BR/types';

const SEPARATOR = /[;\n\r]+|\.+(?=\s+\p{L}|\s*(?:[;\n\r]|$))/gu;
/** Palavra só de letras imediatamente antes do ponto ("9h." não conta: o "h" vem colado ao número). */
const LAST_WORD = /(?<![\p{L}\p{M}\p{N}])[\p{L}\p{M}]+$/u;
/** Abreviações cujo ponto não encerra o item: dias ("ter." é terça, D-71), "min." e tratamentos. Sem acento. */
const ABBREVIATIONS = new Set(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom', 'min', 'dr', 'dra', 'sr', 'sra', 'prof', 'profa', 'av']);
/** "1. academia": o ponto é numeração de lista, não fim de item. */
const LIST_NUMBER = /^\s*\d+$/;
/** "Profª.", "Drº.": palavra com ordinal é abreviação. */
const ORDINAL_ABBREVIATION = /\p{L}[ªº°]$/u;
/** Palavras que só dizem dia, hora, duração, frequência, janela ou prioridade (e suas ligações). Sem acento. */
const COMPLEMENT_WORDS: ReadonlySet<string> = new Set(
  [
    ...[DAY_NAMES, DAY_GROUPS, HOUR_WORDS, MINUTE_WORDS, FRACTION_WORDS, PRIORITY_PHRASES, WINDOW_PERIODS].flatMap((list) =>
      list.map(([words]) => words),
    ),
    ...WINDOW_PERIODS.map(([word]) => `${word}s`),
    ...PERIOD_MARKERS.map((m) => m.phrase),
    ...[DAY_PREFIXES, LIST_WORDS, RANGE_WORDS, STRICT_WORDS, WINDOW_PREPOSITIONS, [...TITLE_FILLERS]].flat(),
    MIDDAY_PHRASE,
    MIDNIGHT_PHRASE,
    'madrugada feira feiras h hs hora horas min minuto minutos x vez vezes por semana',
  ].flatMap((words) => words.split(' ')),
);

function keepsDot(before: string): boolean {
  if (LIST_NUMBER.test(before) || ORDINAL_ABBREVIATION.test(before)) return true;
  const word = LAST_WORD.exec(before)?.[0].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (word === undefined) return false;
  // letra solta é inicial ou "p.m."; "9 h." continua sendo fim de item
  return (word.length === 1 && word !== 'h') || ABBREVIATIONS.has(word);
}

function isComplement(segment: string): boolean {
  const words = normalize(segment).text.match(/\p{L}+|\p{N}+/gu);
  return words !== null && words.every((w) => /^\d+$/.test(w) || COMPLEMENT_WORDS.has(w));
}

/** Trechos [início, fim) do texto, sem os separadores. Podem ser vazios. */
export function segmentsOf(text: string): ReadonlyArray<readonly [from: number, to: number]> {
  const segments: Array<readonly [number, number]> = [];
  let from = 0;
  let afterDot = false;
  const add = (to: number): void => {
    const previous = segments[segments.length - 1];
    // o ponto antes de um complemento é como se não existisse; ";" e nova linha sempre separam
    if (afterDot && previous && text.slice(...previous).trim() !== '' && isComplement(text.slice(from, to))) {
      segments[segments.length - 1] = [previous[0], to];
    } else segments.push([from, to]);
  };
  for (const m of text.matchAll(SEPARATOR)) {
    const dot = m[0].startsWith('.');
    if (dot && keepsDot(text.slice(from, m.index))) continue;
    add(m.index);
    afterDot = dot;
    from = m.index + m[0].length;
  }
  add(text.length);
  return segments;
}
