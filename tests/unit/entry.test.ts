// T-032: entrada por texto na camada app (RF-01, RN-73). Frases fictícias.
import { describe, expect, it } from 'vitest';
import {
  checkInputText, countCharacters, EMPTY_ENTRY, excerptAt, getEntry, interpretEntry, INPUT_TEXT_MAX, ITEMS_MAX, saveEntry, setEntry,
  subscribeEntry,
} from '../../src/app/entry';
import { segmentsOf } from '../../src/interpreter';
import { createFakeClock } from '../../src/platform/clock';

const clock = createFakeClock(1_800_000_000);
const lines = (n: number) => Array.from({ length: n }, () => 'seg 9 às 18 aula').join('\n');

describe('entrada por texto', () => {
  it('RN-73a: aceita de 1 a 2000 caracteres, em pontos de código', async () => {
    expect([checkInputText(''), checkInputText(' \n '), checkInputText('a')]).toEqual(['empty', 'empty', null]);
    expect(checkInputText('a'.repeat(INPUT_TEXT_MAX))).toBeNull();
    expect(checkInputText('a'.repeat(INPUT_TEXT_MAX + 1))).toBe('too-long');
    expect(countCharacters('\u{1F600}'.repeat(INPUT_TEXT_MAX))).toBe(INPUT_TEXT_MAX);
    expect(checkInputText('\u{1F600}'.repeat(INPUT_TEXT_MAX))).toBeNull();
    expect(await interpretEntry('a'.repeat(INPUT_TEXT_MAX + 1), clock)).toEqual({ ok: false, problem: 'too-long' });
  });

  it('RN-73a: até 50 itens; com 51 nada segue', async () => {
    const fifty = await interpretEntry(lines(ITEMS_MAX), clock);
    expect(fifty.ok && fifty.result.items.length).toBe(ITEMS_MAX);
    expect(await interpretEntry(lines(ITEMS_MAX + 1), clock)).toEqual({ ok: false, problem: 'too-many-items' });
  });

  it('RN-73a: trecho que não é item não conta nos 50', async () => {
    const out = await interpretEntry(`${lines(ITEMS_MAX)}\nobrigado`, clock);
    expect(out.ok && [out.result.items.length, out.result.unparsed.map((u) => u.text)]).toEqual([ITEMS_MAX, ['obrigado']]);
    const over = await interpretEntry(`${lines(ITEMS_MAX)}\nobrigado\nseg 9 às 18 aula`, clock);
    expect(over).toEqual({ ok: false, problem: 'too-many-items' });
  });

  it('separa por ponto final, mas não em número, abreviação, inicial ou numeração de lista', () => {
    const parts = (text: string) => segmentsOf(text).map(([a, b]) => text.slice(a, b).trim()).filter(Boolean);
    expect(parts('Trabalho 9h às 18h. Academia 1h.')).toEqual(['Trabalho 9h às 18h', 'Academia 1h']);
    expect(parts('aula 9 h. inglês 10h...\ncorrida.')).toEqual(['aula 9 h', 'inglês 10h', 'corrida']);
    for (const text of ['inglês 6.30', 'aula sáb. e dom. cedo', 'reunião ter.', '30 min. por dia', 'dr. Silva', '1. academia', 'às 6 p.m. hoje']) {
      expect(parts(text), text).toEqual([text]);
    }
  });

  it('complemento depois do ponto se junta ao item anterior; trecho com nome, ";" e nova linha separam', () => {
    const parts = (text: string) => segmentsOf(text).map(([a, b]) => text.slice(a, b).trim()).filter(Boolean);
    for (const text of [
      'academia 3x por semana. de manhã',
      'academia 3x por semana. só à noite',
      'academia 3x por semana. se der',
      'reunião seg às 10 da noite. por 1 hora',
      'trabalho 9h às 18h. de segunda a sexta',
      'faculdade terça e quinta. das 19h às 22h',
      'corrida. toda terça-feira. ao meio-dia. por meia hora. importante',
      'Profª. Ana seg 14h',
      'Drº. Silva seg 14h',
      'Prof°. Silva seg 14h',
    ]) {
      expect(parts(text), text).toEqual([text]);
    }
    expect(parts('aula às 9h. de manhã. inglês 10h')).toEqual(['aula às 9h. de manhã', 'inglês 10h']);
    expect(parts('academia 3x.\nde manhã')).toEqual(['academia 3x', 'de manhã']);
    expect(parts('academia 3x; de manhã')).toEqual(['academia 3x', 'de manhã']);
  });

  it('a frase do mockup 03 dá 2 itens', async () => {
    const out = await interpretEntry('Trabalho de segunda a sexta, 9h às 18h. Academia 1h, 3 vezes por semana, à noite.', clock);
    expect(out.ok && out.result.items.map((i) => i.fields.title?.value)).toEqual(['Trabalho', 'Academia']);
  });

  it('trecho de origem: só a linha do item, truncado', () => {
    const text = 'um; academia às 6\noutro';
    expect(excerptAt(text, [text.indexOf('6'), text.indexOf('6') + 1])).toBe('academia às 6');
    expect(excerptAt('aula seg. 9h. academia às 6.', [14, 22])).toBe('academia às 6');
    expect(excerptAt('a'.repeat(200), [0, 200])).toBe(`${'a'.repeat(80)}…`);
  });
});

describe('gravação fora da tela', () => {
  it('uma por vez: confirmar de novo durante uma lenta não grava outra; o resultado fica no estado', async () => {
    setEntry({ ...EMPTY_ENTRY, step: 'review' });
    let finish!: () => void;
    let calls = 0;
    const slow = () => {
      calls += 1;
      return new Promise<{ ok: true; value: number }>((resolve) => (finish = () => resolve({ ok: true, value: 1 })));
    };
    const first = saveEntry(slow);
    const seen: boolean[] = [];
    const unsubscribe = subscribeEntry((next) => seen.push(next.saving)); // a tela remontada
    expect(getEntry().saving).toBe(true);
    await saveEntry(slow);
    expect(calls).toBe(1);
    finish();
    await first;
    unsubscribe();
    expect(seen).toEqual([false]);
    expect(getEntry()).toMatchObject({ step: 'saved', savedCount: 1, saving: false, review: null });
  });

  it('falha fica no estado e libera nova tentativa', async () => {
    setEntry({ ...EMPTY_ENTRY, step: 'review' });
    await saveEntry(() => Promise.reject(new Error('x')));
    expect(getEntry()).toMatchObject({ step: 'review', saving: false, saveFailure: { code: 'UNEXPECTED' } });
  });
});
