// Erros tipados da camada de dados (T-017; DATA_MODEL "Regras de integridade" e "Erros e avisos tipados").
// Só códigos e caminhos de campo: NUNCA o valor do registro (pode ser dado pessoal). A frase em pt-BR sai de tabela por código na UI.

/** Problema de um campo ao decodificar (mesma lista de códigos de `ImportError` do DATA_MODEL). */
export const FIELD_ISSUE_CODES = [
  'WRONG_TYPE',
  'UNKNOWN_KEY',
  'MISSING_KEY',
  'OUT_OF_RANGE',
  'NOT_IN_GRID',
  'INVALID_DATE',
  'WEEK_START_MISMATCH',
  'INVALID_ENUM',
  'CONTROL_CHARS',
  'TEXT_NOT_NORMALIZED',
  'DUPLICATE_ID',
  'DANGLING_REF',
  'COUNTER_BEHIND',
  'BAD_POSITION',
  'BAD_WINDOWS',
  'BAD_PAIR',
  'INCONSISTENT_FIELDS',
] as const;
export type FieldIssueCode = (typeof FIELD_ISSUE_CODES)[number];

export interface FieldIssue {
  readonly code: FieldIssueCode;
  /** Caminho do campo, ex.: `sessions[2].start`. Sem valores. */
  readonly path: string;
}

export const DATA_ERROR_CODES = [
  /** Registro lido que não decodifica (I-11): não é exibido nem apagado. */
  'INCONSISTENT_RECORD',
  /** Gravação recusada porque o registro não decodifica (mesmo código de campo da leitura). */
  'INVALID_RECORD',
  /** Limite de quantidade ao gravar (I-07; RN-73). */
  'LIMIT_REACHED',
  'NOT_FOUND',
  /** Nome de tipo repetido, sem diferenciar maiúsculas (I-06, RN-41). */
  'DUPLICATE_NAME',
  /** O tipo protegido "Outros" não pode ser removido (I-12, RN-42). */
  'DEFAULT_TYPE_PROTECTED',
  /** Remover tipo em uso exige o tipo de destino (RN-42). */
  'DESTINATION_REQUIRED',
  /** Destino inexistente ou igual ao tipo removido (RN-42). */
  'DESTINATION_INVALID',
  /** Referência ao tipo que a remoção não sabe reatribuir. Na T-050, só o desfazer que apagaria um tipo com item de subrotina. */
  'TYPE_REFERENCED',
  /** Atividade com sessões em semana passada gravada (congelada, RN-65): remover deixaria referência solta (I-03). */
  /** Banco com versão maior que a do código (ARCHITECTURE seção 8). */
  'NEWER_SCHEMA',
  /** A migração do esquema falhou ou não foi verificada; a cópia de segurança fica guardada (SEC-34). */
  'MIGRATION_FAILED',
  /** Falta de espaço ao gravar (tela 19). */
  'STORAGE_FULL',
  /** Outra aba é a escritora (RN-75): nada é gravado por esta. */
  'READ_ONLY',
  'DB_UNAVAILABLE',
  /** A cópia de segurança não pôde ser apagada ou a remoção não foi verificada; tentada de novo na abertura (SEC-34). */
  'BACKUP_DISCARD_FAILED',
  /** A transação abortou; nada mudou (I-01). */
  'TRANSACTION_FAILED',
  /** O navegador não conseguiu ler o arquivo escolhido; nada mudou. */
  'FILE_UNREADABLE',
  /** O banco mudou de versão entre a prévia e a confirmação da importação; nada mudou. */
  'STALE_PREVIEW',
  /** A importação JÁ substituiu os dados, mas a conferência depois de gravar falhou; a cópia de segurança fica guardada. */
  'IMPORT_NOT_VERIFIED',
  /** "Apagar tudo": o navegador não concluiu a remoção a tempo (outra janela segura o banco). Nunca significa que apagou. */
  'DELETE_BLOCKED',
  /** "Apagar tudo": a remoção falhou ou o banco ainda existe. */
  'DELETE_NOT_VERIFIED',
] as const;
export type DataErrorCode = (typeof DATA_ERROR_CODES)[number];

export interface DataError {
  readonly code: DataErrorCode;
  readonly store?: string;
  /** Chave do registro (`id` ou `weekStart`); nunca conteúdo. */
  readonly key?: number | string;
  /** No máximo 20 (ARCHITECTURE: M15). */
  readonly issues?: readonly FieldIssue[];
  /** Só números e códigos curtos (ex.: destino, atual, máximo). */
  readonly details?: Readonly<Record<string, number | string>>;
}
