// Palavras-chave de tipo de rotina em pt-BR (RN-40). Palavras já normalizadas (sem acento). Só o que RN-40 lista:
// fora disso o interpretador não sugere tipo (a revisão mostra o tipo editável; "Outros" é decisão da camada acima).

/** Nome inicial do tipo (RN-40), comparado sem acento e sem diferenciar caixa com `TypeRef.name`. */
export const TYPE_KEYWORDS: ReadonlyArray<readonly [word: string, typeName: string]> = [
  ['academia', 'treino'], ['treino', 'treino'], ['corrida', 'treino'],
  ['estudar', 'estudos'], ['faculdade', 'estudos'], ['curso', 'estudos'], ['aula', 'estudos'],
  ['trabalho', 'trabalho'], ['expediente', 'trabalho'],
];

/** Palavras de ligação que não fazem parte do título quando ficam nas pontas do que sobra da frase. */
export const TITLE_FILLERS: ReadonlySet<string> = new Set([
  'de', 'da', 'do', 'das', 'dos', 'a', 'as', 'o', 'os', 'ao', 'e', 'no', 'na', 'nos', 'nas', 'em', 'para', 'pro', 'pra', 'pelas', 'pelo', 'entre', 'ate',
]);

/** Sinais de ATIVIDADE a encaixar (RN-12, RN-13, RN-15; T-022): frase com isso não é compromisso fixo. */
export const ACTIVITY_SIGNALS: readonly RegExp[] = [
  /(?<![a-z])vez(?:es)?(?![a-z])/,
  /\d\s*x(?![a-z])/,
  /por semana|na semana|semanal/,
  /se der|se sobrar|quando puder|importante|urgente|prioridade|prioritari/,
  /(?:^|\s)(?:so|apenas)\s/,
  /(?:^|\s)(?:de|pela|na|no|a|as|em)\s+(?:manha|tarde|noite|madrugada)(?![a-z])/,
];
