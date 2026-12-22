// Interpretador por regras, pt-BR. Local, sem rede, sem relógio, sem aleatório (RN-30).
// T-021: compromissos FIXOS recorrentes (RF-03). T-022: ATIVIDADES a encaixar (RF-04); `isActivityPhrase` decide qual
// leitor recebe a frase. Fora do vocabulário devolve "Não entendi" com o trecho (nunca um chute, RN-31, D-22, D-26).
import { applyAnswers } from './apply-answers';
import { exceedsInputLimit, INPUT_TEXT_MAX, normalize, spanOf } from './normalize';
import { interpretActivitySegment, isActivityPhrase } from './read-activity';
import { interpretFixedSegment } from './read-fixed';
import { segmentsOf } from './segments';
import type { InterpretInput, InterpretResult, Interpreter, ParsedItem, Question, Unparsed } from './types';

export const RULES_INTERPRETER_ID = 'rules-pt-BR';
/** Muda quando o vocabulário muda (ARCHITECTURE seção 6). */
export const RULES_INTERPRETER_VERSION = '0.4.0';
/** Itens por interpretação (RN-73). Duplica `LIMITS.itemsPerInterpretation` do domain; um teste garante a igualdade. */
export const ITEMS_MAX = 50;

function interpretText(input: InterpretInput): InterpretResult {
  const items: ParsedItem[] = [];
  const questions: Question[] = [];
  const unparsed: Unparsed[] = [];
  const text = input.text;
  const push = (from: number, to: number, reason: string, span?: readonly [number, number]): void => {
    const s = span ?? ([from, to] as const);
    unparsed.push({ span: s, text: text.slice(s[0], s[1]), reason });
  };
  for (const [from, to] of segmentsOf(text)) {
    const segment = text.slice(from, to);
    const n = normalize(segment);
    if (n.text === '') continue;
    const own = spanOf(n, 0, n.text.length);
    // trecho exato do segmento (o aviso de qual parte falhou fica no motivo)
    const skip = (reason: string): void => push(0, 0, reason, [from + own[0], from + own[1]]);
    const read = isActivityPhrase(n.text) ? interpretActivitySegment : interpretFixedSegment;
    const out = read(segment, from, items.length, input.context);
    if (out?.kind === 'item') {
      // RN-73: só o que é item conta no limite; o 51.º nunca é descartado em silêncio
      if (items.length >= ITEMS_MAX) skip('too-many-items');
      else {
        items.push(out.item);
        questions.push(...out.questions);
      }
    } else if (out?.kind === 'unparsed') skip(out.reason);
  }
  return { items, questions, unparsed };
}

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
      const result = interpretText(input);
      return Promise.resolve(input.answers ? applyAnswers(result, input.answers) : result);
    },
  };
}
