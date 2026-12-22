// Corpus pt-BR do interpretador (T-023; RN-35b; gate G3 da TEST_STRATEGY).
// O esperado de cada caso foi escrito a partir do PRD e das regras (não da saída do interpretador). Caso que o
// interpretador atual não cumpre leva `knownDivergence` (motivo escrito): o teste fica verde COM a marca explícita,
// o relatório conta o caso como divergência (não como acerto) e o teste FALHA se um caso marcado passar a acertar
// (a marca é velha e precisa sair). Tempo por frase é INFORMATIVO (NFR-02, R-13): nunca falha por tempo.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createRulesInterpreter } from '../../src/interpreter';
import type { InterpretInput, InterpretResult, ParsedItem } from '../../src/interpreter';

interface ExpectedItem {
  kind: 'fixed' | 'activity';
  title?: string | null;
  typeId?: number | null;
  days?: number[] | null;
  start?: string | null;
  end?: string | null;
  duration?: number | null;
  crossesMidnight?: boolean;
  sessions?: number | null;
  minutes?: number | null;
  split?: number[] | null;
  priority?: string | null;
  window?: string | null;
  missing?: string[];
  origins?: Record<string, string>;
}
interface ExpectedQuestion { field: string; reason: string; candidates?: number[]; itemIndex?: number }
interface ExpectedUnparsed { text: string; reason?: string }
interface CorpusCase {
  id: string;
  category: string;
  text: string;
  rules: string[];
  note?: string;
  knownDivergence?: { reason: string };
  expect: { items: ExpectedItem[]; questions: ExpectedQuestion[]; unparsed: ExpectedUnparsed[] };
}
interface Corpus { corpusVersion: number; context: InterpretInput['context']; cases: CorpusCase[] }

const corpus = JSON.parse(readFileSync(new URL('../fixtures/interpreter-corpus.pt-BR.json', import.meta.url), 'utf8')) as Corpus;
const interpreter = createRulesInterpreter();

const hhmm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Visão do item no mesmo formato do corpus (só o que o corpus sabe dizer). */
function view(item: ParsedItem): Record<string, unknown> {
  const f = item.fields as Record<string, { value: unknown; origin: string } | undefined>;
  const time = (k: string): string | null => (f[k] ? hhmm(f[k]?.value as number) : null);
  const val = (k: string): unknown => (f[k] ? f[k]?.value : null);
  const origins: Record<string, string> = {};
  for (const [k, v] of Object.entries(f)) if (v) origins[k] = v.origin;
  const common = { kind: item.kind, title: val('title'), typeId: val('typeId'), missing: [...item.missing].sort(), origins };
  if (item.kind === 'fixed') {
    return { ...common, days: val('days'), start: time('start'), end: time('end'), duration: val('duration'), crossesMidnight: item.crossesMidnight === true };
  }
  const w = item.kind === 'activity' ? item.fields.window?.value : undefined;
  return {
    ...common, sessions: val('sessions'), minutes: val('minutes'), split: val('split'), priority: val('priority'),
    window: w ? (w.strict ? `${w.period}:strict` : w.period) : null,
  };
}

/** Compara só o que o caso declara; `null` esperado = campo ausente. Devolve as diferenças legíveis. */
function diffItem(i: number, exp: ExpectedItem, got: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const [k, e] of Object.entries(exp)) {
    if (k === 'origins') {
      for (const [field, origin] of Object.entries(e as Record<string, string>)) {
        const g = (got['origins'] as Record<string, string>)[field];
        if (g !== origin) out.push(`item ${i}: origem de ${field} esperada ${origin}, veio ${g ?? 'ausente'}`);
      }
    } else if (k === 'missing') {
      const want = [...(e as string[])].sort();
      if (JSON.stringify(want) !== JSON.stringify(got['missing'])) out.push(`item ${i}: missing esperado ${JSON.stringify(want)}, veio ${JSON.stringify(got['missing'])}`);
    } else if (JSON.stringify(e) !== JSON.stringify(got[k])) {
      out.push(`item ${i}: ${k} esperado ${JSON.stringify(e)}, veio ${JSON.stringify(got[k])}`);
    }
  }
  return out;
}

function diffCase(c: CorpusCase, r: InterpretResult): string[] {
  const out: string[] = [];
  const e = c.expect;
  if (r.items.length !== e.items.length) out.push(`itens: esperado ${e.items.length}, veio ${r.items.length}`);
  else e.items.forEach((exp, i) => out.push(...diffItem(i, exp, view(r.items[i] as ParsedItem))));
  const key = (q: { field: string; reason: string; itemIndex?: number; candidates?: readonly number[] }, withCand: boolean): string =>
    `${q.itemIndex ?? 0}:${q.field}:${q.reason}${withCand && q.candidates ? `:${JSON.stringify(q.candidates)}` : ''}`;
  const gotQ = r.questions.map((q) => key(q, false)).sort();
  const wantQ = e.questions.map((q) => key(q, false)).sort();
  if (JSON.stringify(gotQ) !== JSON.stringify(wantQ)) out.push(`perguntas esperadas ${JSON.stringify(wantQ)}, vieram ${JSON.stringify(gotQ)}`);
  else {
    for (const q of e.questions) {
      if (!q.candidates) continue;
      const g = r.questions.find((x) => key(x, false) === key(q, false));
      if (JSON.stringify(g?.candidates) !== JSON.stringify(q.candidates)) out.push(`candidatas de ${q.field} esperadas ${JSON.stringify(q.candidates)}, vieram ${JSON.stringify(g?.candidates)}`);
    }
  }
  if (r.unparsed.length !== e.unparsed.length) {
    out.push(`"Não entendi": esperado ${JSON.stringify(e.unparsed.map((u) => u.text))}, veio ${JSON.stringify(r.unparsed.map((u) => [u.text, u.reason]))}`);
  } else {
    e.unparsed.forEach((exp, i) => {
      const g = r.unparsed[i];
      if (g?.text !== exp.text) out.push(`"Não entendi" ${i}: trecho esperado ${JSON.stringify(exp.text)}, veio ${JSON.stringify(g?.text)}`);
      if (exp.reason && g?.reason !== exp.reason) out.push(`"Não entendi" ${i}: motivo esperado ${exp.reason}, veio ${g?.reason}`);
    });
  }
  return out;
}

const percentile = (sorted: number[], p: number): number => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] ?? 0;

describe('corpus pt-BR do interpretador (RN-35b, G3)', () => {
  const results = new Map<string, { diffs: string[]; ms: number[] }>();

  it('tem 60 ou mais frases fictícias, ids únicos, e cada caso diz a regra de que depende (RN-35b)', () => {
    expect(corpus.cases.length).toBeGreaterThanOrEqual(60);
    expect(new Set(corpus.cases.map((c) => c.id)).size).toBe(corpus.cases.length);
    expect(new Set(corpus.cases.map((c) => c.text)).size).toBe(corpus.cases.length);
    for (const c of corpus.cases) {
      expect(c.rules.length, `${c.id} sem regra`).toBeGreaterThan(0);
      if (c.knownDivergence) expect(c.knownDivergence.reason.length, `${c.id} sem motivo`).toBeGreaterThan(10);
    }
  });

  for (const c of corpus.cases) {
    it(`${c.id} [${c.category}] ${JSON.stringify(c.text).slice(0, 70)}`, async () => {
      const input: InterpretInput = { text: c.text, context: corpus.context };
      const ms: number[] = [];
      let r = await interpreter.interpret(input);
      // 1 aquecimento (acima) + 5 medições; o resultado é puro, então todas dão o mesmo
      for (let n = 0; n < 5; n += 1) {
        const t0 = performance.now();
        r = await interpreter.interpret(input);
        ms.push(performance.now() - t0);
      }
      const diffs = diffCase(c, r);
      results.set(c.id, { diffs, ms });
      if (c.knownDivergence) {
        expect(diffs.length, `${c.id}: a marca knownDivergence está velha (o caso agora acerta); retire-a`).toBeGreaterThan(0);
      } else {
        expect(diffs, `${c.id} (${c.rules.join(', ')})`).toEqual([]);
      }
    });
  }

  it('relatório por categoria e tempo por frase (informativo, NFR-02, R-13)', () => {
    const cats = new Map<string, { total: number; ok: number; divergent: number }>();
    for (const c of corpus.cases) {
      const row = cats.get(c.category) ?? { total: 0, ok: 0, divergent: 0 };
      row.total += 1;
      const res = results.get(c.id);
      if (res && res.diffs.length === 0) row.ok += 1;
      else if (c.knownDivergence) row.divergent += 1;
      cats.set(c.category, row);
    }
    const lines = ['', 'Corpus pt-BR: acerto por categoria (divergência conhecida conta como NÃO acerto)'];
    let ok = 0;
    let total = 0;
    for (const [cat, row] of cats) {
      ok += row.ok;
      total += row.total;
      lines.push(`  ${cat.padEnd(30)} ${String(row.ok).padStart(3)}/${String(row.total).padEnd(3)} ${((100 * row.ok) / row.total).toFixed(0).padStart(3)}%  divergências conhecidas: ${row.divergent}`);
    }
    lines.push(`  ${'TOTAL'.padEnd(30)} ${String(ok).padStart(3)}/${String(total).padEnd(3)} ${((100 * ok) / total).toFixed(0).padStart(3)}%`);
    const all = [...results.values()].flatMap((x) => x.ms).sort((a, b) => a - b);
    lines.push(`Tempo por frase (INFORMATIVO, esta máquina, ${all.length} medições): mediana ${percentile(all, 0.5).toFixed(3)} ms, p95 ${percentile(all, 0.95).toFixed(3)} ms, máx ${(all[all.length - 1] ?? 0).toFixed(3)} ms`);
    const marked = corpus.cases.filter((c) => c.knownDivergence);
    if (marked.length > 0) {
      lines.push('Divergências conhecidas (interpretador x regra):');
      for (const c of marked) lines.push(`  ${c.id} ${JSON.stringify(c.text)}: ${c.knownDivergence?.reason ?? ''}`);
    }
    console.log(lines.join('\n'));
    expect(all.every((v) => Number.isFinite(v))).toBe(true);
    expect(total).toBe(corpus.cases.length);
  });
});
