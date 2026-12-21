import { describe, expect, it } from 'vitest';
import { overnightSecondDate, pairIdOf, splitOvernight } from '../../src/domain';

const h = (hh: number, mm = 0): number => hh * 60 + mm;

describe('RN-66a: fixo que cruza a meia-noite vira par de dois blocos', () => {
  it('RN-66a: plantão 22h-06h no domingo vira domingo 22:00-24:00 + segunda 00:00-06:00', () => {
    expect(splitOvernight([6], h(22), h(6))).toEqual({
      ok: true,
      value: {
        kind: 'pair',
        first: { days: [6], start: h(22), end: 1440 },
        second: { days: [0], start: 0, end: h(6) },
      },
    });
  });

  it('RN-66a: vários dias deslocam cada um para o dia seguinte (sex a dom -> sáb, dom, seg)', () => {
    const r = splitOvernight([6, 4, 5, 4], h(22), h(6));
    expect(r.ok && r.value.kind === 'pair' && r.value.first.days).toEqual([4, 5, 6]);
    expect(r.ok && r.value.kind === 'pair' && r.value.second.days).toEqual([5, 6, 0]);
  });

  it('RN-66a: o vínculo dos dias é (d+1)%7 por posição: domingo -> segunda e dias não consecutivos', () => {
    const r = splitOvernight([4, 6], h(22), h(6));
    expect(r.ok && r.value.kind === 'pair' && r.value.first.days).toEqual([4, 6]);
    expect(r.ok && r.value.kind === 'pair' && r.value.second.days).toEqual([5, 0]);
    const d = splitOvernight([6], h(22), h(6));
    expect(d.ok && d.value.kind === 'pair' && d.value.second.days).toEqual([0]);
  });

  it('RN-66a: terminando exatamente 00:00 (22h à meia-noite) é bloco único 22:00-24:00, sem par (RN-01)', () => {
    expect(splitOvernight([2], h(22), 0)).toEqual({ ok: true, value: { kind: 'single', block: { days: [2], start: h(22), end: 1440 } } });
    expect(splitOvernight([2], h(22), 1440)).toEqual({ ok: true, value: { kind: 'single', block: { days: [2], start: h(22), end: 1440 } } });
  });

  it('RN-66a: dentro do mesmo dia continua bloco único', () => {
    expect(splitOvernight([0, 1], h(9), h(18))).toEqual({ ok: true, value: { kind: 'single', block: { days: [0, 1], start: h(9), end: h(18) } } });
  });

  it('RN-66a: um minuto de grade além da meia-noite já é par (23:45 às 00:15)', () => {
    const r = splitOvernight([0], h(23, 45), 15);
    expect(r).toEqual({
      ok: true,
      value: { kind: 'pair', first: { days: [0], start: h(23, 45), end: 1440 }, second: { days: [1], start: 0, end: 15 } },
    });
  });

  it('RN-66a: 00:00 às 00:00, início = fim e horários fora da grade são recusados sem lançar', () => {
    expect(splitOvernight([0], 0, 0)).toEqual({ ok: false, error: 'ZERO_LENGTH' });
    expect(splitOvernight([0], h(9), h(9))).toEqual({ ok: false, error: 'ZERO_LENGTH' });
    expect(splitOvernight([0], 1440, h(6))).toEqual({ ok: false, error: 'INVALID_TIME' });
    expect(splitOvernight([0], h(22), h(6, 7))).toEqual({ ok: false, error: 'INVALID_TIME' });
    expect(splitOvernight([0], h(22), 1455)).toEqual({ ok: false, error: 'INVALID_TIME' });
  });

  it('RN-66a: dias vazios ou inválidos são recusados', () => {
    expect(splitOvernight([], h(22), h(6))).toEqual({ ok: false, error: 'NO_DAYS' });
    expect(splitOvernight([7], h(22), h(6))).toEqual({ ok: false, error: 'INVALID_DAY' });
    expect(splitOvernight([-1], h(22), h(6))).toEqual({ ok: false, error: 'INVALID_DAY' });
  });

  it('RN-66a: o identificador do par é o menor id das duas metades', () => {
    expect(pairIdOf(7, 3)).toBe(3);
    expect(pairIdOf(3, 7)).toBe(3);
  });

  it.each([
    ['dentro da semana', '2026-12-16', '2026-12-17'],
    ['domingo para a segunda da semana seguinte', '2026-12-20', '2026-12-21'],
    ['virada de ano', '2026-12-31', '2027-01-01'],
    ['fim de fevereiro bissexto', '2028-02-28', '2028-02-29'],
    ['fim de fevereiro comum', '2027-02-28', '2027-03-01'],
  ])('RN-66a: a segunda metade cai no dia seguinte — %s', (_n, from, to) => {
    expect(overnightSecondDate(from)).toBe(to);
  });

  it('RN-66a: limite do calendário e data inválida dão null', () => {
    expect(overnightSecondDate('2100-12-31')).toBeNull();
    expect(overnightSecondDate('2026-02-30')).toBeNull();
  });
});
