import { describe, expect, it } from 'vitest';
import { resolveWeek } from '../../src/domain/time/week';

describe('RN-08 e RF-21: a semana gravada guarda o weekStart com que nasceu', () => {
  it('RN-08: sem semana gravada e sem configuração, a semana começa na segunda', () => {
    expect(resolveWeek('2026-12-23')).toEqual({ weekStart: '2026-12-21', weekStartDay: 0 });
  });

  it('RF-21: semana ainda não gravada usa o início configurado (domingo)', () => {
    expect(resolveWeek('2026-12-23', 6)).toEqual({ weekStart: '2026-12-20', weekStartDay: 6 });
  });

  it('RF-21: semana já gravada mantém o início dela, mesmo que a configuração mude', () => {
    const saved = { weekStart: '2026-12-21', weekStartDay: 0 as const };
    expect(resolveWeek('2026-12-23', 6, saved)).toEqual(saved);
  });

  it('RN-08: primeiro dia fora de 1970..2100 devolve null', () => {
    expect(resolveWeek('1970-01-01')).toBeNull();
  });
});
