// Palavras e expressões TEMPORAIS que a v1 não entende (RN-15, RN-35a, D-22, D-72). Já normalizado (sem acento).
// Lista FECHADA: se uma delas sobrar na frase, o resultado é "Não entendi" (`unsupported-time-word`), nunca parte do título.
// Decisão conservadora: a palavra é recusada MESMO quando poderia ser parte do título ("reunião de planejamento mensal"):
// preferimos pedir ao usuário que reescreva a chutar um título que esconde uma frequência que não lemos (D-22).
// Fora da lista (continuam valendo como título ou janela): "manhã", "tarde", "noite", "semana" solta, "dia" solto.
export const UNSUPPORTED_TIME_WORDS: readonly string[] = [
  'hoje', 'amanha', 'depois de amanha', 'ontem', 'anteontem',
  'alternado', 'alternados', 'alternada', 'alternadas',
  'quinzenal', 'quinzenais', 'quinzenalmente', 'semanal', 'semanais', 'semanalmente',
  'mensal', 'mensais', 'mensalmente', 'anual', 'anuais',
  'semana que vem', 'proxima semana', 'proximo mes', 'semana passada', 'mes que vem',
  'mes', 'meses', 'todo mes', 'daqui a',
  'janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

const alt = [...UNSUPPORTED_TIME_WORDS].sort((a, b) => b.length - a.length).join('|');
/** Palavra da lista, ou data numérica ("15/03", "1/4/2027"), no texto normalizado. */
export const UNSUPPORTED_TIME_RE = new RegExp(`(?<![a-z0-9])(?:${alt})(?![a-z0-9])|(?<![0-9/])\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?(?![0-9/])`);
