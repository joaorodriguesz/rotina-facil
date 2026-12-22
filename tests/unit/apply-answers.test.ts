// T-032: respostas às perguntas de campo faltante ou ambíguo (RN-31, RN-34, E-02). Frases fictícias.
import { describe, expect, it } from 'vitest';
import { presentedQuestions } from '../../src/app/entry';
import { applyAnswers, createRulesInterpreter, type InterpretInput, type InterpretResult } from '../../src/interpreter';

const context: InterpretInput['context'] = { today: '2026-12-22', weekStart: 0, types: [], activeDay: { start: 360, end: 1320 } };
const read = (text: string): Promise<InterpretResult> => createRulesInterpreter().interpret({ text, context });
const ids = (r: InterpretResult) => r.questions.map((q) => q.id);

describe('applyAnswers', () => {
  it('a pergunta que nasce de uma resposta continua apresentada depois de respondida', async () => {
    const base = await read('plantão sexta às 10 por 16 horas');
    const shown = (answers: Record<string, number>) => presentedQuestions(base, answers).map((q) => q.id);
    expect(shown({})).toEqual(['0:start']);
    expect(shown({ '0:start': 600 })).toEqual(['0:start', '0:duration']);
    expect(shown({ '0:start': 600, '0:duration': 60 })).toEqual(['0:start', '0:duration']);
    expect(shown({ '0:start': 600, '0:duration': 1425 })).toEqual(['0:start', '0:duration']);
  });

  it.each([
    ['só U+200B', '\u200B\u200B'],
    ['U+202E', '\u202E'],
    ['surrogate solto', 'a\uD800'],
    ['preenchimento invisível', '\u3164'],
  ])('nome sem caractere visível é recusado: %s', async (_name, title) => {
    const base = await read('seg 9 às 18');
    expect(ids(applyAnswers(base, { '0:title': title }))).toEqual(['0:title']);
  });

  it('nome com acento decomposto ou emoji é aceito', async () => {
    const base = await read('seg 9 às 18');
    for (const title of ['e\u0301', '\u{1F3CB}\uFE0F']) expect(ids(applyAnswers(base, { '0:title': title }))).toEqual([]);
  });

  it('RN-34a: "academia às 6" pergunta o período e segue com a resposta', async () => {
    const base = await read('academia às 6');
    expect(ids(base)).toEqual(['0:days', '0:start', '0:duration']);
    const done = applyAnswers(base, { '0:days': '4,0,2,0', '0:start': 1080, '0:duration': 60 });
    expect(done.questions).toEqual([]);
    expect(done.items[0]).toMatchObject({
      missing: [],
      fields: { days: { value: [0, 2, 4] }, start: { value: 1080 }, end: { value: 1140 }, duration: { value: 60 } },
    });
  });

  it('não altera o resultado original e responde em partes', async () => {
    const base = await read('academia às 6');
    const copy = structuredClone(base);
    const partial = applyAnswers(base, { '0:start': 360 });
    expect(ids(partial)).toEqual(['0:days', '0:duration']);
    expect(partial.items[0]).toMatchObject({ missing: ['days', 'end'], fields: { start: { value: 360 } } });
    expect(base).toEqual(copy);
  });

  it('o interpretador aplica `answers` do contrato', async () => {
    const answers = { '0:days': '1', '0:start': 360, '0:duration': 30 };
    const viaContract = await createRulesInterpreter().interpret({ text: 'academia às 6', context, answers });
    expect(viaContract).toEqual(applyAnswers(await read('academia às 6'), answers));
  });

  it.each([
    ['valor fora das opções', { '0:start': 600 }, '0:start'],
    ['texto no lugar de hora', { '0:start': '360' }, '0:start'],
    ['duração fora da grade', { '0:duration': 50 }, '0:duration'],
    ['duração de 24 h', { '0:duration': 1440 }, '0:duration'],
    ['dia inexistente', { '0:days': '7' }, '0:days'],
    ['sem dia', { '0:days': '' }, '0:days'],
  ])('RN-31a: resposta inválida (%s) mantém a pergunta', async (_name, answers, id) => {
    const result = applyAnswers(await read('academia às 6'), answers);
    expect(ids(result)).toContain(id);
  });

  it('RN-66a: duração que passa da meia-noite só vale a partir das 17:00', async () => {
    const base = await read('plantão sexta às 10');
    const night = applyAnswers(base, { '0:start': 1320, '0:duration': 480 });
    expect(night.questions).toEqual([]);
    expect(night.items[0]).toMatchObject({ crossesMidnight: true, fields: { end: { value: 360 } } });
    const morning = applyAnswers(base, { '0:start': 600, '0:duration': 900 });
    expect(ids(morning)).toEqual(['0:duration']);
    expect(morning.items[0]).toMatchObject({ missing: ['end'] });
  });

  it('duração dita que não cabe no início escolhido vira pergunta de duração', async () => {
    const base = await read('plantão sexta às 10 por 16 horas');
    expect(ids(base)).toEqual(['0:start']);
    const morning = applyAnswers(base, { '0:start': 600 });
    expect(ids(morning)).toEqual(['0:duration']);
    expect(applyAnswers(base, { '0:start': 600, '0:duration': 60 }).items[0]).toMatchObject({ fields: { end: { value: 660 } } });
    // 22:00 + 16 h terminaria às 14:00: fora do que RN-66 aceita, então também pergunta
    expect(ids(applyAnswers(base, { '0:start': 1320 }))).toEqual(['0:duration']);
  });

  it('responde vezes, duração e nome de atividade', async () => {
    const base = await read('Treino só à noite');
    expect(ids(base).sort()).toEqual(['0:minutes', '0:sessions']);
    expect(applyAnswers(base, { '0:minutes': 45, '0:sessions': 8 }).questions.map((q) => q.field)).toEqual(['sessions']);
    const done = applyAnswers(base, { '0:minutes': 45, '0:sessions': 3 });
    expect(done.questions).toEqual([]);
    expect(done.items[0]).toMatchObject({ missing: [], fields: { minutes: { value: 45 }, sessions: { value: 3 } } });
  });

  it('nome respondido é aparado e limitado a 80 caracteres', async () => {
    const base = await read('seg 9 às 18');
    expect(ids(base)).toEqual(['0:title']);
    expect(ids(applyAnswers(base, { '0:title': '   ' }))).toEqual(['0:title']);
    expect(ids(applyAnswers(base, { '0:title': 'a'.repeat(81) }))).toEqual(['0:title']);
    expect(applyAnswers(base, { '0:title': '  Curso  ' }).items[0]).toMatchObject({ fields: { title: { value: 'Curso' } } });
  });
});
