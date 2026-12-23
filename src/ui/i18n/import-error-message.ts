// Frase de um erro de importação (T-056; DATA_MODEL "Segurança das mensagens", M15, SEC-14). A frase sai da tabela por código;
// do erro só entra o `path`, cortado. Quem exibe usa como texto (JSX), nunca como HTML.
import type { ImportError } from '../../domain/model/import-error';
import { t } from './pt-BR';

const PATH_MAX = 80;

export function importErrorMessage({ code, path }: ImportError): string {
  const message = t(`import.error.${code}`);
  if (path === '') return message;
  const points = Array.from(path);
  const shown = points.length > PATH_MAX ? `${points.slice(0, PATH_MAX).join('')}…` : path;
  return t('import.error.at', { message, path: shown });
}
