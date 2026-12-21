// Camada interpreter (T-020): contrato, normalização, leitura de dias e de horas, interpretador-base por regras.
export type * from './types';
export { exceedsInputLimit, INPUT_TEXT_MAX, normalize, spanOf, type Normalized } from './normalize';
export { readTime, readTimeRange, type TimeReading, type TimeRangeReading, type TimeRole } from './read-time';
export { findDays, readDays, type DaysReading } from './read-days';
export { createRulesInterpreter, RULES_INTERPRETER_ID, RULES_INTERPRETER_VERSION } from './rules-interpreter';
