import { describe, expect, it } from 'vitest';
import { readTime, readTimeRange } from '../../src/interpreter';
import type { TimeReading } from '../../src/interpreter';

const h = (hh: number, mm = 0): number => hh * 60 + mm;

type Expect =
  | { time: number; origin?: 'explicit' | 'deduced' }
  | { ask: readonly number[]; reason: 'no-marker' | 'marker-out-of-range' }
  | { unparsed: string };

function check(r: TimeReading, e: Expect): void {
  if ('time' in e) {
    expect(r).toMatchObject({ kind: 'time', minutes: e.time, origin: e.origin ?? 'explicit' });
  } else if ('ask' in e) {
    expect(r).toMatchObject({ kind: 'ask', reason: e.reason, candidates: e.ask });
  } else {
    expect(r).toMatchObject({ kind: 'unparsed', reason: e.unparsed });
  }
}

describe('RN-34a: leitura de uma hora (tabela de RN-34; D-22, D-26)', () => {
  const CASES: ReadonlyArray<readonly [string, Expect]> = [
    // 13 a 23 e 0: 24 h, inequívoco
    ['18h', { time: h(18) }],
    ['18:30', { time: h(18, 30) }],
    ['18h30', { time: h(18, 30) }],
    ['às 18h', { time: h(18) }],
    ['0h30', { time: 30 }],
    ['00:00', { time: 0 }],
    ['13h', { time: h(13) }],
    ['23:45', { time: h(23, 45) }],
    ['as 22h', { time: h(22) }],
    ['18 h', { time: h(18) }],
    ['dezoito', { time: h(18) }],
    ['às vinte e duas', { time: h(22) }],
    // meio-dia e meia-noite
    ['meio-dia', { time: h(12) }],
    ['ao meio-dia', { time: h(12) }],
    ['Meio Dia', { time: h(12) }],
    ['meia-noite', { time: 0 }],
    ['à meia-noite', { time: 0 }],
    ['meio-dia e meia', { time: h(12, 30) }],
    ['meia noite e quinze', { time: 15 }],
    // número 1..12 com marcador
    ['10 da noite', { time: h(22) }],
    ['às 10 da noite', { time: h(22) }],
    ['6 da tarde', { time: h(18) }],
    ['3 da madrugada', { time: h(3) }],
    ['9 da manhã', { time: h(9) }],
    ['9h da manhã', { time: h(9) }],
    ['seis da tarde', { time: h(18) }],
    ['6 e meia da tarde', { time: h(18, 30) }],
    ['10:30 da noite', { time: h(22, 30) }],
    ['11 da manhã', { time: h(11) }],
    ['6 da noite', { time: h(18) }],
    ['1 da madrugada', { time: h(1) }],
    // 1..12 sem marcador: PERGUNTA, nunca chuta
    ['às 6', { ask: [h(6), h(18)], reason: 'no-marker' }],
    ['6h', { ask: [h(6), h(18)], reason: 'no-marker' }],
    ['10h', { ask: [h(10), h(22)], reason: 'no-marker' }],
    ['6:30', { ask: [h(6, 30), h(18, 30)], reason: 'no-marker' }],
    ['06:00', { ask: [h(6), h(18)], reason: 'no-marker' }],
    ['12h', { ask: [0, h(12)], reason: 'no-marker' }],
    ['às nove e meia', { ask: [h(9, 30), h(21, 30)], reason: 'no-marker' }],
    ['9 e quinze', { ask: [h(9, 15), h(21, 15)], reason: 'no-marker' }],
    ['nove e quarenta e cinco', { ask: [h(9, 45), h(21, 45)], reason: 'no-marker' }],
    ['seis', { ask: [h(6), h(18)], reason: 'no-marker' }],
    ['1', { ask: [h(1), h(13)], reason: 'no-marker' }],
    // marcador fora das faixas: pergunta
    ['12 da manhã', { ask: [0, h(12)], reason: 'marker-out-of-range' }],
    ['1 da noite', { ask: [h(1), h(13)], reason: 'marker-out-of-range' }],
    ['11 da tarde', { ask: [h(11), h(23)], reason: 'marker-out-of-range' }],
    ['7 da tarde', { ask: [h(7), h(19)], reason: 'marker-out-of-range' }],
    ['5 da noite', { ask: [h(5), h(17)], reason: 'marker-out-of-range' }],
    ['6 da madrugada', { ask: [h(6), h(18)], reason: 'marker-out-of-range' }],
    ['12 da noite', { ask: [0, h(12)], reason: 'marker-out-of-range' }],
    // qualquer outro: Não entendi
    ['depois do almoço', { unparsed: 'not-a-time' }],
    ['de manhã', { unparsed: 'not-a-time' }],
    ['cedo', { unparsed: 'not-a-time' }],
    ['', { unparsed: 'empty' }],
    ['   ', { unparsed: 'empty' }],
    ['25h', { unparsed: 'hour-out-of-range' }],
    ['99', { unparsed: 'hour-out-of-range' }],
    ['18h75', { unparsed: 'minutes-out-of-range' }],
    ['18:', { unparsed: 'incomplete-clock' }],
    ['18:5', { unparsed: 'not-a-time' }],
    ['1830', { unparsed: 'not-a-time' }],
    ['18 da noite', { unparsed: 'marker-conflict' }],
    ['meio-dia da tarde', { unparsed: 'marker-conflict' }],
    ['seis h', { unparsed: 'clock-form-not-allowed' }],
    ['9h e meia', { unparsed: 'clock-form-not-allowed' }],
    ['9 e vinte', { unparsed: 'not-a-time' }],
    ['9s', { unparsed: 'not-a-time' }],
    ['6 horas', { unparsed: 'not-a-time' }],
    ['onze e trinta e um', { unparsed: 'not-a-time' }],
    ['24h', { unparsed: 'hour-out-of-range' }],
    ['um monte de coisa', { unparsed: 'not-a-time' }],
    ['9h07', { ask: [h(9, 7), h(21, 7)], reason: 'no-marker' }],
  ];
  it.each(CASES)('RN-34a: "%s"', (text, expected) => {
    check(readTime(text), expected);
  });

  it('RN-34a: normaliza acentos, caixa e espaços (RN-30a)', () => {
    expect(readTime('  ÀS   10   DA   NOITE ')).toMatchObject({ kind: 'time', minutes: h(22) });
    expect(readTime('MEIO-DIA')).toMatchObject({ kind: 'time', minutes: h(12) });
  });

  it('RN-34a: 24:00 só como fim e meia-noite como fim vira 24:00 (RN-01)', () => {
    expect(readTime('24:00', 'end')).toMatchObject({ kind: 'time', minutes: 1440 });
    expect(readTime('24:00', 'start')).toMatchObject({ kind: 'unparsed' });
    expect(readTime('meia-noite', 'end')).toMatchObject({ kind: 'time', minutes: 1440 });
    expect(readTime('meia-noite', 'start')).toMatchObject({ kind: 'time', minutes: 0 });
    expect(readTime('24h30', 'end')).toMatchObject({ kind: 'unparsed' });
    expect(readTime('12h', 'end')).toMatchObject({ kind: 'ask', candidates: [h(12), 1440] });
  });

  it('RN-34a: o trecho de origem aponta para o texto original, com acento e espaços', () => {
    const text = '  às  10 da noite ';
    const r = readTime(text);
    expect(r.kind).toBe('time');
    expect(text.slice(r.span[0], r.span[1])).toBe('10 da noite');
  });

  it('RN-34a: não devolve valor fora da grade como se fosse certo e não arredonda (RN-02 é de T-021)', () => {
    expect(readTime('18h07')).toMatchObject({ kind: 'time', minutes: h(18, 7) });
  });
});

describe('RN-34a: leitura de intervalo de horas (marcador final e dedução única)', () => {
  const t = (minutes: number, origin: 'explicit' | 'deduced' = 'explicit') => expect.objectContaining({ kind: 'time', minutes, origin });
  const RANGES: ReadonlyArray<readonly [string, number, number, 'explicit' | 'deduced', 'explicit' | 'deduced']> = [
    ['das 19h às 22h30', h(19), h(22, 30), 'explicit', 'explicit'],
    ['18h-20h', h(18), h(20), 'explicit', 'explicit'],
    ['de 18:00 a 20:00', h(18), h(20), 'explicit', 'explicit'],
    ['das 22h à meia-noite', h(22), 1440, 'explicit', 'explicit'],
    ['das 7 às 9 da noite', h(19), h(21), 'deduced', 'explicit'],
    ['das 7 às 9 da manhã', h(7), h(9), 'deduced', 'explicit'],
    ['das 2 às 4 da tarde', h(14), h(16), 'deduced', 'explicit'],
    ['9h às 18h', h(9), h(18), 'deduced', 'explicit'],
    ['18h às 9h', h(18), h(21), 'explicit', 'deduced'],
    ['6h às 18h', h(6), h(18), 'deduced', 'explicit'],
    ['meio-dia às 6 da tarde', h(12), h(18), 'explicit', 'explicit'],
    ['9h às 18h30', h(9), h(18, 30), 'deduced', 'explicit'],
    ['9 as 18', h(9), h(18), 'deduced', 'explicit'],
    ['9 ate 18', h(9), h(18), 'deduced', 'explicit'],
  ];
  it.each(RANGES)('RN-34a: "%s"', (text, start, end, so, eo) => {
    const r = readTimeRange(text);
    expect(r).toMatchObject({ kind: 'range', start: t(start, so), end: t(end, eo) });
  });

  it('RN-34a: dedução marca o aviso no campo', () => {
    const r = readTimeRange('9h às 18h');
    expect(r).toMatchObject({ kind: 'range', start: { note: 'range-deduced' } });
    const m = readTimeRange('das 7 às 9 da noite');
    expect(m).toMatchObject({ kind: 'range', start: { note: 'marker-shared-by-range' } });
  });

  it('RN-34a: duas pontas ambíguas continuam perguntando, por campo (nunca chuta)', () => {
    const r = readTimeRange('das 7 às 9');
    expect(r).toMatchObject({ kind: 'range', start: { kind: 'ask', candidates: [h(7), h(19)] }, end: { kind: 'ask', candidates: [h(9), h(21)] } });
  });

  it('RN-34a: mais de uma leitura possível pergunta só o campo ambíguo', () => {
    // 5h às 18h: 05:00 e 17:00 ficam antes das 18:00
    const r = readTimeRange('5h às 18h');
    expect(r).toMatchObject({ kind: 'range', start: { kind: 'ask', candidates: [h(5), h(17)] }, end: { kind: 'time', minutes: h(18) } });
  });

  it('RN-34a: sem leitura de início < fim no mesmo dia: Não entendi (travessia da meia-noite é de T-021)', () => {
    expect(readTimeRange('22h às 6h')).toMatchObject({ kind: 'unparsed', reason: 'end-not-after-start' });
    expect(readTimeRange('20h às 18h')).toMatchObject({ kind: 'unparsed', reason: 'end-not-after-start' });
    expect(readTimeRange('18h às 18h')).toMatchObject({ kind: 'unparsed', reason: 'end-not-after-start' });
  });

  it('RN-34a: marcador que não gera início < fim não é aplicado às duas pontas', () => {
    // 10 da tarde seria 22h > 4 da tarde: o início segue perguntando
    const r = readTimeRange('das 10 às 4 da tarde');
    expect(r).toMatchObject({ kind: 'range', start: { kind: 'time', minutes: h(10), origin: 'deduced' }, end: { kind: 'time', minutes: h(16) } });
  });

  it.each(['trabalho', 'segunda a sexta', '9h', 'depois do almoço', '', 'das às', 'a - b'])('RN-34a: "%s" não é intervalo', (text) => {
    expect(readTimeRange(text).kind).toBe('unparsed');
  });
});
