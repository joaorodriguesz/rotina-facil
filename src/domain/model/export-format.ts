// Identidade do arquivo de exportação (T-054; DATA_MODEL "Formato do arquivo de exportação"; RF-19, D-45).
// Só regras puras sem I/O: o texto canônico e (T-055) o validador ficam em `persistence/exchange` (D-68).
import type { DateStr } from '../time/calendar';

export const EXPORT_FORMAT = 'rotinafacil-backup';
/** Muda só com mudança de formato, junto com a cadeia de migração do arquivo. */
export const EXPORT_SCHEMA_VERSION = 1;

/** Os dois campos da raiz que não vêm do estado: quem exporta informa (relógio e build). */
export interface ExportHeader {
  /** `AAAA-MM-DDTHH:MM:SS` + `Z` ou `+HH:MM`/`-HH:MM`, sem fração. */
  readonly exportedAt: string;
  /** 1..64 caracteres de `[0-9A-Za-z.+_-]`. */
  readonly appVersion: string;
}

/** `rotinafacil-AAAA-MM-DD.json`, com a data local de quem exporta. */
export function exportFileName(date: DateStr): string {
  return `rotinafacil-${date}.json`;
}
