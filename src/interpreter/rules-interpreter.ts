// Interpretador por regras, pt-BR (T-020: BASE). Local, sem rede, sem relógio, sem aleatório (RN-30).
// Ainda NÃO classifica itens: fixos recorrentes são de T-021 e atividades a encaixar de T-022. Até lá, qualquer
// texto não vazio devolve "Não entendi" com o trecho inteiro (nunca um chute, RN-31, D-22, D-26).
import { exceedsInputLimit, INPUT_TEXT_MAX, normalize, spanOf } from './normalize';
import type { InterpretInput, InterpretResult, Interpreter } from './types';

export const RULES_INTERPRETER_ID = 'rules-pt-BR';
/** Muda quando o vocabulário muda (ARCHITECTURE seção 6). */
export const RULES_INTERPRETER_VERSION = '0.1.0';

export function createRulesInterpreter(): Interpreter {
  return {
    id: RULES_INTERPRETER_ID,
    version: RULES_INTERPRETER_VERSION,
    interpret(input: InterpretInput): Promise<InterpretResult> {
      // RN-73: texto acima do limite não é processado; "Não entendi" com o início do texto (nunca o texto gigante inteiro)
      if (exceedsInputLimit(input.text)) {
        const text = input.text.slice(0, INPUT_TEXT_MAX);
        return Promise.resolve({ items: [], questions: [], unparsed: [{ span: [0, text.length], text, reason: 'text-too-long' }] });
      }
      const n = normalize(input.text);
      if (n.text === '') return Promise.resolve({ items: [], questions: [], unparsed: [] });
      const span = spanOf(n, 0, n.text.length);
      return Promise.resolve({
        items: [],
        questions: [],
        unparsed: [{ span, text: input.text.slice(span[0], span[1]), reason: 'no-rule-matched' }],
      });
    },
  };
}
