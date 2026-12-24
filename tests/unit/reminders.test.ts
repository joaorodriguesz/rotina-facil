import { describe, expect, it } from 'vitest';
import type { ChecklistItem, ReminderSetting } from '../../src/domain/model/types';
import { dueReminders, type ReminderBlock, type ReminderMark } from '../../src/domain/reminders/due-reminders';

const DAY = '2026-12-21';
const NEXT = '2026-12-22';
const hm = (text: string): number => Number(text.slice(0, 2)) * 60 + Number(text.slice(3));
/** Segundos de um relógio sem fuso nem horário de verão. */
const epoch = (date: string, minute: number): number => Date.parse(`${date}T00:00:00Z`) / 1000 + minute * 60;

const block = (start: string, end: string, typeId = 1, date = DAY, continued = false): ReminderBlock => ({
  date, typeId, start: hm(start), end: hm(end), continued,
});
const item = (id: number, typeId = 1, done = false): ChecklistItem => ({
  id, typeId, done, text: `item ${id}`, position: id, createdAt: 0, updatedAt: 0,
});
const WORK = [block('09:00', '18:00')];
const TWO = [item(1), item(2)];

interface World {
  blocks?: readonly ReminderBlock[];
  items?: readonly ChecklistItem[];
  settings?: readonly ReminderSetting[];
}

/** Driver falso: guarda as marcas entre avaliações (como `kv/device.reminderState`, gravado em JSON). */
function driver(world: World = {}) {
  let marks: readonly ReminderMark[] = [];
  const tick = (time: string, over: World & { date?: string; seconds?: number } = {}) => {
    const { date = DAY, seconds, ...change } = over;
    const { blocks = WORK, items = TWO, settings = [] } = { ...world, ...change };
    const out = dueReminders({
      now: { date, minute: hm(time), seconds: seconds ?? epoch(date, hm(time)) },
      blocks, items, settings, marks,
    });
    marks = JSON.parse(JSON.stringify(out.marks)) as ReminderMark[];
    return out;
  };
  return {
    tick,
    marks: () => marks,
    due: (time: string, over?: Parameters<typeof tick>[1]) => tick(time, over).reminders.filter((r) => r.due).map((r) => r.typeId),
  };
}

/** Avalia de minuto em minuto e devolve os horários em que houve aviso. */
function fired(from: string, to: string, world: World = {}, date = DAY): string[] {
  const d = driver(world);
  const out: string[] = [];
  for (let m = hm(from); m <= hm(to); m += 1) {
    const text = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    if (d.due(text, { date }).length > 0) out.push(text);
  }
  return out;
}

describe('RN-80: quando lembrar', () => {
  it.each<[string, string, string, World, string[]]>([
    ['RF-27: entrada e a cada 30 min', '08:45', '10:15', {}, ['09:00', '09:30', '10:00']],
    ['o fim do bloco não avisa', '17:30', '19:00', {}, ['17:30']],
    ['sem bloco ativo', '06:00', '08:59', {}, []],
    ['sem blocos', '09:00', '12:00', { blocks: [] }, []],
    ['bloco de outro tipo', '09:00', '12:00', { blocks: [block('09:00', '18:00', 2)] }, []],
    ['bloco de outro dia', '09:00', '12:00', { blocks: [block('09:00', '18:00', 1, NEXT)] }, []],
    ['sem itens do tipo', '09:00', '10:00', { items: [item(1, 2)] }, []],
    ['tudo feito', '09:00', '10:00', { items: [item(1, 1, true)] }, []],
    ['mesmo tipo sobreposto conta do primeiro início', '09:00', '11:00',
      { blocks: [block('09:45', '10:45'), block('09:00', '10:00')] }, ['09:00', '09:30', '10:00', '10:30']],
    ['blocos idênticos geram um só', '09:00', '09:59',
      { blocks: [block('09:00', '10:00'), block('09:00', '10:00')] }, ['09:00', '09:30']],
    ['blocos que só encostam: cada entrada avisa', '09:00', '10:30',
      { blocks: [block('09:00', '09:45'), block('09:45', '11:00')] }, ['09:00', '09:30', '09:45', '10:15']],
  ])('RN-80: %s', (_name, from, to, world, expected) => {
    expect(fired(from, to, world)).toEqual(expected);
  });

  it('RN-80: tipos diferentes juntos geram um lembrete por tipo, com os pendentes na ordem da pessoa', () => {
    const d = driver({
      blocks: [block('09:00', '10:00', 2), block('09:00', '10:00', 1)],
      items: [item(3, 2), item(2), item(1), item(4, 1, true)],
    });
    expect(d.tick('09:00').reminders.map((r) => [r.typeId, r.pending.map((i) => i.id), r.due])).toEqual([
      [1, [1, 2], true],
      [2, [3], true],
    ]);
  });

  it('RN-80: a faixa continua ativa entre avisos, e marcar tudo ou sair do bloco interrompe', () => {
    const d = driver();
    d.tick('09:00');
    expect(d.tick('09:10').reminders).toMatchObject([{ typeId: 1, due: false }]);
    expect(d.tick('09:30', { items: [item(1, 1, true)] }).reminders).toEqual([]);
    expect(d.tick('18:00').reminders).toEqual([]);
    expect(d.marks()).toEqual([]);
  });

  it('RN-82: sem acúmulo dos intervalos perdidos com o app fechado', () => {
    const d = driver();
    expect(d.due('09:00')).toEqual([1]);
    expect(d.due('12:40')).toEqual([1]);
    expect(d.due('12:41')).toEqual([]);
    expect(d.due('13:00')).toEqual([1]);
  });

  it('RN-82: recarregar (ou desmarcar um item) no mesmo intervalo não repete', () => {
    const d = driver();
    d.tick('09:00');
    expect(d.due('09:05')).toEqual([]);
    d.tick('09:10', { items: [item(1, 1, true)] });
    expect(d.due('09:20')).toEqual([]);
    expect(d.due('09:29')).toEqual([]);
    expect(d.due('09:30')).toEqual([1]);
  });

  it('RN-80: a marca vale por bloco, e o mesmo horário no dia seguinte avisa de novo', () => {
    const d = driver({ blocks: [...WORK, block('09:00', '18:00', 1, NEXT)] });
    expect(d.due('09:00')).toEqual([1]);
    expect(d.due('09:00', { date: NEXT })).toEqual([1]);
  });
});

describe('RN-81: configuração por tipo', () => {
  it.each<[15 | 30 | 45 | 60, string[]]>([
    [15, ['09:00', '09:15', '09:30', '09:45', '10:00', '10:15', '10:30']],
    [30, ['09:00', '09:30', '10:00', '10:30']],
    [45, ['09:00', '09:45', '10:30']],
    [60, ['09:00', '10:00']],
  ])('RN-81: intervalo de %i min', (intervalMin, expected) => {
    expect(fired('09:00', '10:30', { settings: [{ typeId: 1, enabled: true, intervalMin }] })).toEqual(expected);
  });

  it('RN-81: desligar um tipo interrompe só ele', () => {
    const world = {
      blocks: [block('09:00', '10:00'), block('09:00', '10:00', 2)],
      items: [item(1), item(2, 2)],
    };
    const d = driver(world);
    expect(d.due('09:00', { settings: [{ typeId: 1, enabled: false, intervalMin: 30 }] })).toEqual([2]);
  });

  it('RN-81: trocar o intervalo vale a partir do próximo aviso, sem repetir na hora', () => {
    const d = driver();
    d.tick('09:00');
    const every15: ReminderSetting[] = [{ typeId: 1, enabled: true, intervalMin: 15 }];
    expect(d.due('09:05', { settings: every15 })).toEqual([]);
    expect(d.due('09:15', { settings: every15 })).toEqual([1]);
    const every60: ReminderSetting[] = [{ typeId: 1, enabled: true, intervalMin: 60 }];
    expect(d.due('09:45', { settings: every60 })).toEqual([]);
    expect(d.due('10:15', { settings: every60 })).toEqual([1]);
  });
});

describe('RN-80: meia-noite (RN-66)', () => {
  const night = [block('22:00', '24:00'), block('00:00', '06:00', 1, NEXT, true)];

  it('RN-80: o par noturno é um bloco só, contado da véspera', () => {
    const d = driver({ blocks: night, settings: [{ typeId: 1, enabled: true, intervalMin: 45 }] });
    expect(d.due('23:30')).toEqual([1]);
    expect(d.due('00:00', { date: NEXT })).toEqual([]);
    expect(d.due('00:15', { date: NEXT })).toEqual([1]);
  });

  it('RN-80: outro bloco do tipo à meia-noite não separa o par', () => {
    const d = driver({ blocks: [block('00:00', '01:00', 1, NEXT), ...night] });
    d.tick('23:45');
    expect(d.due('00:00', { date: NEXT })).toEqual([1]); // intervalo 4, contado de 22:00
    expect(d.marks()[0]?.slot).toBe(4);
  });

  it('RN-80: virada de ano', () => {
    const d = driver({ blocks: [block('23:00', '24:00', 1, '2026-12-31'), block('00:00', '01:00', 1, '2027-01-01', true)] });
    d.tick('23:45', { date: '2026-12-31' });
    expect(d.due('00:00', { date: '2027-01-01' })).toEqual([1]);
    expect(d.due('00:10', { date: '2027-01-01' })).toEqual([]);
  });
});

describe('RN-82: horário de verão e relógio alterado', () => {
  const blocks = [block('00:00', '06:00')];
  const real = (minutes: number): number => epoch(DAY, 0) + minutes * 60;

  it('RN-82: hora adiantada em 1 h avisa uma vez só', () => {
    const d = driver({ blocks });
    d.tick('01:30', { seconds: real(90) });
    expect(d.due('03:00', { seconds: real(120) })).toEqual([1]);
    expect(d.due('03:01', { seconds: real(121) })).toEqual([]);
  });

  it('RN-82: hora repetida (fim do horário de verão) mantém um aviso por intervalo real', () => {
    const d = driver({ blocks });
    expect(d.due('01:30', { seconds: real(90) })).toEqual([1]);
    expect(d.due('01:00', { seconds: real(100) })).toEqual([]);
    expect(d.due('01:00', { seconds: real(120) })).toEqual([1]);
    expect(d.due('01:29', { seconds: real(149) })).toEqual([]);
    expect(d.due('01:30', { seconds: real(150) })).toEqual([1]);
  });

  it('RN-82: bloco que "terminou" e voltou pela hora repetida não repete antes de um intervalo', () => {
    const d = driver({ blocks: [block('00:00', '02:00')] });
    d.tick('01:30', { seconds: real(90) });
    d.tick('02:00', { seconds: real(110) });
    expect(d.due('01:30', { seconds: real(115) })).toEqual([]);
  });

  it('RN-82: relógio atrasado à mão (tempo absoluto também volta) não silencia o resto do bloco', () => {
    const d = driver({ blocks });
    d.tick('05:00');
    expect(d.due('01:00')).toEqual([1]);
    expect(d.due('01:30')).toEqual([1]);
  });
});
