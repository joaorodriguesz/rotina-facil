import { describe, expect, it } from 'vitest';
import {
  blockedMinutes,
  checkSessionPlacement,
  freeGaps,
  intervalsOverlap,
  unionIntervals,
  type Interval,
} from '../../src/domain';

const h = (hh: number, mm = 0): number => hh * 60 + mm;
const iv = (s: number, e: number): Interval => ({ start: s, end: e });

describe('RN-09: união dos fixos', () => {
  const CASES: ReadonlyArray<readonly [string, Interval[], Interval[]]> = [
    ['dia vazio', [], []],
    ['um só', [iv(h(9), h(18))], [iv(h(9), h(18))]],
    ['separados, fora de ordem', [iv(h(14), h(15)), iv(h(9), h(10))], [iv(h(9), h(10)), iv(h(14), h(15))]],
    ['encostando funde', [iv(h(9), h(10)), iv(h(10), h(11))], [iv(h(9), h(11))]],
    ['sobrepostos (19-21 e 20-22)', [iv(h(19), h(21)), iv(h(20), h(22))], [iv(h(19), h(22))]],
    ['contido', [iv(h(9), h(18)), iv(h(12), h(13))], [iv(h(9), h(18))]],
    ['idêntico', [iv(h(9), h(10)), iv(h(9), h(10))], [iv(h(9), h(10))]],
    ['três encadeados', [iv(h(9), h(10)), iv(h(9, 45), h(11)), iv(h(10, 30), h(12))], [iv(h(9), h(12))]],
    ['dia cheio', [iv(0, 1440)], [iv(0, 1440)]],
  ];
  it.each(CASES)('RN-09: união — %s', (_n, input, expected) => {
    expect(unionIntervals(input)).toEqual({ ok: true, value: expected });
  });

  it('RN-09: intervalo inválido recusa a lista inteira, sem lançar e sem descartar', () => {
    for (const bad of [iv(600, 600), iv(660, 600), iv(607, 660), iv(-15, 60), iv(0, 1455), iv(1440, 1455)]) {
      expect(unionIntervals([iv(540, 600), bad])).toEqual({ ok: false, error: 'INVALID_INTERVAL' });
    }
  });

  it('RN-09: não altera a entrada e é determinística', () => {
    const input = [iv(h(14), h(15)), iv(h(9), h(10))];
    const copy = JSON.parse(JSON.stringify(input)) as Interval[];
    expect(unionIntervals(input)).toEqual(unionIntervals(input));
    expect(input).toEqual(copy);
  });

  it('RN-09: minutos bloqueados contam a união uma vez só', () => {
    expect(blockedMinutes([iv(h(19), h(21)), iv(h(20), h(22))])).toEqual({ ok: true, value: 180 });
    expect(blockedMinutes([])).toEqual({ ok: true, value: 0 });
    expect(blockedMinutes([iv(5, 5)])).toEqual({ ok: false, error: 'INVALID_INTERVAL' });
  });
});

describe('RN-09: lacunas livres sobre a união dos fixos, em 24 h', () => {
  const CASES: ReadonlyArray<readonly [string, Interval[], Interval[]]> = [
    ['dia vazio: 24 h livres', [], [iv(0, 1440)]],
    ['dia cheio: nenhuma lacuna', [iv(0, 1440)], []],
    ['trabalho 09-18', [iv(h(9), h(18))], [iv(0, h(9)), iv(h(18), 1440)]],
    ['fixo no começo do dia', [iv(0, h(6))], [iv(h(6), 1440)]],
    ['fixo até 24:00', [iv(h(22), 1440)], [iv(0, h(22))]],
    ['encostando não deixa lacuna', [iv(h(9), h(10)), iv(h(10), h(11))], [iv(0, h(9)), iv(h(11), 1440)]],
    ['sobrepostos 19-21 e 20-22 bloqueiam 19-22', [iv(h(19), h(21)), iv(h(20), h(22))], [iv(0, h(19)), iv(h(22), 1440)]],
    ['contido não cria lacuna', [iv(h(9), h(18)), iv(h(12), h(13))], [iv(0, h(9)), iv(h(18), 1440)]],
    ['idêntico', [iv(h(9), h(10)), iv(h(9), h(10))], [iv(0, h(9)), iv(h(10), 1440)]],
    [
      'três encadeados com lacuna de 15 min',
      [iv(h(9), h(10)), iv(h(10, 15), h(11)), iv(h(10, 30), h(12))],
      [iv(0, h(9)), iv(h(10), h(10, 15)), iv(h(12), 1440)],
    ],
    ['grade de 15: lacuna mínima', [iv(0, h(9)), iv(h(9, 15), 1440)], [iv(h(9), h(9, 15))]],
  ];
  it.each(CASES)('RN-09: %s', (_n, blocked, expected) => {
    expect(freeGaps(blocked)).toEqual({ ok: true, value: expected });
  });

  it('RN-09: dentro de um dia mais curto, bloqueios de fora são recortados', () => {
    const bounds = iv(h(6), h(22));
    expect(freeGaps([iv(0, h(7)), iv(h(21), 1440)], bounds)).toEqual({ ok: true, value: [iv(h(7), h(21))] });
    expect(freeGaps([iv(0, h(5))], bounds)).toEqual({ ok: true, value: [bounds] });
    expect(freeGaps([iv(h(23), 1440)], bounds)).toEqual({ ok: true, value: [bounds] });
    expect(freeGaps([iv(0, 1440)], bounds)).toEqual({ ok: true, value: [] });
  });

  it('RN-09: bloqueio ou limites inválidos voltam como erro', () => {
    expect(freeGaps([iv(10, 20)])).toEqual({ ok: false, error: 'INVALID_INTERVAL' });
    expect(freeGaps([], iv(600, 600))).toEqual({ ok: false, error: 'INVALID_INTERVAL' });
  });
});

describe('RN-05a: sessão sobre fixo é proibida (RN-03, RN-04)', () => {
  const fixed = [iv(h(9), h(18))];
  const CASES: ReadonlyArray<readonly [string, Interval, boolean]> = [
    ['dentro do fixo', iv(h(10), h(11)), false],
    ['mesmo horário (idêntico)', iv(h(9), h(18)), false],
    ['cobre o fixo inteiro', iv(h(8), h(19)), false],
    ['entra pelo começo', iv(h(8), h(9, 15)), false],
    ['sai pelo fim', iv(h(17, 45), h(19)), false],
    ['encosta antes (termina às 09:00)', iv(h(8), h(9)), true],
    ['encosta depois (começa às 18:00)', iv(h(18), h(19)), true],
    ['longe do fixo', iv(h(20), h(21)), true],
  ];
  it.each(CASES)('RN-05a: %s', (_n, session, allowed) => {
    const r = checkSessionPlacement(session, fixed);
    expect(r.ok).toBe(allowed);
    if (!r.ok) expect(r.error).toBe('SESSION_OVER_FIXED');
  });

  it('RN-05a: sem fixos qualquer sessão válida cabe; inválida volta INVALID_INTERVAL', () => {
    expect(checkSessionPlacement(iv(0, 1440), [])).toEqual({ ok: true, value: iv(0, 1440) });
    expect(checkSessionPlacement(iv(10, 20), [])).toEqual({ ok: false, error: 'INVALID_INTERVAL' });
    expect(checkSessionPlacement(iv(h(9), h(10)), [iv(5, 5)])).toEqual({ ok: false, error: 'INVALID_INTERVAL' });
  });

  it('RN-04: bate em qualquer um de vários fixos, inclusive o do meio de uma cadeia', () => {
    const chain = [iv(h(9), h(10)), iv(h(10), h(11)), iv(h(11), h(12))];
    expect(checkSessionPlacement(iv(h(10, 30), h(11)), chain)).toEqual({ ok: false, error: 'SESSION_OVER_FIXED' });
    expect(checkSessionPlacement(iv(h(12), h(13)), chain).ok).toBe(true);
  });

  it('RN-03: sobreposição é simétrica e encostar não sobrepõe', () => {
    expect(intervalsOverlap(iv(0, 60), iv(30, 90))).toBe(true);
    expect(intervalsOverlap(iv(30, 90), iv(0, 60))).toBe(true);
    expect(intervalsOverlap(iv(0, 60), iv(60, 120))).toBe(false);
  });
});
