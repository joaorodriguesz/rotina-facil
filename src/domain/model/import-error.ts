// Erros e avisos da importação (T-055; DATA_MODEL "Erros e avisos tipados de importação", M15, SEC-14).
// Só códigos e caminhos montados pelo código: NUNCA valor nem nome de chave vindos do arquivo. A frase sai de tabela na UI.
import type { FieldIssueCode } from './data-error';

export type ImportErrorCode =
  | FieldIssueCode
  | 'FILE_TOO_LARGE'
  | 'NOT_JSON'
  | 'BAD_FORMAT'
  | 'UNSUPPORTED_VERSION'
  | 'TOO_DEEP'
  | 'TOO_MANY_NODES'
  | 'FORBIDDEN_KEY'
  | 'DUPLICATE_NAME'
  | 'DEFAULT_TYPE_INVALID'
  | 'LIMIT_EXCEEDED';

export interface ImportError {
  readonly code: ImportErrorCode;
  /** Ex.: `data.types[0].name`. Vazio = o arquivo como um todo. */
  readonly path: string;
}

/** No máximo 20 erros por tentativa (M15). */
export const IMPORT_ERRORS_MAX = 20;

/** Sobreposições legítimas (I-05c): contadas, nunca rejeitam. */
export const IMPORT_WARNING_CODES = [
  'OVERLAP_SESSION_FIXED',
  'OVERLAP_SESSION_SESSION',
  'OVERLAP_FIXED_FIXED',
  'OVERLAP_TASK_FIXED',
  'SAME_DAY_NOT_MANUAL',
] as const;
export type ImportWarningCode = (typeof IMPORT_WARNING_CODES)[number];
export type ImportWarnings = Readonly<Record<ImportWarningCode, number>>;
