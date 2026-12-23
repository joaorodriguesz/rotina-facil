// Identidade do arquivo de exportação (T-054; DATA_MODEL "Formato do arquivo de exportação"; RF-19, D-45).
// Só regras puras sem I/O: o texto canônico e o validador (T-055) ficam em `persistence/exchange` (D-68).
import { LIMITS } from '../limits';
import { isValidDate } from '../time/calendar';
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

const EXPORTED_AT = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/;
const APP_VERSION = /^[0-9A-Za-z.+_-]{1,64}$/;

/** Campos do cabeçalho fora do domínio. Quem exporta confere antes de `canonicalize`; atenção: `toISOString()` traz fração. */
export function headerProblems(header: ExportHeader): readonly (keyof ExportHeader)[] {
  const problems: (keyof ExportHeader)[] = [];
  const at = EXPORTED_AT.exec(header.exportedAt);
  if (at === null || !isValidDate(at[1])) problems.push('exportedAt');
  if (!APP_VERSION.test(header.appVersion)) problems.push('appVersion');
  return problems;
}

/** Limite de importação (D-48): conferir `File.size` antes de ler o arquivo. */
export function importSizeAllowed(bytes: number): boolean {
  return bytes <= LIMITS.importFileMaxBytes;
}

/** `rotinafacil-AAAA-MM-DD.json`, com a data local de quem exporta. */
export function exportFileName(date: DateStr): string {
  return `rotinafacil-${date}.json`;
}
