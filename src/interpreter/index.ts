// Camada interpreter (T-020): contrato, normalização, leitura de dias e de horas, interpretador-base por regras.
export type * from './types';
export { applyAnswers, FIXED_DURATION_MAX } from './apply-answers';
export { exceedsInputLimit, INPUT_TEXT_MAX, normalize, spanOf, type Normalized } from './normalize';
export { readTime, readTimeRange, type TimeReading, type TimeRangeReading, type TimeRole } from './read-time';
export { segmentsOf } from './segments';
export { findDays, readDays, type DaysReading } from './read-days';
export { createRulesInterpreter, RULES_INTERPRETER_ID, RULES_INTERPRETER_VERSION } from './rules-interpreter';
export { interpretFixedSegment, roundToGrid, DURATION_SUGGESTIONS, TITLE_MAX, type FixedOutcome } from './read-fixed';
export { ITEMS_MAX } from './rules-interpreter';
export { interpretActivitySegment, isActivityPhrase, roundUpTo15, splitWeeklyTotal, SESSION_MAX, SESSION_MIN, SESSIONS_PER_WEEK_MAX, SPLIT_SESSION_MAX, type ActivityOutcome } from './read-activity';
