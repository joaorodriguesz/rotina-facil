import { describe, expect, it } from 'vitest';
import { interpretFixedSegment } from '../../src/interpreter';
import { createRulesInterpreter, DURATION_SUGGESTIONS, ITEMS_MAX, roundToGrid, TITLE_MAX } from '../../src/interpreter';
import type { InterpretInput, InterpretResult, ParsedItem } from '../../src/interpreter';
import { LIMITS } from '../../src/domain/limits';
import { roundTimeToGrid } from '../../src/domain/time/grid';
import { splitOvernight } from '../../src/domain/rules/overnight';

const TYPES = [
  { id: 1, name: 'Trabalho' },
  { id: 2, name: 'Estudos' },
  { id: 3, name: 'Treino' },
  { id: 4, name: 'Pessoal' },
  { id: 5, name: 'Outros' },
];
const CTX: InterpretInput['context'] = { today: '2026-12-21', weekStart: 0, types: TYPES, activeDay: { start: 360, end: 1320 } };
const run = (text: string, types = TYPES): Promise<InterpretResult> => createRulesInterpreter().interpret({ text, context: { ...CTX, types } });

type Fixed = Extract<ParsedItem, { kind: 'fixed' }>;
async function one(text: string): Promise<{ item: Fixed; r: InterpretResult }> {
  const r = await run(text);
  expect(r.unparsed).toEqual([]);
  expect(r.items).toHaveLength(1);
  const item = r.items[0];
  if (item?.kind !== 'fixed') throw new Error('esperava um fixo');
  return { item, r };
}
const val = <T>(f: { value: T } | undefined): T | undefined => f?.value;

describe('RF-03 e RN-34a: as sete frases do PRD', () => {
  it('RF-03 (a) "trabalho de segunda a sexta, 9h às 18h": seg-sex 09:00-18:00, tipo Trabalho, 9h por dedução única (RN-34a)', async () => {
    const text = 'trabalho de segunda a sexta, 9h às 18h';
    const { item, r } = await one(text);
    expect(val(item.fields.days)).toEqual([0, 1, 2, 3, 4]);
    expect(val(item.fields.start)).toBe(540);
    expect(val(item.fields.end)).toBe(1080);
    expect(item.fields.start?.origin).toBe('deduced');
    expect(item.fields.start?.note).toBe('range-deduced');
    expect(item.fields.end?.origin).toBe('explicit');
    expect(val(item.fields.title)).toBe('trabalho');
    expect(val(item.fields.typeId)).toBe(1);
    expect(item.missing).toEqual([]);
    expect(item.crossesMidnight).toBeUndefined();
    expect(r.questions).toEqual([]);
    const [a, b] = item.fields.days?.span ?? [0, 0];
    expect(text.slice(a, b)).toBe('de segunda a sexta');
    const [c, d] = item.fields.start?.span ?? [0, 0];
    expect(text.slice(c, d)).toBe('9h');
  });

  it('RF-03 (b) "faculdade terça e quinta das 19h às 22h30": ter e qui 19:00-22:30, tipo Estudos (RN-34a, RN-40a)', async () => {
    const { item, r } = await one('faculdade terça e quinta das 19h às 22h30');
    expect(val(item.fields.days)).toEqual([1, 3]);
    expect(val(item.fields.start)).toBe(1140);
    expect(val(item.fields.end)).toBe(1350);
    expect(val(item.fields.title)).toBe('faculdade');
    expect(val(item.fields.typeId)).toBe(2);
    expect(item.fields.start?.origin).toBe('explicit');
    expect(r.questions).toEqual([]);
  });

  it('RF-03 (c) "almoço todo dia ao meio-dia por 1 hora": 7 dias 12:00-13:00, duração distinta de horário (RN-34a)', async () => {
    const { item, r } = await one('almoço todo dia ao meio-dia por 1 hora');
    expect(val(item.fields.days)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(val(item.fields.start)).toBe(720);
    expect(val(item.fields.end)).toBe(780);
    expect(item.fields.end?.note).toBe('end-from-duration');
    expect(val(item.fields.duration)).toBe(60);
    expect(val(item.fields.title)).toBe('almoço');
    expect(item.fields.typeId).toBeUndefined();
    expect(r.questions).toEqual([]);
  });

  it('RF-03 (d) "inglês sábado 10h": pergunta o período (manhã ou noite) e a duração (RN-31a, RN-34a)', async () => {
    const { item, r } = await one('inglês sábado 10h');
    expect(val(item.fields.days)).toEqual([5]);
    expect(val(item.fields.title)).toBe('inglês');
    expect(item.fields.start).toBeUndefined();
    expect(item.fields.end).toBeUndefined();
    expect(item.missing).toEqual(['start', 'end']);
    const start = r.questions.find((q) => q.field === 'start');
    expect(start).toMatchObject({ reason: 'time-no-period', candidates: [600, 1320] });
    const dur = r.questions.find((q) => q.field === 'duration');
    expect(dur).toMatchObject({ reason: 'field-missing', candidates: [30, 60, 120] });
    expect(r.questions).toHaveLength(2);
  });

  it('RF-03 (e) "plantão sexta das 22h às 6h": só marca a travessia da meia-noite; a divisão em par é do domínio (RN-66a)', async () => {
    const text = 'plantão sexta das 22h às 6h';
    const { item, r } = await one(text);
    expect(val(item.fields.days)).toEqual([4]);
    expect(val(item.fields.start)).toBe(1320);
    expect(val(item.fields.end)).toBe(360);
    expect(item.crossesMidnight).toBe(true);
    expect(item.fields.end?.origin).toBe('deduced');
    expect(r.questions).toEqual([]);
    const [a, b] = item.fields.end?.span ?? [0, 0];
    expect(text.slice(a, b)).toBe('6h');
  });

  it('RF-03 (f) "academia às 6": pergunta manhã ou tarde/noite (RN-34a)', async () => {
    const { item, r } = await one('academia às 6');
    expect(val(item.fields.title)).toBe('academia');
    expect(val(item.fields.typeId)).toBe(3);
    expect(item.fields.start).toBeUndefined();
    const q = r.questions.find((x) => x.field === 'start');
    expect(q).toMatchObject({ reason: 'time-no-period', candidates: [360, 1080] });
    expect(r.questions.map((x) => x.field).sort()).toEqual(['days', 'duration', 'start']);
  });

  it('RF-03 (g) "reunião às 10 da noite por 1 hora": 22:00-23:00 (RN-34a)', async () => {
    const { item, r } = await one('reunião às 10 da noite por 1 hora');
    expect(val(item.fields.start)).toBe(1320);
    expect(val(item.fields.end)).toBe(1380);
    expect(item.fields.start?.origin).toBe('explicit');
    expect(item.crossesMidnight).toBeUndefined();
    expect(r.questions.map((q) => q.field)).toEqual(['days']);
  });
});

describe('RF-03: dias, horas e títulos (RN-30a, RN-34a)', () => {
  it('RF-03 "trabalho seg a sex das 8h às 17h": cinco dias, 08:00-17:00 (RN-30a)', async () => {
    const { item } = await one('trabalho seg a sex das 8h às 17h');
    expect(val(item.fields.days)).toEqual([0, 1, 2, 3, 4]);
    expect([val(item.fields.start), val(item.fields.end)]).toEqual([480, 1020]);
  });
  it('RF-03: lista, "dias úteis" e "fins de semana" (RN-30a)', async () => {
    expect(val((await one('treino seg, qua e sex das 6 às 7 da manhã')).item.fields.days)).toEqual([0, 2, 4]);
    expect(val((await one('trabalho dias úteis das 9h às 18h')).item.fields.days)).toEqual([0, 1, 2, 3, 4]);
    expect(val((await one('feira fins de semana das 8h às 12h')).item.fields.days)).toEqual([5, 6]);
  });
  it('RN-34a: "das 7 às 9 da noite" = 19:00-21:00 (marcador final vale para as duas pontas)', async () => {
    const { item } = await one('aula terça das 7 às 9 da noite');
    expect([val(item.fields.start), val(item.fields.end)]).toEqual([1140, 1260]);
    expect(item.fields.start?.note).toBe('marker-shared-by-range');
  });
  it('RN-34a: "e meia" e "meia-noite" como fim', async () => {
    expect(val((await one('curso quarta das 7 às 9 e meia da noite')).item.fields.end)).toBe(1290);
    const { item } = await one('plantão sábado das 22h à meia-noite');
    expect([val(item.fields.start), val(item.fields.end)]).toEqual([1320, 1440]);
    expect(item.crossesMidnight).toBeUndefined();
  });
  it('RF-03: duração em minutos e "uma hora e meia" (distinta de horário)', async () => {
    expect(val((await one('reunião segunda às 14h por 90 minutos')).item.fields.end)).toBe(930);
    expect(val((await one('reunião segunda às 14h por uma hora e meia')).item.fields.duration)).toBe(90);
    expect(val((await one('reunião segunda às 14h por 1h30')).item.fields.end)).toBe(930);
  });
  it('RF-03: frase sem dia pergunta o dia, sem título pergunta o título (RN-31a)', async () => {
    const r = await run('seg a sex das 8h às 17h');
    const item = r.items[0];
    expect(item?.kind === 'fixed' && item.fields.title).toBeFalsy();
    expect(r.questions.map((q) => q.field)).toEqual(['title']);
  });
  it('RF-03: duas frases separadas por ponto e vírgula viram dois itens com índices próprios', async () => {
    const r = await run('trabalho seg a sex das 8h às 17h; academia às 6');
    expect(r.items).toHaveLength(2);
    expect(r.questions.every((q) => q.itemIndex === 1 && q.id.startsWith('1:'))).toBe(true);
  });
  it('RN-40a: sem o tipo no contexto não inventa o ID; sem palavra-chave não sugere tipo', async () => {
    const r = await run('trabalho seg a sex das 8h às 17h', []);
    expect(r.items[0]?.kind === 'fixed' && r.items[0].fields.typeId).toBeUndefined();
    expect((await one('terapia quinta das 15h às 16h')).item.fields.typeId).toBeUndefined();
  });
});

describe('RN-02a: arredondamento à grade de 15 min com aviso por campo', () => {
  it('RN-02a: "9h07" vira 09:00 com aviso "ajustei de 9h07 para 09:00"', async () => {
    const { item } = await one('trabalho segunda das 9h07 às 18h');
    expect(val(item.fields.start)).toBe(540);
    expect(item.fields.start?.origin).toBe('rounded');
    expect(item.fields.start?.adjustedFrom).toBe(547);
  });
  it('RN-02a: explícito fora da grade também arredonda (19h08 vai a 19:15; 22h53 vai a 23:00)', async () => {
    const { item } = await one('faculdade terça das 19h08 às 22h53');
    expect([val(item.fields.start), val(item.fields.end)]).toEqual([1155, 1380]);
    expect(item.fields.end?.adjustedFrom).toBe(1373);
  });
  it('RN-02a: duração fora da grade arredonda o fim calculado (09:00 + 40 min = 09:45)', async () => {
    const { item } = await one('reunião segunda às 14h por 40 minutos');
    expect(val(item.fields.end)).toBe(885);
    expect(item.fields.end?.origin).toBe('rounded');
    expect(item.fields.end?.adjustedFrom).toBe(880);
  });
  it('RN-02a e RN-31a: início = fim depois de arredondar não grava e pergunta o fim', async () => {
    const r = await run('reunião segunda das 14h00 às 14h05');
    const item = r.items[0];
    expect(item?.kind === 'fixed' && item.fields.end).toBeFalsy();
    expect(item?.kind === 'fixed' && item.missing).toContain('end');
    expect(r.questions.find((q) => q.field === 'duration')).toBeDefined();
  });
  it('RN-02a: início que arredonda para 24:00 não existe (RN-01): "Não entendi"', async () => {
    const r = await run('ronda segunda às 23h56 por 1 hora');
    expect(r.items).toEqual([]);
    expect(r.unparsed[0]?.reason).toBe('start-rounds-to-24h');
  });
  it('RN-02a: a regra do interpretador é igual à do domínio em todos os minutos do dia', () => {
    for (let m = 0; m <= 1440; m += 1) {
      const d = roundTimeToGrid(m);
      expect(roundToGrid(m)).toEqual({ value: d?.value, adjustedFrom: d?.adjustedFrom });
    }
  });
  it('RN-73a: as constantes duplicadas do interpretador são iguais às do domínio', () => {
    expect(TITLE_MAX).toBe(LIMITS.itemTitleMax);
    expect(ITEMS_MAX).toBe(LIMITS.itemsPerInterpretation);
    expect(DURATION_SUGGESTIONS).toEqual([30, 60, 120]);
  });
});

describe('RN-31a e RN-30a: nunca chuta, só o que está no vocabulário', () => {
  const cases: ReadonlyArray<readonly [string, string]> = [
    ['Preciso ver mais a minha mãe', 'no-rule-matched'],
    ['almoço depois do trabalho', 'no-rule-matched'],
    ['inglês sex a seg das 8h às 9h', 'range-backwards'],
    ['reunião segunda 9h e quarta 10h', 'multiple-day-expressions'],
    ['reunião segunda das 9h às 10h e das 14h às 15h', 'multiple-times'],
    ['reunião segunda por semana das 9h às 10h', 'activity-with-named-days'],
    ['reunião segunda por muito tempo às 9h', 'duration-not-understood'],
    ['reunião segunda das 9h às 10h por 1 hora', 'duration-and-end'],
    ['reunião segunda das 10 da noite às 9 da noite', 'end-not-after-start'],
    ['reunião segunda das 25h às 26h', 'not-a-range'],
  ];
  it.each(cases)('RN-31a: "%s" vira "Não entendi" (%s), sem item', async (text, reason) => {
    const r = await run(text);
    expect(r.items).toEqual([]);
    expect(r.questions).toEqual([]);
    expect(r.unparsed.map((u) => u.reason)).toEqual([reason]);
    expect(r.unparsed[0]?.text).toBe(text.trim());
  });
  it('RN-31a: o leitor de fixos, chamado direto, recusa frase de atividade (a decisão fixo x atividade é de `isActivityPhrase`, T-022)', () => {
    for (const text of ['academia 1h, 3 vezes por semana, de manhã', 'estudar 2h por semana', 'treino só à noite']) {
      const out = interpretFixedSegment(text, 0, 0, CTX);
      expect(out).toMatchObject({ kind: 'unparsed', reason: 'not-a-fixed-commitment' });
    }
  });
  it('RN-31a: "quero ter a sexta às 9h" não vira terça (D-71)', async () => {
    const { item } = await one('almoço sexta às 9h por 1 hora');
    expect(val(item.fields.days)).toEqual([4]);
    const r = await run('quero ter 9h às 10h');
    expect(r.items[0]?.kind === 'fixed' && r.items[0].fields.days).toBeUndefined();
  });
  it('RN-31a: título acima de 80 caracteres é "Não entendi"', async () => {
    const r = await run(`${'a'.repeat(81)} segunda das 9h às 10h`);
    expect(r.unparsed[0]?.reason).toBe('title-too-long');
  });
  it('RN-30a: mesma entrada, mesma saída, e nenhuma rede (sem fetch)', async () => {
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = ((...a: Parameters<typeof fetch>) => {
      calls += 1;
      return original(...a);
    }) as typeof fetch;
    try {
      const a = await run('trabalho seg a sex das 9h às 18h');
      expect(await run('trabalho seg a sex das 9h às 18h')).toEqual(a);
    } finally {
      globalThis.fetch = original;
    }
    expect(calls).toBe(0);
  });
  it('RN-73a: mais de 50 itens: o excedente vira "Não entendi" e o texto de 2000 caracteres é processado', async () => {
    const one1 = 'trabalho seg das 9h às 10h';
    const r = await run(Array.from({ length: 51 }, () => one1).join('; '));
    expect(r.items).toHaveLength(50);
    expect(r.unparsed.map((u) => u.reason)).toEqual(['too-many-items']);
    const long = `trabalho seg das 9h às 10h ${', '.repeat(900)}`;
    expect(long.length).toBeLessThanOrEqual(2000);
    expect((await run(long)).items).toHaveLength(1);
  });
  it('RN-73a: texto longo e hostil é linear (sem backtracking catastrófico)', async () => {
    for (const unit of ['9h as ', 'das 1 a ', 'seg e ter, ', 'por 1 ', 'meio-dia ']) {
      const text = unit.repeat(Math.floor(1990 / unit.length));
      const t0 = performance.now();
      await run(text);
      expect(performance.now() - t0).toBeLessThan(1500);
    }
  });
});

describe('RN-66a: travessia da meia-noite só marcada (RF-03 e)', () => {
  it('RN-66a: "22h às 6 da manhã" cruza com fim explícito; "10h às 6h" pergunta as duas pontas e não marca travessia', async () => {
    const { item } = await one('plantão sexta das 22h às 6 da manhã');
    expect(item.crossesMidnight).toBe(true);
    expect(item.fields.end?.origin).toBe('explicit');
    expect(val(item.fields.end)).toBe(360);
    const r = await run('plantão sexta das 10h às 6h');
    expect(r.questions.map((q) => q.field).sort()).toEqual(['end', 'start']);
    expect(r.items[0]?.kind === 'fixed' && r.items[0].crossesMidnight).toBeFalsy();
  });
  it('RN-66a: início por duração que passa de 24:00 cruza ("às 23h por 2 horas" = 23:00 até 01:00)', async () => {
    const { item } = await one('ronda sábado às 23h por 2 horas');
    expect([val(item.fields.start), val(item.fields.end), item.crossesMidnight]).toEqual([1380, 60, true]);
  });
});

describe('RN-34a e RN-31a: intervalo "X às Y" sem "das" antes (G1) lido por inteiro, nunca com número no título', () => {
  const cases: [string, string | undefined, number, number, number[] | undefined][] = [
    ['trabalho segunda 9 às 18', 'trabalho', 540, 1080, [0]],
    ['reunião segunda 14 às 15', 'reunião', 840, 900, [0]],
    ['trabalho seg 9 às 18', 'trabalho', 540, 1080, [0]],
    ['trabalho seg 9 as 18', 'trabalho', 540, 1080, [0]],
    ['trabalho 9h as 18h', 'trabalho', 540, 1080, undefined],
    ['trabalho 9 às 18', 'trabalho', 540, 1080, undefined],
    ['reunião 14 às 15', 'reunião', 840, 900, undefined],
    ['trabalho das 9 às 18', 'trabalho', 540, 1080, undefined],
    ['trabalho segunda das 9 às 18', 'trabalho', 540, 1080, [0]],
    ['reunião segunda 9 até 18', 'reunião', 540, 1080, [0]],
  ];
  it.each(cases)('RN-34a: "%s" vira início/fim certos e título limpo', async (text, title, start, end, days) => {
    const { item } = await one(text);
    expect(val(item.fields.title)).toBe(title);
    expect(val(item.fields.start)).toBe(start);
    expect(val(item.fields.end)).toBe(end);
    expect(val(item.fields.days)).toEqual(days);
    expect(item.crossesMidnight).toBeUndefined();
  });
  it('RN-31a: "reunião segunda 9 às 10" (as duas pontas ambíguas) pergunta e não põe número no título', async () => {
    const r = await run('reunião segunda 9 às 10');
    const item = r.items[0];
    expect(item?.kind === 'fixed' && item.fields.title?.value).toBe('reunião');
    expect(r.questions.map((q) => q.field).sort()).toEqual(['end', 'start']);
  });
  it('RN-31a: título nunca termina em número solto ("por 1 hora e 7" vira "Não entendi")', async () => {
    const r = await run('reunião segunda às 9h por 1 hora e 7');
    expect(r.items).toEqual([]);
    expect(r.unparsed).toHaveLength(1);
  });
});

describe('RN-66a e D-73: fim 0h é 24:00, turnos de 12 h e limite de 24 h (G2, M1, M3)', () => {
  it('RN-66a: "22h às 0h", "22h às 00:00" e "22h às meia-noite" saem iguais: fim 1440, sem travessia', async () => {
    for (const text of ['plantão sexta das 22h às 0h', 'plantão sexta das 22h às 00:00', 'plantão sexta das 22h à meia-noite']) {
      const { item } = await one(text);
      expect([val(item.fields.start), val(item.fields.end), item.crossesMidnight]).toEqual([1320, 1440, undefined]);
    }
  });
  it.each([['19h às 7h', 1140, 420], ['18h às 6h', 1080, 360], ['20h às 8h', 1200, 480], ['22h às 10h', 1320, 600]])(
    'RN-66a: turno de 12 h "plantão sexta %s" cruza a meia-noite sem pergunta (D-73)',
    async (hours, start, end) => {
      const { item, r } = await one(`plantão sexta das ${hours}`);
      expect([val(item.fields.start), val(item.fields.end), item.crossesMidnight]).toEqual([start, end, true]);
      expect(r.questions).toEqual([]);
    },
  );
  it('D-22: "das 10 da noite às 9 da noite" e início antes das 17:00 seguem "Não entendi"', async () => {
    for (const text of ['reunião segunda das 10 da noite às 9 da noite', 'plantão sexta das 16h às 4h']) {
      const r = await run(text);
      expect(r.items).toEqual([]);
      expect(r.unparsed).toHaveLength(1);
    }
  });
  it('D-73: travessia por duração só com início >= 17:00 e fim <= 12:00 ("21h por 20 horas" é "Não entendi")', async () => {
    for (const text of ['plantão sexta às 21h por 20 horas', 'plantão sexta às 22h por 23 horas', 'plantão sexta às 22h por 24 horas']) {
      const r = await run(text);
      expect(r.items).toEqual([]);
      expect(r.unparsed).toHaveLength(1);
    }
    const { item } = await one('plantão sexta às 22h por 14 horas');
    expect([val(item.fields.end), item.crossesMidnight]).toEqual([720, true]);
  });
});

describe('RN-66a: composição interpretador -> splitOvernight (T-015)', () => {
  it('RN-66a: a frase (e) vira o par sexta 22:00-24:00 + sábado 00:00-06:00 no domínio', async () => {
    const { item } = await one('plantão sexta das 22h às 6h');
    const sp = splitOvernight(val(item.fields.days) ?? [], val(item.fields.start) ?? -1, val(item.fields.end) ?? -1);
    expect(sp).toEqual({
      ok: true,
      value: { kind: 'pair', first: { days: [4], start: 1320, end: 1440 }, second: { days: [5], start: 0, end: 360 } },
    });
  });
  it('RN-66a: domingo vira segunda; "22h às 0h" e "22h às meia-noite" são bloco único', async () => {
    const dom = await one('plantão domingo das 19h às 7h');
    const sp = splitOvernight(val(dom.item.fields.days) ?? [], val(dom.item.fields.start) ?? -1, val(dom.item.fields.end) ?? -1);
    expect(sp.ok && sp.value.kind === 'pair' && sp.value.second.days).toEqual([0]);
    for (const text of ['plantão sexta das 22h às 0h', 'plantão sexta das 22h às meia-noite']) {
      const { item } = await one(text);
      const one1 = splitOvernight(val(item.fields.days) ?? [], val(item.fields.start) ?? -1, val(item.fields.end) ?? -1);
      expect(one1).toEqual({ ok: true, value: { kind: 'single', block: { days: [4], start: 1320, end: 1440 } } });
    }
  });
});
