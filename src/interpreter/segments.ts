// Separação do texto em itens (RN-73): ";", quebra de linha e ponto final seguido de espaço e letra, ou no fim do
// texto ou da linha. Vírgula e "e" NÃO separam (ambíguos). Número ("6.30") não separa: depois do ponto não há espaço.

const SEPARATOR = /[;\n\r]+|\.+(?=\s+\p{L}|\s*(?:[;\n\r]|$))/gu;
/** Palavra só de letras imediatamente antes do ponto ("9h." não conta: o "h" vem colado ao número). */
const LAST_WORD = /(?<![\p{L}\p{M}\p{N}])[\p{L}\p{M}]+$/u;
/** Abreviações cujo ponto não encerra o item: dias ("ter." é terça, D-71), "min." e tratamentos. Sem acento. */
const ABBREVIATIONS = new Set(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom', 'min', 'dr', 'dra', 'sr', 'sra', 'prof', 'profa', 'av']);
/** "1. academia": o ponto é numeração de lista, não fim de item. */
const LIST_NUMBER = /^\s*\d+$/;

function keepsDot(before: string): boolean {
  if (LIST_NUMBER.test(before)) return true;
  const word = LAST_WORD.exec(before)?.[0].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (word === undefined) return false;
  // letra solta é inicial ou "p.m."; "9 h." continua sendo fim de item
  return (word.length === 1 && word !== 'h') || ABBREVIATIONS.has(word);
}

/** Trechos [início, fim) do texto, sem os separadores. Podem ser vazios. */
export function segmentsOf(text: string): ReadonlyArray<readonly [from: number, to: number]> {
  const segments: Array<readonly [number, number]> = [];
  let from = 0;
  for (const m of text.matchAll(SEPARATOR)) {
    if (m[0].startsWith('.') && keepsDot(text.slice(from, m.index))) continue;
    segments.push([from, m.index]);
    from = m.index + m[0].length;
  }
  segments.push([from, text.length]);
  return segments;
}
