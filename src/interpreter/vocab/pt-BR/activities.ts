// Vocabulário fechado de ATIVIDADES a encaixar em pt-BR (RF-04; RN-12, RN-13, RN-15). Já normalizado (sem acento).
// Fora desta lista o trecho vai para "Não entendi" ou o campo é perguntado: nunca é suposto (RN-15, RN-31, D-22).
import type { Priority } from '../../../domain/model/types';
import type { PeriodId } from '../../types';

/** Prioridade (RN-15): alta e baixa; sem palavra = média (padrão). */
export const PRIORITY_PHRASES: ReadonlyArray<readonly [phrase: string, priority: Priority]> = [
  ['importante', 'alta'], ['prioridade', 'alta'], ['urgente', 'alta'],
  ['se der', 'baixa'], ['se sobrar', 'baixa'], ['quando puder', 'baixa'],
];
export const DEFAULT_PRIORITY: Priority = 'media';

/** Palavras de restrição (RN-13, lista fechada): só valem imediatamente antes do período. */
export const STRICT_WORDS: readonly string[] = ['so', 'somente', 'apenas', 'exclusivamente'];

/** Períodos de janela (RN-12). "madrugada" não tem janela em RN-12: fica fora do vocabulário (vira "Não entendi"). */
export const WINDOW_PERIODS: ReadonlyArray<readonly [word: string, period: PeriodId]> = [
  ['manha', 'manha'], ['tarde', 'tarde'], ['noite', 'noite'],
];
/** Palavras que podem ligar a atividade ao período ("de manhã", "à tarde", "pela manhã"). */
export const WINDOW_PREPOSITIONS: readonly string[] = ['de', 'pela', 'pelas', 'na', 'nas', 'no', 'nos', 'a', 'as', 'em', 'durante'];

/** Minutos por extenso aceitos antes de "minutos" ("trinta minutos"). */
export const MINUTE_WORDS: ReadonlyArray<readonly [string, number]> = [
  ['quarenta e cinco', 45], ['quinze', 15], ['vinte', 20], ['trinta', 30],
];

/** Fora do vocabulário (RN-15): se sobrar no texto depois de lido o resto, a frase vira "Não entendi" com este motivo. */
export const OUT_OF_VOCABULARY: ReadonlyArray<readonly [RegExp, string]> = [
  [/(?<![a-z])(?:na semana|semanal|semanais|por dia|ao dia|por mes|mensal|mensais|mensalmente|diari[oa]s?)(?![a-z])/, 'frequency-not-understood'],
  // "todo dia útil", "dia útil", "toda/cada ...": fora da lista fechada de RN-15 (só "dias úteis"); nunca vira 7 sessões
  [/(?<![a-z])(?:uteis|util|todo|toda|todos|todas|cada)(?![a-z])/, 'frequency-not-understood'],
  [/(?<![a-z])vez(?:es)?(?![a-z])|(?<![a-z0-9])\d+\s*x(?![a-z0-9])/, 'frequency-not-understood'],
  [/(?<![a-z])(?:minutos?|min|horas?)(?![a-z0-9])/, 'duration-not-understood'],
  [/(?<![a-z])(?:so|somente|apenas|exclusivamente)(?![a-z])/, 'restriction-not-understood'],
  [/(?<![a-z])(?:depois do trabalho|madrugadas?)(?![a-z])/, 'window-not-understood'],
  [/(?<![a-z])prioritari[oa]s?(?![a-z])/, 'priority-not-understood'],
];
