import { describe, expect, it } from 'vitest';
import { createRulesInterpreter, RULES_INTERPRETER_ID } from '../../src/interpreter';
import type { InterpretInput, Interpreter } from '../../src/interpreter';

const CONTEXT: InterpretInput['context'] = { today: '2026-01-05', weekStart: 0, types: [], activeDay: { start: 360, end: 1320 } };

describe('RN-30a: interface trocável e interpretador-base (T-020)', () => {
  it('RN-30a: a interface é assíncrona e identificada; outra implementação cabe no mesmo contrato', async () => {
    const swapped: Interpreter = {
      id: 'fake',
      version: '0',
      interpret: () => Promise.resolve({ items: [], questions: [], unparsed: [] }),
    };
    const base = createRulesInterpreter();
    expect(base.id).toBe(RULES_INTERPRETER_ID);
    expect(base.version).toMatch(/^\d+\.\d+\.\d+$/);
    for (const i of [base, swapped]) {
      const r = i.interpret({ text: '', context: CONTEXT });
      expect(r).toBeInstanceOf(Promise);
      expect(await r).toEqual({ items: [], questions: [], unparsed: [] });
    }
  });

  it('RN-31a: texto fora do vocabulário vira "Não entendi" com o trecho, sem item e sem chute (D-22, D-26)', async () => {
    const text = '  Preciso ver mais a minha mãe ';
    const r = await createRulesInterpreter().interpret({ text, context: CONTEXT });
    expect(r.items).toEqual([]);
    expect(r.questions).toEqual([]);
    expect(r.unparsed).toHaveLength(1);
    expect(r.unparsed[0]?.text).toBe('Preciso ver mais a minha mãe');
    expect(text.slice(r.unparsed[0]?.span[0], r.unparsed[0]?.span[1])).toBe('Preciso ver mais a minha mãe');
  });

  it('RN-30a: mesma entrada, mesma saída (pura)', async () => {
    const i = createRulesInterpreter();
    const input = { text: 'trabalho seg-sex 9h às 18h', context: CONTEXT };
    expect(await i.interpret(input)).toEqual(await i.interpret(input));
  });
});
