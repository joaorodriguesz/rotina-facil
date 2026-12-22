// T-032: entrada por texto na camada app (RF-01, RN-73). Frases fictícias.
import { describe, expect, it } from 'vitest';
import { checkInputText, countCharacters, excerptAt, interpretEntry, INPUT_TEXT_MAX, ITEMS_MAX } from '../../src/app/entry';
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

  it('trecho de origem: só a linha do item, truncado', () => {
    const text = 'um; academia às 6\noutro';
    expect(excerptAt(text, [text.indexOf('6'), text.indexOf('6') + 1])).toBe('academia às 6');
    expect(excerptAt('a'.repeat(200), [0, 200])).toBe(`${'a'.repeat(80)}…`);
  });
});
