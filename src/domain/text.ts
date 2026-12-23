// Regras de texto gravado (T-017; DATA_MODEL "Convenções" > Texto). Tabela única: a futura `sanitizeText` e o validador
// de importação usam esta mesma lista de caracteres proibidos. Puro: sem DOM nem localidade.
import { codePointLength } from './limits';

/** Controle C0/C1, U+200E/200F, U+2028/2029, U+202A..202E, U+2066..2069, U+061C, U+FEFF e surrogate solto (com a flag `u`,
 * o par de um emoji não casa): o solto viraria U+FFFD ao gravar o arquivo em UTF-8. */
const FORBIDDEN = /[\u0000-\u001F\u007F-\u009F\u200E\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069\u061C\uFEFF\uD800-\uDFFF]/u;

export function hasForbiddenChars(text: string): boolean {
  return FORBIDDEN.test(text);
}

/** O que é gravado já está em NFC e aparado; a leitura e a importação rejeitam o resto em vez de corrigir. */
export function isNormalizedText(text: string): boolean {
  return text === text.normalize('NFC') && text === text.trim();
}

export type TextProblem = 'CONTROL_CHARS' | 'TEXT_NOT_NORMALIZED' | 'OUT_OF_RANGE';

/** Bem acima de qualquer texto válido (o maior limite é 80 pontos de código, mesmo decomposto). */
const NORMALIZE_MAX_UNITS = 1000;

/** Texto digitado como será gravado: espaços colapsados, aparado e NFC. SEC-08 (M5 da T-055): acima do teto não normaliza
 * (custo quadrático com marcas combinantes) e devolve como está, para o limite de comprimento recusar. */
export function normalizeTyped(raw: string): string {
  const text = raw.replace(/\s+/g, ' ').trim();
  return text.length > NORMALIZE_MAX_UNITS ? text : text.normalize('NFC');
}

/** Primeiro problema do texto (comprimento em pontos de código `min..max`), ou `null` se estiver válido. */
export function textProblem(text: string, min: number, max: number): TextProblem | null {
  // SEC-08: antes de `normalize`, que custa tempo quadrático em sequências longas de marcas combinantes. Um ponto de código
  // ocupa no máximo 2 unidades UTF-16, então nenhum texto válido é recusado aqui.
  if (text.length > 2 * max) return 'OUT_OF_RANGE';
  if (hasForbiddenChars(text)) return 'CONTROL_CHARS';
  if (!isNormalizedText(text)) return 'TEXT_NOT_NORMALIZED';
  const n = codePointLength(text);
  return n < min || n > max ? 'OUT_OF_RANGE' : null;
}
