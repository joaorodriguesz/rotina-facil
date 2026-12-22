import { describe, expect, it } from 'vitest';
import {
  checkPairs,
  decodeActivity,
  decodeChecklistItem,
  decodeFixedItem,
  decodeMeta,
  decodeRoutineType,
  decodeTask,
  decodeWeek,
} from '../../src/persistence/decoders';
import { T0, aFixed, aTask, aType, aWeek, anActivity, anItem } from './data-fixtures';

function codes(result: { ok: boolean; error?: readonly { code: string; path: string }[] }): string[] {
  return result.ok ? [] : (result.error ?? []).map((i) => `${i.code}@${i.path}`);
}

describe('decodificadores: registros válidos (I-11, SEC-07)', () => {
  it('decodificam o exemplo de cada entidade e devolvem objeto novo (não o mesmo)', () => {
    const type = aType();
    const decoded = decodeRoutineType(type);
    expect(decoded.ok && decoded.value).toEqual(type);
    expect(decoded.ok && decoded.value === type).toBe(false);
    expect(decodeFixedItem(aFixed()).ok).toBe(true);
    expect(decodeFixedItem({ ...aFixed(), days: new Array(3) }).ok).toBe(false); // M2: array esparso
    expect(decodeWeek({ ...aWeek(), sessions: new Array(2) }).ok).toBe(false);
    expect(decodeActivity(anActivity()).ok).toBe(true);
    expect(decodeTask(aTask()).ok).toBe(true);
    expect(decodeChecklistItem(anItem()).ok).toBe(true);
    expect(decodeWeek(aWeek()).ok).toBe(true);
    expect(decodeMeta({ counters: { type: 0, fixed: 0, activity: 0, session: 0, task: 0, subroutineItem: 0 } }).ok).toBe(true);
  });

  it('I-05c: sessão sobre fixo (needsReadjust) NÃO é inconsistência', () => {
    const week = aWeek(); // a sessão 17:30-18:30 sobrepõe o fixo 09:00-18:00
    expect(decodeWeek(week).ok).toBe(true);
  });

  it('fixo noturno em par e tarefa com horário também decodificam', () => {
    expect(decodeTask(aTask({ start: 1380, minutes: 60, position: null })).ok).toBe(true);
    expect(decodeFixedItem(aFixed({ id: 2, pairId: 2, days: [0], start: 1380, end: 1440 })).ok).toBe(true);
  });
});

describe('decodificadores: forma e chaves (lista de permissão)', () => {
  it('rejeita chave desconhecida e chave faltante', () => {
    expect(codes(decodeRoutineType({ ...aType(), extra: 1 }))).toEqual(['UNKNOWN_KEY@extra']);
    const { name: _name, ...semNome } = aType();
    expect(codes(decodeRoutineType(semNome))).toEqual(['MISSING_KEY@name']);
  });

  it.each([null, undefined, 1, 'x', [], [aType()]])('rejeita valor que não é objeto: %j', (raw) => {
    expect(codes(decodeRoutineType(raw))).toEqual(['WRONG_TYPE@']);
  });

  it('rejeita protótipo trocado e não copia __proto__', () => {
    expect(decodeRoutineType(Object.create(aType())).ok).toBe(false);
    const hostile = JSON.parse('{"__proto__":{"x":1}}') as unknown;
    const result = decodeRoutineType(hostile);
    expect(result.ok).toBe(false);
    expect(({} as { x?: number }).x).toBeUndefined();
  });

  it('só devolve caminhos e códigos, nunca o valor lido', () => {
    const secret = 'SEGREDO-pessoal-não-pode-vazar';
    const result = decodeRoutineType(aType({ colorId: secret as never }));
    expect(JSON.stringify(result)).not.toContain(secret);
    expect(codes(result)).toEqual(['INVALID_ENUM@colorId']);
  });
});

describe('decodificadores: números, enumerações e texto', () => {
  it.each([
    ['id 0', { id: 0 }, 'OUT_OF_RANGE@id'],
    ['id acima do máximo', { id: 2147483648 }, 'OUT_OF_RANGE@id'],
    ['id fracionário', { id: 1.5 }, 'WRONG_TYPE@id'],
    ['id -0', { id: -0 }, 'WRONG_TYPE@id'],
    ['id texto', { id: '1' }, 'WRONG_TYPE@id'],
    ['id NaN', { id: NaN }, 'WRONG_TYPE@id'],
    ['id Infinity', { id: Infinity }, 'WRONG_TYPE@id'],
    ['carimbo antes de 2000', { createdAt: 946684799, updatedAt: 946684799 }, 'OUT_OF_RANGE@createdAt'],
    ['carimbo depois de 2100', { updatedAt: 4102444801 }, 'OUT_OF_RANGE@updatedAt'],
    ['createdAt maior que updatedAt', { createdAt: T0 + 1 }, 'INCONSISTENT_FIELDS@updatedAt'],
    ['nome vazio', { name: '' }, 'OUT_OF_RANGE@name'],
    ['nome com 31 pontos de código', { name: 'a'.repeat(31) }, 'OUT_OF_RANGE@name'],
    ['nome com espaço nas pontas', { name: ' Treino' }, 'TEXT_NOT_NORMALIZED@name'],
    ['nome fora de NFC', { name: 'Cafe\u0301' }, 'TEXT_NOT_NORMALIZED@name'],
    ['nome com quebra de linha', { name: 'a\nb' }, 'CONTROL_CHARS@name'],
    ['nome com marca de direção', { name: 'a\u202Eb' }, 'CONTROL_CHARS@name'],
    ['nome com BOM', { name: 'a\uFEFFb' }, 'CONTROL_CHARS@name'],
    ['cor fora do catálogo', { colorId: 'red;background:url(x)' }, 'INVALID_ENUM@colorId'],
    ['ícone fora do catálogo', { iconId: '<script>' }, 'INVALID_ENUM@iconId'],
    ['isDefault texto', { isDefault: 'true' }, 'WRONG_TYPE@isDefault'],
  ])('tipo: %s', (_name, over, expected) => {
    const base = aType();
    const result = decodeRoutineType({ ...base, ...over });
    expect(codes(result)).toContain(expected);
  });

  it('nome com 30 pontos de código e emoji (um ponto de código cada) é aceito', () => {
    expect(decodeRoutineType(aType({ name: '🏋'.repeat(30) })).ok).toBe(true);
    expect(decodeRoutineType(aType({ name: '🏋'.repeat(31) })).ok).toBe(false);
  });

  it('janelas: ordem, sobreposição, máximo de 4 e grade', () => {
    const w = (start: number, end: number) => ({ start, end });
    expect(decodeRoutineType(aType({ windows: [w(360, 540), w(1020, 1260)] })).ok).toBe(true);
    expect(codes(decodeRoutineType(aType({ windows: [w(540, 360)] })))).toEqual(['BAD_WINDOWS@windows[0]']);
    expect(codes(decodeRoutineType(aType({ windows: [w(360, 540), w(495, 600)] })))).toEqual(['BAD_WINDOWS@windows[1]']);
    expect(codes(decodeRoutineType(aType({ windows: [w(1020, 1260), w(360, 540)] })))).toEqual(['BAD_WINDOWS@windows[1]']);
    expect(codes(decodeRoutineType(aType({ windows: [w(0, 15), w(30, 45), w(60, 75), w(90, 105), w(120, 135)] })))).toEqual(['OUT_OF_RANGE@windows']);
    expect(codes(decodeRoutineType(aType({ windows: [w(367, 540)] })))).toEqual(['NOT_IN_GRID@windows[0].start']);
  });
});

describe('decodificadores: horários, dias e coerência de campos', () => {
  it.each([
    ['início fora da grade', { start: 541 }, 'NOT_IN_GRID@start'],
    ['início 1440', { start: 1440 }, 'OUT_OF_RANGE@start'],
    ['fim 1441', { end: 1441 }, 'OUT_OF_RANGE@end'],
    ['início depois do fim', { start: 1080, end: 540 }, 'OUT_OF_RANGE@end'],
    ['dias repetidos', { days: [1, 1] }, 'OUT_OF_RANGE@days[1]'],
    ['dias fora de ordem', { days: [2, 1] }, 'OUT_OF_RANGE@days[1]'],
    ['dia 7', { days: [7] }, 'OUT_OF_RANGE@days[0]'],
    ['sem dias', { days: [] }, 'OUT_OF_RANGE@days'],
    ['título vazio', { title: '' }, 'OUT_OF_RANGE@title'],
    ['título com 81', { title: 'a'.repeat(81) }, 'OUT_OF_RANGE@title'],
  ])('fixo: %s', (_name, over, expected) => {
    expect(codes(decodeFixedItem({ ...aFixed(), ...over }))).toContain(expected);
  });

  it('I-13: windowStrict exige window; sessões 1..7; duração múltipla de 15 em 15..480; prioridade fechada', () => {
    expect(codes(decodeActivity(anActivity({ window: null, windowStrict: true })))).toEqual(['INCONSISTENT_FIELDS@windowStrict']);
    expect(decodeActivity(anActivity({ window: null, windowStrict: false })).ok).toBe(true);
    expect(codes(decodeActivity(anActivity({ sessions: 8 })))).toEqual(['OUT_OF_RANGE@sessions']);
    expect(codes(decodeActivity(anActivity({ sessionMinutes: 20 })))).toEqual(['NOT_IN_GRID@sessionMinutes']);
    expect(codes(decodeActivity(anActivity({ sessionMinutes: 495 })))).toEqual(['OUT_OF_RANGE@sessionMinutes']);
    expect(codes(decodeActivity(anActivity({ priority: 'urgente' as never })))).toEqual(['INVALID_ENUM@priority']);
  });

  it('I-13 e I-08: tarefa (done/doneAt, horário e posição)', () => {
    expect(codes(decodeTask(aTask({ done: true, doneAt: null })))).toEqual(['INCONSISTENT_FIELDS@doneAt']);
    expect(codes(decodeTask(aTask({ done: false, doneAt: T0 })))).toEqual(['INCONSISTENT_FIELDS@doneAt']);
    expect(decodeTask(aTask({ done: true, doneAt: T0 })).ok).toBe(true);
    expect(codes(decodeTask(aTask({ start: 600, minutes: null, position: null })))).toContain('INCONSISTENT_FIELDS@minutes');
    expect(codes(decodeTask(aTask({ start: 1395, minutes: 60, position: null })))).toContain('OUT_OF_RANGE@minutes'); // passa de 24:00
    expect(codes(decodeTask(aTask({ start: null, minutes: null, position: null })))).toEqual(['BAD_POSITION@position']);
    expect(codes(decodeTask(aTask({ start: 600, minutes: 60, position: 1 })))).toEqual(['BAD_POSITION@position']);
    expect(codes(decodeTask(aTask({ position: 0 })))).toEqual(['OUT_OF_RANGE@position']);
  });

  it('item de checklist: posição 1..30 e texto até 80', () => {
    expect(codes(decodeChecklistItem(anItem({ position: 31 })))).toEqual(['OUT_OF_RANGE@position']);
    expect(codes(decodeChecklistItem(anItem({ position: 0 })))).toEqual(['OUT_OF_RANGE@position']);
    expect(codes(decodeChecklistItem(anItem({ text: 'a'.repeat(81) })))).toEqual(['OUT_OF_RANGE@text']);
  });

  it('I-13: pairId em exatamente dois registros, igual ao menor id', () => {
    const a = { id: 3, pairId: 3 };
    const b = { id: 5, pairId: 3 };
    expect(checkPairs([a, b, { id: 9, pairId: null }], 'pairId')).toEqual([]);
    expect(checkPairs([a], 'pairId')).toEqual([{ code: 'BAD_PAIR', path: 'pairId' }]);
    expect(checkPairs([{ id: 3, pairId: 5 }, { id: 4, pairId: 5 }], 'pairId')).toHaveLength(1);
    expect(checkPairs([a, b, { id: 7, pairId: 3 }], 'pairId')).toHaveLength(1);
  });
});

describe('decodificadores: datas gravadas 2000..2100 e semana', () => {
  it.each([
    ['1999-12-31', false],
    ['2000-01-01', true],
    ['2100-12-31', true],
    ['2101-01-01', false],
    ['1970-01-01', false],
    ['2026-02-30', false],
    ['2024-02-29', true],
    ['2026-2-3', false],
    ['2026-12-21T00:00', false],
  ])('data de tarefa %s é aceita = %s', (date, accepted) => {
    expect(decodeTask(aTask({ date })).ok).toBe(accepted);
  });

  it('data não texto é WRONG_TYPE; data inexistente é INVALID_DATE', () => {
    expect(codes(decodeTask(aTask({ date: 20261221 as never })))).toEqual(['WRONG_TYPE@date']);
    expect(codes(decodeTask(aTask({ date: '2026-02-30' })))).toEqual(['INVALID_DATE@date']);
  });

  it('semana: weekStart precisa ser o primeiro dia segundo o weekStartDay da própria semana', () => {
    expect(decodeWeek(aWeek({ weekStart: '2026-12-21', weekStartDay: 0 })).ok).toBe(true); // segunda
    expect(decodeWeek(aWeek({ weekStart: '2026-12-20', weekStartDay: 6 })).ok).toBe(true); // domingo
    expect(codes(decodeWeek(aWeek({ weekStart: '2026-12-20', weekStartDay: 0 })))).toEqual(['WEEK_START_MISMATCH@weekStart']);
    expect(codes(decodeWeek(aWeek({ weekStart: '2026-12-21', weekStartDay: 7 as never })))).toEqual(['OUT_OF_RANGE@weekStartDay']);
    expect(codes(decodeWeek(aWeek({ weekStart: '2101-01-04', weekStartDay: 0 })))).toEqual(['INVALID_DATE@weekStart']);
    expect(codes(decodeWeek(aWeek({ weekStart: '1999-12-27', weekStartDay: 0 })))).toEqual(['INVALID_DATE@weekStart']);
  });

  it('I-10: accepted e adjustmentsAtAcceptance nulos juntos, nos dois sentidos', () => {
    expect(decodeWeek(aWeek({ accepted: T0, adjustmentsAtAcceptance: 1 })).ok).toBe(true);
    expect(codes(decodeWeek(aWeek({ accepted: T0, adjustmentsAtAcceptance: null })))).toEqual(['INCONSISTENT_FIELDS@adjustmentsAtAcceptance']);
    expect(codes(decodeWeek(aWeek({ accepted: null, adjustmentsAtAcceptance: 2 })))).toEqual(['INCONSISTENT_FIELDS@adjustmentsAtAcceptance']);
  });

  it('I-04 e I-13 dentro da semana: supressão aponta para a cópia da semana; ids de cópia únicos; par completo', () => {
    expect(codes(decodeWeek(aWeek({ suppressed: [{ fixedId: 99, day: 1 }] })))).toEqual(['DANGLING_REF@suppressed[0].fixedId']);
    const copy = aWeek().fixedCopy[0]!;
    expect(codes(decodeWeek(aWeek({ fixedCopy: [copy, copy] })))).toContain('DUPLICATE_ID@fixedCopy[1].id');
    expect(codes(decodeWeek(aWeek({ fixedCopy: [{ ...copy, pairId: 1 }] })))).toContain('BAD_PAIR@fixedCopy');
  });

  it('I-05: sessão que passa de 24:00, fora da grade ou com motivo livre é rejeitada; ids de sessão únicos na semana', () => {
    const s = aWeek().sessions[0]!;
    expect(codes(decodeWeek(aWeek({ sessions: [{ ...s, start: 1410, minutes: 60 }] })))).toEqual(['OUT_OF_RANGE@sessions[0].minutes']);
    expect(codes(decodeWeek(aWeek({ sessions: [{ ...s, start: 1051 }] })))).toEqual(['NOT_IN_GRID@sessions[0].start']);
    expect(codes(decodeWeek(aWeek({ sessions: [{ ...s, reason: 'texto livre' as never }] })))).toEqual(['INVALID_ENUM@sessions[0].reason']);
    expect(codes(decodeWeek(aWeek({ sessions: [s, s] })))).toContain('DUPLICATE_ID@sessions[1].id');
  });

  it('limites embutidos: 101 sessões é rejeitado', () => {
    const s = aWeek().sessions[0]!;
    const sessions = Array.from({ length: 101 }, (_, i) => ({ ...s, id: i + 1 }));
    expect(codes(decodeWeek(aWeek({ sessions })))).toEqual(['OUT_OF_RANGE@sessions']);
  });
});

describe('decodificadores: contadores (kv/meta)', () => {
  const counters = { type: 1, fixed: 2, activity: 3, session: 4, task: 5, subroutineItem: 6 };

  it('exige todas as chaves; dicionário vazio não vale', () => {
    expect(decodeMeta({ counters }).ok).toBe(true);
    expect(codes(decodeMeta({ counters: {} }))).toContain('MISSING_KEY@counters.type');
    expect(codes(decodeMeta({}))).toEqual(['MISSING_KEY@counters']);
  });

  it('recusa chave extra, contador negativo e acima do máximo', () => {
    expect(codes(decodeMeta({ counters: { ...counters, extra: 1 } }))).toEqual(['UNKNOWN_KEY@counters.extra']);
    expect(codes(decodeMeta({ counters: { ...counters, task: -1 } }))).toEqual(['OUT_OF_RANGE@counters.task']);
    expect(codes(decodeMeta({ counters: { ...counters, task: 2147483648 } }))).toEqual(['OUT_OF_RANGE@counters.task']);
  });
});
