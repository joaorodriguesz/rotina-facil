// Interpretador por regras, pt-BR. Local, sem rede, sem relógio, sem aleatório (RN-30).
// T-021: compromissos FIXOS recorrentes (RF-03). Atividades a encaixar são de T-022: até lá essas frases (e qualquer
// outra fora do vocabulário) devolvem "Não entendi" com o trecho (nunca um chute, RN-31, D-22, D-26).
import { exceedsInputLimit, INPUT_TEXT_MAX, normalize, spanOf } from './normalize';
import { interpretFixedSegment } from './read-fixed';
import type { InterpretInput, InterpretResult, Interpreter, ParsedItem, Question, Unparsed } from './types';

export const RULES_INTERPRETER_ID = 'rules-pt-BR';
/** Muda quando o vocabulário muda (ARCHITECTURE seção 6). */
export const RULES_INTERPRETER_VERSION = '0.2.0';
/** Itens por interpretação (RN-73). Duplica `LIMITS.itemsPerInterpretation` do domain; um teste garante a igualdade. */
export const ITEMS_MAX = 50;

const SEGMENT_SEPARATOR = /[;\n\r]+/g;

function interpretText(input: InterpretInput): InterpretResult {
  const items: ParsedItem[] = [];
  const questions: Question[] = [];
  const unparsed: Unparsed[] = [];
  const text = input.text;
  const push = (from: number, to: number, reason: string, span?: readonly [number, number]): void => {
    const s = span ?? ([from, to] as const);
    unparsed.push({ span: s, text: text.slice(s[0], s[1]), reason });
  };
  let from = 0;
  const cuts = [...text.matchAll(SEGMENT_SEPARATOR)].map((m) => [m.index, m.index + m[0].length] as const);
  cuts.push([text.length, text.length]);
  for (const [cutStart, cutEnd] of cuts) {
    const segment = text.slice(from, cutStart);
    const n = normalize(segment);
    if (n.text !== '') {
      const own = spanOf(n, 0, n.text.length);
      if (items.length >= ITEMS_MAX) {
        push(0, 0, 'too-many-items', [from + own[0], from + own[1]]);
      } else {
        const out = interpretFixedSegment(segment, from, items.length, input.context);
        if (out?.kind === 'item') {
          items.push(out.item);
          questions.push(...out.questions);
        } else if (out?.kind === 'unparsed') {
          const reason = out.reason;
          // trecho exato do segmento (o aviso de qual parte falhou fica no motivo)
          push(0, 0, reason, [from + own[0], from + own[1]]);
        }
      }
    }
    from = cutEnd;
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
      return Promise.resolve(interpretText(input));
    },
  };
}
