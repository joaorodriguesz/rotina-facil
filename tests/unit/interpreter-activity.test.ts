import { describe, expect, it } from 'vitest';
import {
  createRulesInterpreter, DURATION_SUGGESTIONS, isActivityPhrase, normalize, roundUpTo15, SESSION_MAX, SESSION_MIN,
  SESSIONS_PER_WEEK_MAX, SPLIT_SESSION_MAX, splitWeeklyTotal, TITLE_MAX,
} from '../../src/interpreter';
import type { InterpretInput, InterpretResult, ParsedItem } from '../../src/interpreter';
import { LIMITS } from '../../src/domain/limits';

const TYPES = [
  { id: 1, name: 'Trabalho' },
  { id: 2, name: 'Estudos' },
  { id: 3, name: 'Treino' },
  { id: 4, name: 'Pessoal' },
  { id: 5, name: 'Outros' },
];
const CTX: InterpretInput['context'] = { today: '2026-12-21', weekStart: 0, types: TYPES, activeDay: { start: 360, end: 1320 } };
const run = (text: string): Promise<InterpretResult> => createRulesInterpreter().interpret({ text, context: CTX });

type Activity = Extract<ParsedItem, { kind: 'activity' }>;
async function one(text: string): Promise<{ item: Activity; r: InterpretResult }> {
  const r = await run(text);
  expect(r.unparsed).toEqual([]);
  expect(r.items).toHaveLength(1);
  const item = r.items[0];
  if (item?.kind !== 'activity') throw new Error('esperava uma atividade');
  return { item, r };
}
const reasons = async (text: string): Promise<string[]> => (await run(text)).unparsed.map((u) => u.reason);
const slice = (text: string, span: readonly [number, number] | undefined): string => text.slice(span?.[0] ?? 0, span?.[1] ?? 0);

describe('RF-04 e RN-14a: os exemplos do PRD', () => {
  it('RF-04 (a) "Academia 1h, 3 vezes por semana, de manhã": Treino, 60 min, 3 sessões, janela manhã como preferência (RN-12a, RN-13a, RN-40a)', async () => {
    const text = 'Academia 1h, 3 vezes por semana, de manhã';
    const { item, r } = await one(text);
    expect(item.fields.title?.value).toBe('Academia');
    expect(item.fields.typeId?.value).toBe(3);
    expect(item.fields.minutes?.value).toBe(60);
    expect(item.fields.sessions?.value).toBe(3);
    expect(item.fields.window?.value).toEqual({ period: 'manha', strict: false });
    expect(item.fields.priority?.value).toBe('media');
    expect(item.missing).toEqual([]);
    expect(r.questions).toEqual([]);
    expect(slice(text, item.fields.minutes?.span)).toBe('1h');
    expect(slice(text, item.fields.sessions?.span)).toBe('3 vezes por semana');
    expect(slice(text, item.fields.window?.span)).toBe('de manhã');
    expect(slice(text, item.fields.title?.span)).toBe('Academia');
  });

  it('RF-04 (b) "Estudar 2h por semana": Estudos, total 120 min = 2 sessões de 60 min (D-23, RN-14a)', async () => {
    const { item, r } = await one('Estudar 2h por semana');
    expect(item.fields.typeId?.value).toBe(2);
    expect(item.fields.sessions?.value).toBe(2);
    expect(item.fields.minutes?.value).toBe(60);
    expect(item.fields.split?.value).toEqual([60, 60]);
    expect(item.fields.sessions?.origin).toBe('deduced');
    expect(item.fields.sessions?.note).toBe('total-split');
    expect(item.fields.window).toBeUndefined();
    expect(r.questions).toEqual([]);
  });

  it('RF-04 (c) "Estudar 2h, 1 vez por semana": 1 sessão de 120 min, duração declarada (RN-10a)', async () => {
    const { item, r } = await one('Estudar 2h, 1 vez por semana');
    expect(item.fields.sessions?.value).toBe(1);
    expect(item.fields.minutes?.value).toBe(120);
    expect(item.fields.minutes?.origin).toBe('explicit');
    expect(item.fields.split).toBeUndefined();
    expect(r.questions).toEqual([]);
  });

  it('RF-04 (d) "Ler 30 minutos todo dia à noite": 30 min, 7 sessões, janela noite (RN-15a)', async () => {
    const { item, r } = await one('Ler 30 minutos todo dia à noite');
    expect(item.fields.title?.value).toBe('Ler');
    expect(item.fields.typeId).toBeUndefined();
    expect(item.fields.minutes?.value).toBe(30);
    expect(item.fields.sessions?.value).toBe(7);
    expect(item.fields.window?.value).toEqual({ period: 'noite', strict: false });
    expect(r.questions).toEqual([]);
  });

  it('RF-04 (e) "Estudar 15h por semana": pergunta frequência e duração, não divide (RN-14a)', async () => {
    const { item, r } = await one('Estudar 15h por semana');
    expect(item.fields.sessions).toBeUndefined();
    expect(item.fields.minutes).toBeUndefined();
    expect(item.missing).toEqual(['sessions', 'minutes']);
    expect(r.questions.map((q) => [q.field, q.reason])).toEqual([['sessions', 'total-too-large'], ['minutes', 'total-too-large']]);
    expect(r.questions.map((q) => q.id)).toEqual(['0:sessions', '0:minutes']);
  });

  it('RF-04 (f) "Treino só à noite": janela como RESTRIÇÃO, e pergunta duração e vezes (RN-13a, RN-31a)', async () => {
    const text = 'Treino só à noite';
    const { item, r } = await one(text);
    expect(item.fields.window?.value).toEqual({ period: 'noite', strict: true });
    expect(slice(text, item.fields.window?.span)).toBe('só à noite');
    expect(item.fields.typeId?.value).toBe(3);
    expect(item.missing).toEqual(['sessions', 'minutes']);
    expect(r.questions.map((q) => [q.field, q.reason])).toEqual([['minutes', 'field-missing'], ['sessions', 'field-missing']]);
    expect(r.questions.find((q) => q.field === 'minutes')?.candidates).toEqual([30, 60, 120]);
  });

  it('RF-04 (g) frase sem duração pergunta a duração e nunca a supõe (RN-31a, D-22)', async () => {
    const { item, r } = await one('Academia 3 vezes por semana');
    expect(item.fields.sessions?.value).toBe(3);
    expect(item.fields.minutes).toBeUndefined();
    expect(item.missing).toEqual(['minutes']);
    expect(r.questions).toHaveLength(1);
    expect(r.questions[0]).toMatchObject({ field: 'minutes', reason: 'field-missing', itemIndex: 0 });
  });
});

describe('RN-14a: divisão do total semanal (tabela da regra)', () => {
  const table: ReadonlyArray<readonly [number, readonly number[]]> = [
    [30, [30]], [90, [90]], [105, [60, 45]], [120, [60, 60]], [150, [75, 75]], [180, [90, 90]], [195, [75, 60, 60]], [630, [90, 90, 90, 90, 90, 90, 90]],
  ];
  it.each(table)('RN-14a: total %i min vira %j', (total, parts) => {
    expect(splitWeeklyTotal(total)).toEqual(parts);
  });
  it('RN-14a: acima de 630 min (k > 7) não divide', () => {
    expect(splitWeeklyTotal(645)).toBeNull();
    expect(splitWeeklyTotal(900)).toBeNull();
  });
  it('RN-14a: a soma das partes é sempre o total e nenhuma passa de 90 (todos os múltiplos de 15 até 630)', () => {
    for (let total = 15; total <= 630; total += 15) {
      const parts = splitWeeklyTotal(total) ?? [];
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
      expect(Math.max(...parts)).toBeLessThanOrEqual(90);
      expect([...parts].sort((a, b) => b - a)).toEqual(parts);
    }
  });
  it('RN-14a: "estudar 1h45 por semana" é 105 min = 60 + 45 e a primeira sessão fica em `minutes`', async () => {
    const { item } = await one('estudar 1h45 por semana');
    expect(item.fields.split?.value).toEqual([60, 45]);
    expect(item.fields.sessions?.value).toBe(2);
    expect(item.fields.minutes?.value).toBe(60);
  });
  it('RN-14a e RN-02: total que não é múltiplo de 15 sobe e avisa com o valor lido ("estudar 100 min por semana" = 105)', async () => {
    const { item } = await one('estudar 100 min por semana');
    expect(item.fields.split?.value).toEqual([60, 45]);
    expect(item.fields.split?.origin).toBe('rounded');
    expect(item.fields.split?.adjustedFrom).toBe(100);
  });
  it('RN-14a: 10h30 por semana divide em 7 x 90; 10h45 pergunta', async () => {
    const ok = await one('estudar 10h30 por semana');
    expect(ok.item.fields.sessions?.value).toBe(7);
    expect(ok.item.fields.minutes?.value).toBe(90);
    const ask = await one('estudar 10h45 por semana');
    expect(ask.item.missing).toEqual(['sessions', 'minutes']);
  });
  it('RN-14a: total com contagem ("2h por semana, 3 vezes") é ambíguo e vira "Não entendi"', async () => {
    expect(await reasons('estudar 2h por semana, 3 vezes')).toEqual(['total-and-count-ambiguous']);
  });
});

describe('RN-10a e RN-02: duração por sessão', () => {
  it('RN-10a: "ler 5 minutos, 2 vezes" sobe para 15 min com aviso de arredondamento', async () => {
    const { item } = await one('ler 5 minutos, 2 vezes');
    expect(item.fields.minutes).toMatchObject({ value: 15, origin: 'rounded', adjustedFrom: 5 });
  });
  it('RN-02: "20 minutos" sobe para 30; 45 e 60 ficam', async () => {
    expect((await one('ler 20 minutos, 2 vezes')).item.fields.minutes).toMatchObject({ value: 30, origin: 'rounded', adjustedFrom: 20 });
    expect((await one('ler 45 min, 2 vezes')).item.fields.minutes).toMatchObject({ value: 45, origin: 'explicit' });
  });
  it.each([
    ['1h', 60], ['2 horas', 120], ['30 min', 30], ['meia hora', 30], ['uma hora e meia', 90], ['1h30', 90], ['1 h 30', 90],
    ['duas horas e meia', 150], ['uma hora', 60], ['trinta minutos', 30], ['1h e 15 min', 75], ['por 2 horas', 120], ['8h', 480],
  ])('RN-10a: duração "%s" = %i min', async (dur, minutes) => {
    const { item } = await one(`Estudar ${dur}, 2 vezes`);
    expect(item.fields.minutes?.value).toBe(minutes);
  });
  it('RN-10a: acima de 8 h por sessão não é aceita: pergunta', async () => {
    const { item, r } = await one('estudar 9 horas, 2 vezes');
    expect(item.fields.minutes).toBeUndefined();
    expect(r.questions.map((q) => [q.field, q.reason])).toEqual([['minutes', 'out-of-range']]);
  });
  it('RN-10a e RN-02: duração 0 pergunta', async () => {
    const { r } = await one('estudar 0 minutos, 2 vezes');
    expect(r.questions.map((q) => [q.field, q.reason])).toEqual([['minutes', 'out-of-range']]);
  });
  it('RN-10a: o teto de 90 min só vale para a divisão de total; duração declarada de 4 h vale', async () => {
    const { item } = await one('estudar 4h, 1 vez por semana');
    expect(item.fields.minutes?.value).toBe(240);
  });
  it('RN-10a: duas durações na frase não se resolvem sozinhas', async () => {
    expect(await reasons('estudar 1h e 2h, 2 vezes')).toEqual(['multiple-durations']);
  });
});

describe('RN-11a e RN-15a: frequência', () => {
  it.each([
    ['3 vezes', 3], ['3 vezes por semana', 3], ['3x', 3], ['3x por semana', 3], ['3 x por semana', 3], ['uma vez', 1], ['1 vez', 1],
    ['duas vezes', 2], ['três vezes por semana', 3], ['sete vezes', 7],
  ])('RN-15a: "%s" = %i sessões', async (freq, sessions) => {
    const { item } = await one(`Academia 1h, ${freq}`);
    expect(item.fields.sessions?.value).toBe(sessions);
    expect(item.fields.sessions?.origin).toBe('explicit');
    expect(item.fields.title?.value).toBe('Academia');
  });
  it.each([
    ['todo dia', 7], ['todos os dias', 7], ['diariamente', 7], ['nos dias úteis', 5], ['dias úteis', 5], ['nos fins de semana', 2], ['no fim de semana', 2],
  ])('RN-15a: "%s" = %i sessões', async (freq, sessions) => {
    const { item } = await one(`Correr 30 min ${freq}`);
    expect(item.fields.sessions?.value).toBe(sessions);
    expect(item.fields.minutes?.value).toBe(30);
    expect(item.fields.title?.value).toBe('Correr');
  });
  it('RN-11a: 0 vezes e mais de 7 sessões por semana perguntam (uma sessão por dia)', async () => {
    for (const freq of ['0 vezes', '8 vezes', '10x']) {
      const { item, r } = await one(`Academia 1h, ${freq}`);
      expect(item.fields.sessions).toBeUndefined();
      expect(r.questions.map((q) => [q.field, q.reason])).toEqual([['sessions', 'out-of-range']]);
    }
  });
  it('RN-15a: frase só com duração ("estudar 2h") pergunta as vezes (RN-31a)', async () => {
    const { item, r } = await one('estudar 2h');
    expect(item.fields.minutes?.value).toBe(120);
    expect(item.missing).toEqual(['sessions']);
    expect(r.questions.map((q) => q.field)).toEqual(['sessions']);
  });
  it('RN-15a: frequência fora do vocabulário vira "Não entendi", nunca é suposta', async () => {
    for (const text of ['estudar 2h na semana', 'estudar 2h por dia', 'estudar 2h semanal', 'academia 1h, algumas vezes', 'ler 30 minutos mensalmente']) {
      const r = await run(text);
      expect(r.items).toEqual([]);
      expect(r.unparsed.map((u) => u.reason)).toEqual(['frequency-not-understood']);
    }
  });
  it('RN-15a: duas frequências na frase não se resolvem sozinhas', async () => {
    expect(await reasons('academia 1h, 3 vezes, todo dia')).toEqual(['multiple-frequencies']);
  });
  it('RN-15a: dia da semana nomeado junto de sinal de atividade é "Não entendi" (o contrato não guarda dias)', async () => {
    const text = 'academia 1h terça e quinta, 2 vezes';
    const r = await run(text);
    expect(r.unparsed.map((u) => u.reason)).toEqual(['activity-with-named-days']);
    expect(r.unparsed[0]?.text).toBe(text);
  });
});

describe('RN-12a e RN-13a: janela como preferência e como restrição', () => {
  it.each([
    ['de manhã', 'manha'], ['pela manhã', 'manha'], ['à tarde', 'tarde'], ['de tarde', 'tarde'], ['à noite', 'noite'], ['de noite', 'noite'], ['nas noites', 'noite'],
  ])('RN-12a: "%s" é preferência (%s)', async (phrase, period) => {
    const { item } = await one(`Estudar 1h, 2 vezes ${phrase}`);
    expect(item.fields.window?.value).toEqual({ period, strict: false });
  });
  it.each([
    ['só à noite', 'noite'], ['somente de manhã', 'manha'], ['apenas à tarde', 'tarde'], ['exclusivamente à noite', 'noite'], ['só noite', 'noite'], ['SÓ À NOITE', 'noite'],
  ])('RN-13a: "%s" é restrição (%s)', async (phrase, period) => {
    const { item } = await one(`Treino 1h, 3 vezes ${phrase}`);
    expect(item.fields.window?.value).toEqual({ period, strict: true });
  });
  it('RN-13a: a restrição só vale com a palavra imediatamente antes do período; "só" solto não vira restrição nem preferência', async () => {
    expect(await reasons('estudar só 30 minutos, 2 vezes à noite')).toEqual(['restriction-not-understood']);
    expect(await reasons('só estudar 1h, 2 vezes de manhã')).toEqual(['restriction-not-understood']);
  });
  it('RN-12a: sem palavra de janela não há janela (o padrão do tipo é do planejador)', async () => {
    const { item } = await one('Estudar 1h, 2 vezes');
    expect(item.fields.window).toBeUndefined();
  });
  it('RN-12a: dois períodos diferentes não se resolvem sozinhos', async () => {
    expect(await reasons('estudar 1h, 2 vezes de manhã ou à noite')).toEqual(['multiple-windows']);
  });
  it('RN-12a: "madrugada" e "depois do trabalho" não têm janela no contrato: "Não entendi"', async () => {
    expect(await reasons('estudar 1h, 2 vezes de madrugada')).toEqual(['window-not-understood']);
    expect(await reasons('estudar 1h depois do trabalho')).toEqual(['window-not-understood']);
  });
});

describe('RN-15a: prioridade', () => {
  it.each([
    ['importante', 'alta'], ['prioridade', 'alta'], ['urgente', 'alta'], ['se der', 'baixa'], ['se sobrar', 'baixa'], ['quando puder', 'baixa'],
  ])('RN-15a: "%s" = %s', async (word, priority) => {
    const text = `Estudar 1h, 2 vezes, ${word}`;
    const { item } = await one(text);
    expect(item.fields.priority?.value).toBe(priority);
    expect(item.fields.priority?.origin).toBe('explicit');
    expect(slice(text, item.fields.priority?.span)).toBe(word);
    expect(item.fields.title?.value).toBe('Estudar');
  });
  it('RN-15a: sem palavra a prioridade é média, marcada como padrão', async () => {
    const { item } = await one('Estudar 1h, 2 vezes');
    expect(item.fields.priority).toMatchObject({ value: 'media', origin: 'deduced', note: 'default-priority' });
  });
  it('RN-15a: prioridade alta e baixa juntas não se resolvem sozinhas; "prioritário" está fora do vocabulário', async () => {
    expect(await reasons('estudar 1h, 2 vezes, urgente e se der')).toEqual(['priority-conflict']);
    expect(await reasons('estudar 1h, 2 vezes, prioritário')).toEqual(['priority-not-understood']);
  });
  it('RN-15a: a mesma palavra de prioridade repetida vale uma vez', async () => {
    expect((await one('estudar 1h, 2 vezes, importante, importante')).item.fields.priority?.value).toBe('alta');
  });
});

describe('RN-40a: tipo sugerido por palavra-chave', () => {
  it.each([
    ['Academia 1h, 3 vezes', 3], ['Corrida 30 min, 2 vezes', 3], ['Treino 1h, 3 vezes', 3], ['Estudar 1h, 3 vezes', 2], ['Faculdade 2h, 2 vezes', 2],
    ['Curso 1h, 3 vezes', 2], ['Aula 1h, 3 vezes', 2],
  ])('RN-40a: "%s" sugere o tipo %i', async (text, typeId) => {
    expect((await one(text)).item.fields.typeId).toMatchObject({ value: typeId, origin: 'deduced' });
  });
  it('RN-40a: sem palavra-chave não sugere tipo; sem o tipo no contexto não inventa o ID', async () => {
    expect((await one('Ler 30 minutos, 2 vezes')).item.fields.typeId).toBeUndefined();
    const r = await createRulesInterpreter().interpret({ text: 'Academia 1h, 3 vezes', context: { ...CTX, types: [{ id: 9, name: 'Outros' }] } });
    expect(r.items[0]?.kind === 'activity' && r.items[0].fields.typeId).toBeFalsy();
  });
});

describe('RN-31a e RN-30a: campos faltantes e frases que não são atividade', () => {
  it('RN-31a: frase só com vezes e sem título pergunta o título', async () => {
    const { item, r } = await one('1h, 3 vezes por semana');
    expect(item.fields.title).toBeUndefined();
    expect(item.missing).toEqual(['title']);
    expect(r.questions.map((q) => q.field)).toEqual(['title']);
  });
  it('RN-31a: número solto no fim do título não se resolve sozinho', async () => {
    expect(await reasons('estudar capítulo 3, 2 vezes por semana, 1h')).toEqual(['title-loose-number']);
  });
  it('RN-31a: título acima do limite é "Não entendi"', async () => {
    expect(await reasons(`${'a'.repeat(TITLE_MAX + 1)} 1h, 2 vezes`)).toEqual(['title-too-long']);
  });
  it('RN-31a: os índices das perguntas acompanham o item (várias frases)', async () => {
    const r = await run('Academia 1h, 3 vezes; Estudar 2h; Treino só à noite');
    expect(r.items.map((i) => i.kind)).toEqual(['activity', 'activity', 'activity']);
    expect(r.questions.map((q) => q.id)).toEqual(['1:sessions', '2:minutes', '2:sessions']);
  });
  it('RN-30a: determinística, maiúsculas e acentos são normalizados', async () => {
    const a = await run('ACADEMIA 1H, 3 VEZES POR SEMANA, DE MANHÃ');
    const b = await run('academia 1h, 3 vezes por semana, de manha');
    expect(a.items.map((i) => i.kind === 'activity' && [i.fields.sessions?.value, i.fields.minutes?.value, i.fields.window?.value])).toEqual(
      b.items.map((i) => i.kind === 'activity' && [i.fields.sessions?.value, i.fields.minutes?.value, i.fields.window?.value]),
    );
    expect(await run('Academia 1h, 3x')).toEqual(await run('Academia 1h, 3x'));
  });
  it('RN-30a: os spans apontam o texto original, também com acento decomposto e emoji antes', async () => {
    const text = '💪 Academia 1h, 3 vezes por semana, de manhã';
    const { item } = await one(text);
    expect(slice(text, item.fields.window?.span)).toBe('de manhã');
    expect(slice(text, item.fields.minutes?.span)).toBe('1h');
  });
});

describe('RF-03 x RF-04: desambiguação fixo e atividade', () => {
  it.each([
    ['estudar 2h', true], ['ler 30 minutos', true], ['Estudar 2h por semana', true], ['academia 1h, 3x', true], ['treino só à noite', true],
    ['estudar 1h30', true], ['estudar por 2 horas', true], ['correr 30 min todo dia', true],
    ['seg 9 às 18', false], ['academia terça 7h', false], ['inglês sábado 10h', false], ['faculdade terça e quinta das 19h às 22h30', false],
    ['almoço todo dia ao meio-dia por 1 hora', false], ['às 6', false], ['trabalho de segunda a sexta, 9h às 18h', false],
    ['Preciso ver mais a minha mãe', false], ['plantão sexta 22h às 6h', false], ['estudar às 7 por 2 horas', false],
  ])('RF-03: "%s" é atividade? %s', (text, activity) => {
    expect(isActivityPhrase(normalize(text).text)).toBe(activity);
  });
  it('RF-04: "estudar 2h" sem dia é atividade (pergunta as vezes); "seg 9 às 18" é fixo; "academia terça 7h" é fixo', async () => {
    expect((await run('estudar 2h')).items[0]?.kind).toBe('activity');
    const seg = await run('seg 9 às 18');
    expect(seg.items[0]?.kind).toBe('fixed');
    expect(seg.unparsed).toEqual([]);
    const ter = await run('academia terça 7h');
    expect(ter.items[0]?.kind).toBe('fixed');
  });
  it('RF-04: as sete frases de fixo do PRD continuam fixos, sem pergunta de atividade', async () => {
    const frases = [
      'trabalho de segunda a sexta, 9h às 18h', 'faculdade terça e quinta das 19h às 22h30', 'almoço todo dia ao meio-dia por 1 hora',
      'inglês sábado 10h', 'plantão sexta 22h às 6h', 'às 6', 'reunião segunda das 10 às 11 da noite',
    ];
    for (const f of frases) {
      const r = await run(f);
      expect(r.items.every((i) => i.kind === 'fixed'), f).toBe(true);
    }
  });
  it('RF-04: fixo e atividade na mesma entrada, na ordem do texto', async () => {
    const r = await run('Trabalho seg a sex 9h às 18h; Academia 1h, 3 vezes por semana, de manhã');
    expect(r.items.map((i) => i.kind)).toEqual(['fixed', 'activity']);
    expect(r.questions).toEqual([]);
  });
  it('RF-04: spans de uma frase depois da primeira voltam no texto inteiro', async () => {
    const text = 'Trabalho seg a sex 9h às 18h; Estudar 2h por semana';
    const r = await run(text);
    const item = r.items[1];
    expect(item?.kind === 'activity' && slice(text, item.fields.minutes?.span)).toBe('2h por semana');
  });
});

describe('RN-73a: limites e desempenho', () => {
  it('RN-73a: as constantes duplicadas do interpretador são iguais às do domínio e às regras', () => {
    expect(TITLE_MAX).toBe(LIMITS.itemTitleMax);
    expect(SESSIONS_PER_WEEK_MAX).toBe(7);
    expect(SESSION_MIN).toBe(15);
    expect(SESSION_MAX).toBe(480);
    expect(SPLIT_SESSION_MAX).toBe(90);
    expect(DURATION_SUGGESTIONS).toEqual([30, 60, 120]);
    expect(roundUpTo15(1)).toBe(15);
    expect(roundUpTo15(16)).toBe(30);
  });
  it('RN-73a: texto de 2000 caracteres de atividade é processado; 2001 devolve "Não entendi" sem processar', async () => {
    const ok = await run(`${'a'.repeat(1900)} 1h, 3x`.slice(0, 2000));
    expect(ok.unparsed.length + ok.items.length).toBeGreaterThan(0);
    const big = await run('a'.repeat(2001));
    expect(big.unparsed.map((u) => u.reason)).toEqual(['text-too-long']);
  });
  it('RN-73a: 60 atividades na mesma entrada: 50 itens e o resto "Não entendi" (too-many-items)', async () => {
    const r = await run(Array.from({ length: 60 }, () => 'Academia 1h, 3x').join('; '));
    expect(r.items).toHaveLength(50);
    expect(r.unparsed.map((u) => u.reason)).toEqual(Array.from({ length: 10 }, () => 'too-many-items'));
  });
  it('RN-73a: entradas hostis de 2000 caracteres ficam em tempo linear (nada de backtracking)', async () => {
    const hostile = [
      '1h '.repeat(660), 'por semana '.repeat(180), '3 vezes '.repeat(250), 'só '.repeat(660), 'de manhã '.repeat(220), '1 '.repeat(1000),
      `${'0'.repeat(1990)}h x`, 'estudar '.repeat(250), '1h e '.repeat(400), 'meia hora '.repeat(200),
    ];
    const t0 = performance.now();
    for (const text of hostile) await run(text.slice(0, 2000));
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});

describe('T-022 correção: hora do relógio x duração (G1, D-74)', () => {
  it.each(['1h', '2h', '3h', '4h'])('fronteira: "estudar %s" é duração de atividade (1 a 4 h)', async (d) => {
    const r = await run(`estudar ${d}`);
    expect(r.items[0]?.kind).toBe('activity');
    const item = r.items[0];
    expect(item?.kind === 'activity' ? item.fields.minutes?.value : 0).toBe(Number(d.slice(0, 1)) * 60);
  });
  it.each(['5h', '6h', '7h', '8h', '10h', '12h', '14h', '23h', '24h'])('fronteira: "academia %s" solta é horário (vai para fixos; sem dia, "Não entendi"; nunca atividade)', async (d) => {
    expect(isActivityPhrase(normalize(`academia ${d}`).text)).toBe(false);
    const r = await run(`academia ${d}`);
    expect(r.items.some((i) => i.kind === 'activity')).toBe(false);
    expect(r.unparsed.length + r.questions.length).toBeGreaterThan(0);
  });
  it.each(['trabalho 8h', 'inglês 10h', 'reunião 14h', 'almoço 12h', 'aula 8h'])('"%s" não vira duração (RN-31)', async (text) => {
    expect(isActivityPhrase(normalize(text).text)).toBe(false);
    expect((await run(text)).items.some((i) => i.kind === 'activity')).toBe(false);
  });
  it('com dia nomeado, o leitor de fixos pergunta o período e a duração', async () => {
    const r = await run('inglês sábado 10h');
    expect(r.items[0]?.kind).toBe('fixed');
    expect(r.questions.length).toBeGreaterThan(0);
  });
  it.each(['estudar 5h por semana', 'estudar por 7h', 'academia 7 horas', 'academia 7h, 3 vezes por semana', 'estudar 6h30 minutos'])(
    'com "por", unidade por extenso ou sinal de atividade, "%s" segue como atividade', (text) => {
      expect(isActivityPhrase(normalize(text).text)).toBe(true);
    });
  it('"estudar 2h por semana" e "academia 1h, 3 vezes por semana" continuam atividade', async () => {
    expect((await one('estudar 2h por semana')).item.fields.sessions?.value).toBe(2);
    expect((await one('academia 1h, 3 vezes por semana')).item.fields.minutes?.value).toBe(60);
  });
});

describe('T-022 correção: frequência fora do vocabulário (G2) e duração embutida (M2)', () => {
  it.each(['estudar 1h todo dia útil', 'estudar 1h dia útil', 'estudar 1h toda semana', 'estudar 1h cada dia', 'estudar 1h todo dia útil, 3 vezes'])(
    '"%s" é "Não entendi" com motivo de frequência, nunca 7 sessões', async (text) => {
      const r = await run(text);
      expect(r.items).toEqual([]);
      expect(r.unparsed.map((u) => u.reason).every((x) => x === 'frequency-not-understood' || x === 'multiple-frequencies')).toBe(true);
      expect(r.unparsed).toHaveLength(1);
    });
  it('"estudar 1h dias úteis" e "estudar 1h todo dia" continuam valendo', async () => {
    expect((await one('estudar 1h dias úteis')).item.fields.sessions?.value).toBe(5);
    expect((await one('estudar 1h todo dia')).item.fields.sessions?.value).toBe(7);
  });
  it('M2: "correr 30 min às 6" não vira fixo com título "correr 30 min"', async () => {
    const r = await run('correr 30 min às 6');
    expect(r.items.some((i) => i.kind === 'fixed' && /min/.test(i.fields.title?.value ?? ''))).toBe(false);
    expect(r.unparsed.map((u) => u.reason)).toEqual(['duration-not-understood']);
  });
});
