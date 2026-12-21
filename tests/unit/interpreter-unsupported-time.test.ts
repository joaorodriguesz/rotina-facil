import { describe, expect, it } from 'vitest';
import { createRulesInterpreter } from '../../src/interpreter';
import type { InterpretInput } from '../../src/interpreter';
import { UNSUPPORTED_TIME_WORDS } from '../../src/interpreter/vocab/pt-BR/unsupported-time';

const CTX: InterpretInput['context'] = { today: '2026-12-21', weekStart: 0, types: [{ id: 1, name: 'Trabalho' }, { id: 5, name: 'Outros' }], activeDay: { start: 360, end: 1320 } };
const reasons = async (text: string): Promise<string[]> => (await createRulesInterpreter().interpret({ text, context: CTX })).unparsed.map((u) => u.reason);

describe('palavra temporal fora do vocabulário nunca vira título (D-22, D-72; RN-35a)', () => {
  it.each([
    'pagar a conta de luz amanhã às 15h',
    'Reunião hoje 14 às 15',
    'Treino 1h 3 vezes por semana em dias alternados',
    'Estudar 2h hoje',
    'Médico dia 15/03 às 9 às 10',
    'Dentista em março às 9 às 10',
    'Reunião de planejamento mensal seg 9 às 10',
    'Estudar 2h daqui a 3 dias',
    'Aula semana que vem seg 9 às 10',
  ])('%s -> Não entendi com unsupported-time-word', async (text) => {
    expect(await reasons(text)).toContain('unsupported-time-word');
  });

  it('a lista fechada está sem acento e em minúsculas', () => {
    for (const w of UNSUPPORTED_TIME_WORDS) expect(w).toBe(w.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
  });

  it('título legítimo com "manhã" ou "tarde" continua valendo', async () => {
    expect(await reasons('Aula da manhã seg 9 às 10')).toEqual([]);
    expect(await reasons('Estudar 2h, 3 vezes por semana, de manhã')).toEqual([]);
  });
});
