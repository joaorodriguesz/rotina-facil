import { describe, expect, it } from 'vitest';
import { filterBlocks, freeMinutes, weekBlocks } from '../../src/app/week-view';
import type { Activity, FixedCopy, Session } from '../../src/domain/model/types';
import { ICON_MIN_PX, MIN_BLOCK_PX, PX_PER_HOUR, gridHeight, gridRange, hourMarks, layoutDay } from '../../src/ui/screens/week-geometry';

const fixed = (id: number, days: FixedCopy['days'], start: number, end: number, pairId: number | null = null): FixedCopy => ({
  id, title: `F${id}`, typeId: 1, days, start, end, pairId,
});
const session = (id: number, day: Session['day'], start: number, minutes: number): Session => ({
  id, activityId: 7, day, start, minutes, locked: false, manual: false, needsReadjust: false, reason: 'sem_janela',
});
const activity = { id: 7, title: 'Inglês', typeId: 2 } as Activity;
const base = { weekStartDay: 0 as const, suppressed: [], sessions: [], activities: [activity] };

describe('RF-13: blocos da semana', () => {
  it('RN-66a: o par de domingo 22:00 a 06:00 aparece no domingo (fim) e na segunda (começo) com o outro horário', () => {
    const blocks = weekBlocks({ ...base, fixed: [fixed(1, [6], 1320, 1440, 1), fixed(2, [0], 0, 360, 1)] });
    expect(blocks.map((b) => [b.column, b.start, b.end, b.continues, b.continued])).toEqual([
      [0, 0, 360, null, { from: 1320 }],
      [6, 1320, 1440, { until: 360 }, null],
    ]);
  });

  it('RN-08: a coluna segue o início da semana (domingo primeiro)', () => {
    const blocks = weekBlocks({ ...base, weekStartDay: 6, fixed: [fixed(1, [0, 6], 540, 600)] });
    expect(blocks.map((b) => b.column)).toEqual([0, 1]);
  });

  it('não mostra a ocorrência suprimida e junta nome e tipo da atividade à sessão', () => {
    const blocks = weekBlocks({ ...base, fixed: [fixed(1, [0, 1], 540, 600)], suppressed: [{ fixedId: 1, day: 0 }], sessions: [session(3, 2, 600, 45)] });
    expect(blocks.map((b) => b.key)).toEqual(['f1-1', 's3']);
    expect(blocks[1]).toMatchObject({ kind: 'session', title: 'Inglês', typeId: 2, start: 600, end: 645, column: 2 });
  });

  it('sessão sem atividade fica sem nome e sem tipo, mas não some', () => {
    const blocks = weekBlocks({ ...base, activities: [], fixed: [], sessions: [session(3, 0, 600, 60)] });
    expect(blocks[0]).toMatchObject({ title: null, typeId: null });
  });
});

describe('RN-33: marcas e horas livres', () => {
  it('RN-33b: travada e fora da preferência vêm do registro da sessão; fixo e sessão normais não têm marca', () => {
    const blocks = weekBlocks({
      ...base,
      fixed: [fixed(1, [0], 540, 600)],
      sessions: [{ ...session(3, 1, 600, 60), locked: true, reason: 'fora_da_janela' }, session(4, 2, 600, 60)],
    });
    expect(blocks.map((b) => b.marks)).toEqual([[], ['locked', 'outside'], []]);
  });

  it('RN-33c: conflito é cruzar no mesmo dia ; encostar e dias diferentes não são; reajuste é marca própria', () => {
    const blocks = weekBlocks({
      ...base,
      fixed: [fixed(1, [0], 540, 660), fixed(2, [0], 600, 720), fixed(3, [0], 720, 780), fixed(4, [1], 540, 600)],
      sessions: [{ ...session(5, 2, 600, 60), needsReadjust: true }],
    });
    expect(blocks.map((b) => [b.key, b.marks])).toEqual([
      ['f1-0', ['conflict']],
      ['f2-0', ['conflict']],
      ['f3-0', []],
      ['f4-1', []],
      ['s5', ['readjust']],
    ]);
  });

  it('RN-33d: horas livres contam só o dia ativo, e a sobreposição uma vez', () => {
    const at = (column: number, start: number, end: number) => ({ column, start, end });
    const free = freeMinutes([at(0, 540, 720), at(0, 600, 660), at(1, 0, 420), at(1, 1260, 1440), at(2, 0, 1440)], 360, 1320);
    expect(free).toEqual([780, 840, 0, 960, 960, 960, 960]);
  });
});

describe('RN-43: filtro por tipo', () => {
  it('RN-43a: só esconde; o bloco que fica mantém a marca de conflito com o escondido', () => {
    const blocks = weekBlocks({ ...base, fixed: [fixed(1, [0], 540, 660)], sessions: [session(3, 0, 600, 60)] });
    expect(filterBlocks(blocks, null)).toBe(blocks);
    expect(filterBlocks(blocks, 2).map((b) => [b.key, b.marks])).toEqual([['s3', ['conflict']]]);
    expect(filterBlocks(blocks, 9)).toEqual([]);
  });
});

describe('RN-33a: geometria da grade', () => {
  const span = (start: number, end: number) => ({ start, end });

  it('a faixa cobre o dia ativo e os blocos fora dele, em horas inteiras', () => {
    expect(gridRange([], 360, 1320)).toEqual({ from: 360, to: 1320 });
    expect(gridRange([span(315, 400), span(1320, 1425)], 360, 1320)).toEqual({ from: 300, to: 1440 });
    expect(gridHeight({ from: 360, to: 1320 })).toBe(16 * PX_PER_HOUR);
    expect(hourMarks({ from: 360, to: 600 })).toEqual([{ hour: 6, top: 0 }, { hour: 8, top: 2 * PX_PER_HOUR }]);
  });

  it('bloco de 1 h tem 44 px; o menor cresce até o alvo mínimo', () => {
    const [hour, short] = layoutDay([span(360, 420), span(720, 735)], { from: 360, to: 1320 });
    expect([hour!.top, hour!.height]).toEqual([0, PX_PER_HOUR]);
    expect(short!.height).toBe(MIN_BLOCK_PX);
  });

  it('blocos encostados de tamanho normal ficam separados', () => {
    expect(layoutDay([span(540, 1080), span(1080, 1140)], { from: 360, to: 1320 })).toHaveLength(2);
  });

  it('curtos que se sobreporiam pela altura mínima, ou em conflito, viram um grupo só, sem perder item', () => {
    for (const spans of [[span(600, 615), span(615, 630)], [span(540, 720), span(600, 615)]]) {
      const clusters = layoutDay(spans, { from: 360, to: 1320 });
      expect(clusters).toHaveLength(1);
      expect(clusters[0]!.items).toHaveLength(2);
      for (const item of clusters[0]!.items) expect(item.top + item.height).toBeLessThanOrEqual(clusters[0]!.height);
    }
  });

  it('curtos agrupados sem lugar para o ícone dividem o alvo por igual', () => {
    const [cluster] = layoutDay([span(720, 735), span(735, 750)], { from: 360, to: 1320 });
    const half = cluster!.height / 2;
    expect(cluster!.items.map((i) => [i.top, i.height])).toEqual([[0, half], [half, half]]);
    expect(half).toBeGreaterThanOrEqual(ICON_MIN_PX);
  });

  it('nenhum alvo passa do fim da grade nem cruza outro', () => {
    const range = { from: 360, to: 1440 };
    const spans = [span(360, 375), span(390, 405), span(420, 435), span(1425, 1440)];
    const clusters = layoutDay(spans, range);
    expect(clusters.flatMap((c) => c.items)).toHaveLength(spans.length);
    clusters.forEach((c, i) => {
      expect(c.height).toBeGreaterThanOrEqual(MIN_BLOCK_PX);
      expect(c.top + c.height).toBeLessThanOrEqual(gridHeight(range));
      if (i > 0) expect(c.top).toBeGreaterThanOrEqual(clusters[i - 1]!.top + clusters[i - 1]!.height);
    });
  });

  it('sobrepostos: o mais curto fica por cima e recuado; nenhum é encoberto por inteiro', () => {
    for (const spans of [[span(600, 660), span(600, 900)], [span(600, 660), span(600, 660)]]) {
      const [cluster] = layoutDay(spans, { from: 360, to: 1320 });
      const [a, b] = cluster!.items;
      expect([a!.depth, b!.depth].sort()).toEqual([0, 1]);
      expect(Math.max(a!.inset, b!.inset)).toBeGreaterThan(0);
    }
    const [same] = layoutDay(Array.from({ length: 8 }, () => span(600, 660)), { from: 360, to: 1320 });
    expect(new Set(same!.items.map((i) => i.inset)).size).toBe(8);
    expect(Math.max(...same!.items.map((i) => i.inset))).toBeLessThanOrEqual(18);
  });

  it('agrupados que não se cruzam não recuam', () => {
    const [cluster] = layoutDay([span(720, 735), span(735, 750)], { from: 360, to: 1320 });
    expect(cluster!.items.map((i) => i.inset)).toEqual([0, 0]);
  });
});

describe('dia ativo (RF-21)', () => {
  const marksOf = (start: number, activeDay: { start: number; end: number }) =>
    weekBlocks({ ...base, fixed: [], sessions: [session(3, 0, start, 60)], activeDay })[0]!;

  it('sinaliza a sessão que começa antes ou termina depois, sem mover', () => {
    expect(marksOf(540, { start: 555, end: 1320 })).toMatchObject({ start: 540, end: 600, marks: ['offday'] });
    expect(marksOf(540, { start: 360, end: 585 }).marks).toEqual(['offday']);
  });

  it('não sinaliza a sessão encostada nos limites nem o compromisso fixo fora deles (RN-06)', () => {
    expect(marksOf(540, { start: 540, end: 600 }).marks).toEqual([]);
    expect(weekBlocks({ ...base, fixed: [fixed(1, [0], 0, 360, 1)], activeDay: { start: 480, end: 1320 } })[0]!.marks).toEqual([]);
  });
});
