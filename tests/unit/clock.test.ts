import { describe, expect, it } from 'vitest';
import { createFakeClock, systemClock } from '../../src/platform/clock';

describe('relógio injetável (T-017; NFR-15)', () => {
  it('o relógio falso só anda quando pedido e devolve segundos inteiros', () => {
    const clock = createFakeClock(1766200000);
    expect(clock.nowSeconds()).toBe(1766200000);
    expect(clock.nowSeconds()).toBe(1766200000);
    clock.advance(60);
    expect(clock.nowSeconds()).toBe(1766200060);
    clock.set(1800000000);
    expect(clock.nowSeconds()).toBe(1800000000);
  });

  it('recusa valor não inteiro', () => {
    expect(() => createFakeClock(1.5)).toThrow(RangeError);
    expect(() => createFakeClock(1).advance(0.5)).toThrow(RangeError);
  });

  it('o relógio do sistema devolve segundos inteiros na faixa gravável (2000..2100)', () => {
    const now = systemClock.nowSeconds();
    expect(Number.isInteger(now)).toBe(true);
    expect(now).toBeGreaterThan(946684800);
    expect(now).toBeLessThan(4102444800);
  });
});
