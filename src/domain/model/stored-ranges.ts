// Faixas dos dados gravados (T-017; DATA_MODEL "Convenções"). O calendário aceita 1970..2100;
// os decodificadores (leitura do banco e importação) restringem as datas a 2000..2100 e os carimbos à faixa abaixo.
import { parseDate } from '../time/calendar';

export const STORED_MIN_YEAR = 2000;
export const STORED_MAX_YEAR = 2100;
/** 2000-01-01T00:00:00Z em segundos. */
export const MIN_STAMP = 946684800;
/** 2100-01-01T00:00:00Z em segundos. */
export const MAX_STAMP = 4102444800;
/** Maior ID e maior contador (DATA_MODEL "IDs"). */
export const MAX_ID = 2147483647;

/** Data real do calendário e com ano 2000..2100. */
export function isStoredDate(text: unknown): text is string {
  const parts = parseDate(text);
  return parts !== null && parts.year >= STORED_MIN_YEAR && parts.year <= STORED_MAX_YEAR;
}
