// T-095 (D-83): o que a tela inicial mostra, sobre os blocos da semana.
import { describe, expect, it } from 'vitest';
import { homeDay, weekReminders } from '../../src/app/home-view';
import type { WeekBlock, WeekView } from '../../src/app/week-view';

const block = (key: string, column: number, start: number, end: number, kind: WeekBlock['kind'] = 'fixed'): WeekBlock => ({
  key,
  kind,
  column,
  start,
  end,
  sessionId: null,
  activityId: null,
  title: key,
  typeId: null,
  continues: null,
  continued: null,
  reason: null,
  marks: [],
});

const view = (blocks: WeekBlock[], extra: Partial<WeekView> = {}): WeekView => ({
  days: Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${21 + i}`, day: i as 0, dayOfMonth: 21 + i, month: 12, year: 2026, today: i === 1 })),
  currentYear: 2026,
  activeStart: 360,
  activeEnd: 1320,
  blocks,
  free: [960, 240, 960, 960, 960, 960, 960],
  types: [],
  frozen: false,
  acceptance: null,
  canBuild: true,
  notFit: 0,
  pending: 0,
  ...extra,
});

const day = [block('faculdade', 1, 1140, 1320), block('trabalho', 1, 540, 1080), block('outro dia', 2, 540, 600)];
const states = (minute: number) => homeDay(view(day), '2026-12-22', minute)!.items.map((i) => `${i.block.key}:${i.state}`);

describe('homeDay', () => {
  it('só o dia pedido, em ordem, com o que está em andamento e o próximo', () => {
    expect(states(860)).toEqual(['trabalho:current', 'faculdade:next']);
  });

  it('a virada do item: o fim não conta como em andamento e o começo conta', () => {
    expect(states(1079)).toEqual(['trabalho:current', 'faculdade:next']);
    expect(states(1080)).toEqual(['trabalho:done', 'faculdade:next']);
    expect(states(1140)).toEqual(['trabalho:done', 'faculdade:current']);
    expect(states(1320)).toEqual(['trabalho:done', 'faculdade:done']);
  });

  it('começam juntos: os dois são o próximo', () => {
    const together = view([block('a', 1, 600, 660), block('b', 1, 600, 700), block('c', 1, 800, 900)]);
    expect(homeDay(together, '2026-12-22', 500)!.next.map((b) => b.key)).toEqual(['a', 'b']);
  });

  it('tempo livre do dia e daqui até o fim', () => {
    expect(homeDay(view(day), '2026-12-22', 860)!).toMatchObject({ free: 240, freeLeft: 60 });
    expect(homeDay(view(day), '2026-12-22', 0)!.freeLeft).toBe(240);
    expect(homeDay(view(day), '2026-12-22', 1400)!.freeLeft).toBe(0);
  });

  it('data fora da semana carregada (virada do dia) não mostra o dia errado', () => {
    expect(homeDay(view(day), '2026-12-28', 0)).toBeNull();
  });
});

describe('weekReminders', () => {
  const session = block('s', 1, 600, 660, 'session');

  it('semana sem sessões, com o que ainda cabe e com o que não coube', () => {
    expect(weekReminders(view([]))).toEqual(['not-built']);
    expect(weekReminders(view([session]))).toEqual([]);
    expect(weekReminders(view([session], { pending: 1, notFit: 2 }))).toEqual(['not-fit', 'pending']);
    expect(weekReminders(view([], { notFit: 1 }))).toEqual(['not-fit']);
  });

  it('sem atividades cadastradas ou semana passada: nenhum lembrete', () => {
    expect(weekReminders(view([], { canBuild: false }))).toEqual([]);
  });
});
