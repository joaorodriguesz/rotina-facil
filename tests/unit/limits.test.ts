import { describe, expect, it } from 'vitest';
import { LIMITS, codePointLength, textLengthOk, withinLimit } from '../../src/domain/limits';

describe('RN-73: limites de quantidade (hipótese D-28) em limits.ts', () => {
  const COUNTS: ReadonlyArray<readonly [string, number, number]> = [
    ['itens por interpretação', LIMITS.itemsPerInterpretation, 50],
    ['fixos', LIMITS.fixedMax, 60],
    ['atividades', LIMITS.activitiesMax, 40],
    ['sessões por semana', LIMITS.sessionsPerWeekMax, 100],
    ['tarefas ativas', LIMITS.activeTasksMax, 1000],
    ['semanas materializadas', LIMITS.weeksMax, 156],
  ];

  it.each(COUNTS)('RN-73: %s, valor %i confere com a regra (%i)', (_name, actual, expected) => {
    expect(actual).toBe(expected);
  });

  it.each(COUNTS)('RN-73: %s aceita o limite e recusa limite mais um', (_name, max) => {
    expect(withinLimit(max, max)).toBe(true);
    expect(withinLimit(max - 1, max)).toBe(true);
    expect(withinLimit(max + 1, max)).toBe(false);
  });

  it('RN-73: contagem inválida nunca passa', () => {
    expect(withinLimit(-1, 10)).toBe(false);
    expect(withinLimit(1.5, 10)).toBe(false);
    expect(withinLimit(Number.NaN, 10)).toBe(false);
  });

  it('RN-73: texto de entrada vai de 1 a 2000 caracteres (limite e limite mais um)', () => {
    expect(LIMITS.inputTextMin).toBe(1);
    expect(LIMITS.inputTextMax).toBe(2000);
    expect(textLengthOk('a'.repeat(2000), LIMITS.inputTextMin, LIMITS.inputTextMax)).toBe(true);
    expect(textLengthOk('a'.repeat(2001), LIMITS.inputTextMin, LIMITS.inputTextMax)).toBe(false);
    expect(textLengthOk('', LIMITS.inputTextMin, LIMITS.inputTextMax)).toBe(false);
    expect(textLengthOk('a', LIMITS.inputTextMin, LIMITS.inputTextMax)).toBe(true);
  });

  it('RN-73: os demais limites de DATA_MODEL (tipos, checklist, importação) estão fixados', () => {
    expect(LIMITS.typesMax).toBe(10);
    expect(LIMITS.checklistItemsPerTypeMax).toBe(30);
    expect(LIMITS.doneTasksImportMax).toBe(5000);
    expect(LIMITS.importFileMaxBytes).toBe(25 * 1024 * 1024);
  });
});

describe('RN-73 e D-48: limites de texto em pontos de código (títulos 80, nome de tipo 30, propostas)', () => {
  it('D-48: título de fixo/atividade 1..80 e nome de tipo 1..30, com limite e limite mais um', () => {
    expect(textLengthOk('x'.repeat(80), 1, LIMITS.itemTitleMax)).toBe(true);
    expect(textLengthOk('x'.repeat(81), 1, LIMITS.itemTitleMax)).toBe(false);
    expect(textLengthOk('x'.repeat(30), 1, LIMITS.typeNameMax)).toBe(true);
    expect(textLengthOk('x'.repeat(31), 1, LIMITS.typeNameMax)).toBe(false);
    expect(LIMITS.taskTitleMax).toBe(80);
    expect(LIMITS.checklistTextMax).toBe(80);
  });

  it('D-48: o tamanho conta pontos de código, não unidades UTF-16', () => {
    expect(codePointLength('😀'.repeat(30))).toBe(30);
    expect('😀'.repeat(30).length).toBe(60);
    expect(textLengthOk('😀'.repeat(30), 1, LIMITS.typeNameMax)).toBe(true);
    expect(textLengthOk('😀'.repeat(31), 1, LIMITS.typeNameMax)).toBe(false);
  });
});
