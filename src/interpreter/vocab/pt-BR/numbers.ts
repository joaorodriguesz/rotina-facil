// Números por extenso e frações de hora em pt-BR (RN-34). Palavras já normalizadas (sem acento).
export const HOUR_WORDS: ReadonlyArray<readonly [string, number]> = [
  ['zero', 0], ['um', 1], ['uma', 1], ['dois', 2], ['duas', 2], ['tres', 3], ['quatro', 4], ['cinco', 5],
  ['seis', 6], ['sete', 7], ['oito', 8], ['nove', 9], ['dez', 10], ['onze', 11], ['doze', 12],
  ['treze', 13], ['quatorze', 14], ['catorze', 14], ['quinze', 15], ['dezesseis', 16], ['dezessete', 17],
  ['dezoito', 18], ['dezenove', 19], ['vinte', 20], ['vinte e um', 21], ['vinte e uma', 21],
  ['vinte e dois', 22], ['vinte e duas', 22], ['vinte e tres', 23],
];

/** "e meia", "e quinze", "e quarenta e cinco" (RN-34): soma de minutos após hora legível. */
export const FRACTION_WORDS: ReadonlyArray<readonly [string, number]> = [
  ['meia', 30],
  ['quinze', 15],
  ['quarenta e cinco', 45],
];
