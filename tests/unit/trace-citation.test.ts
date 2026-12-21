// Teste de exemplo (T-005) do formato de citação de RN, definido em docs/quality/TEST_STRATEGY.md (seção 8, G6).
// Formato: o ID `RN-NN` vai no TÍTULO do it/test/describe, ex.: it('RN-02: arredonda 09:07 para 09:00', ...).
// Comentários e o corpo do teste NÃO contam. Este arquivo testa o leitor de citações e, de propósito, não cita
// nenhuma RN no próprio título (não cobre regra de negócio nenhuma).
import { describe, expect, it } from 'vitest';
import { extractCitations, parseRules } from '../../scripts/lib/trace.mjs';

describe('leitor de citações de RN (formato do título)', () => {
  it('extrai o ID do título do teste', () => {
    const source = "it('RN-02: arredonda 09:07 para 09:00', () => {});\n";
    expect([...extractCitations(source)]).toEqual(['RN-02']);
  });

  it('extrai vários IDs e aceita test/describe', () => {
    const source = "describe('RN-10 e RN-14: duração', () => {\n  test('RN-14 divide o total', () => {});\n});\n";
    expect([...extractCitations(source)].sort()).toEqual(['RN-10', 'RN-14']);
  });

  it('ignora ID em comentário ou fora do título', () => {
    const source = "// RN-01 só comentário\nconst x = 'RN-03';\nit('sem citação', () => { const y = 'RN-04'; });\n";
    expect(extractCitations(source).size).toBe(0);
  });

  it('só considera confirmada a RN com status começando por "Confirmada"', () => {
    const doc = [
      '| RN-01 | a | x | y | RF-01 | Confirmada |',
      '| RN-02 | b | x | y | RF-01 | Proposta (D-26) |',
      '| RN-03 | c | x | y | RF-01 | Meta: Confirmada (D-09); contagem: Proposta (D-25) |',
      '| RN-04 | d | x | y | RF-01 | Confirmada (conceito); limite = hipótese |',
    ].join('\n');
    expect(parseRules(doc).map((r) => [r.id, r.confirmed])).toEqual([
      ['RN-01', true],
      ['RN-02', false],
      ['RN-03', false],
      ['RN-04', true],
    ]);
  });
});
