import { describe, expect, it } from 'vitest';
import { createRulesInterpreter, findDays, INPUT_TEXT_MAX, normalize, readDays, readTime, readTimeRange, RULES_INTERPRETER_ID, spanOf } from '../../src/interpreter';
import { LIMITS } from '../../src/domain/limits';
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

describe('RN-73a: limite de 2000 caracteres e entrada hostil (G1)', () => {
  const ctx = { today: '2026-12-21', weekStart: 0 as const, types: [], activeDay: { start: 360, end: 1320 } };
  const run = (text: string) => createRulesInterpreter().interpret({ text, context: ctx });

  it('RN-73a: a constante do interpretador é igual ao limite do domain', () => {
    expect(INPUT_TEXT_MAX).toBe(LIMITS.inputTextMax);
  });
  it('RN-73a: 2000 caracteres ainda são processados; 2001 viram "Não entendi" sem processar', async () => {
    expect((await run('a'.repeat(2000))).unparsed[0]?.reason).toBe('no-rule-matched');
    const r = await run('a'.repeat(2001));
    expect(r.unparsed).toHaveLength(1);
    expect(r.unparsed[0]?.reason).toBe('text-too-long');
    expect(r.unparsed[0]?.text.length).toBe(2000);
  });
  it('RN-73a: 1 MB e 100.000 caracteres terminam em milissegundos, em todas as funções', async () => {
    for (const size of [100_000, 1_000_000]) {
      for (const ch of ['-', 'a', ' ', '9h às ']) {
        const text = ch.repeat(Math.ceil(size / ch.length));
        const t0 = performance.now();
        const r = await run(text);
        readTimeRange(text);
        readTime(text);
        readDays(text);
        findDays(text);
        expect(r.unparsed[0]?.reason).toBe('text-too-long');
        expect(performance.now() - t0).toBeLessThan(500);
      }
    }
  });
  it('RN-73a: readTimeRange é linear dentro do limite (2000 hífens, 2000 separadores "a")', () => {
    for (const text of ['-'.repeat(2000), '9 a '.repeat(500), '1h-'.repeat(660)]) {
      const t0 = performance.now();
      readTimeRange(text);
      expect(performance.now() - t0).toBeLessThan(500);
    }
  });
});

describe('RN-30a: trecho de origem com acento decomposto e palavras do protótipo (M1, M6)', () => {
  it('RN-30a: marca combinante no fim do trecho fica dentro do trecho', () => {
    const src = 'cafe\u0301';
    const n = normalize(src);
    expect(n.text).toBe('cafe');
    const [a, b] = spanOf(n, 0, n.text.length);
    expect(src.slice(a, b)).toBe(src);
  });
  it('RN-30a: "__proto__", "constructor" e "toString" são só palavras, sem exceção', () => {
    for (const w of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', '__proto__ seg', 'seg __proto__']) {
      expect(() => findDays(w)).not.toThrow();
      expect(() => readTime(w)).not.toThrow();
      expect(() => readTimeRange(w)).not.toThrow();
    }
    expect(findDays('__proto__')).toEqual([]);
    expect(readTime('constructor').kind).toBe('unparsed');
  });
});
