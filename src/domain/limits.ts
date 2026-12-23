// Limites de quantidade e de texto: fonte única (T-014; RN-73, RN-41, RN-77, D-28; DATA_MODEL "Limites").
// RN-73 é hipótese (D-28). Título de fixo/atividade e nome de tipo são proposta (D-48 pendente).
// Ao gravar, passar do limite é `LIMIT_REACHED`; na importação, `LIMIT_EXCEEDED` (I-07). Nunca descartar em silêncio.

export const LIMITS = {
  inputTextMin: 1,
  inputTextMax: 2000,
  itemsPerInterpretation: 50,
  fixedMax: 60,
  activitiesMax: 40,
  sessionsPerWeekMax: 100,
  weeksMax: 156,
  activeTasksMax: 1000,
  checklistItemsPerTypeMax: 30,
  typesMax: 10,
  taskTitleMax: 80,
  checklistTextMax: 80,
  /** proposta, D-48 pendente */
  itemTitleMax: 80,
  /** proposta, D-48 pendente */
  typeNameMax: 30,
  /** folga para a posição de tarefa (com `activeTasksMax`); a importação NÃO limita concluídas (T-055: o app não limita) */
  doneTasksImportMax: 5000,
  /** hipótese; fixar em 3x o export-max.json medido (ARCHITECTURE seção 9) */
  importFileMaxBytes: 25 * 1024 * 1024,
} as const;

export type LimitKey = keyof typeof LIMITS;

/** Contagem aceita para um limite de quantidade: `count <= max`. `count + 1` acima do máximo é recusado. */
export function withinLimit(count: number, max: number): boolean {
  return Number.isInteger(count) && count >= 0 && count <= max;
}

/** Tamanho em pontos de código Unicode (unidade de DATA_MODEL "Texto"), sem normalizar nem aparar. */
export function codePointLength(text: string): number {
  let n = 0;
  for (const _ of text) n += 1;
  return n;
}

/** Texto dentro de `min..max` pontos de código. */
export function textLengthOk(text: string, min: number, max: number): boolean {
  const n = codePointLength(text);
  return n >= min && n <= max;
}
