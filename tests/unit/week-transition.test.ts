// D-87: trocar o início da semana não esconde nem duplica o que já foi gravado. Dados fictícios; a hora local é a UTC.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { ok } from '../../src/domain/result';
import { buildWeek, loadNotFit } from '../../src/app/week-build';
import { applyAdjust } from '../../src/app/week-adjust';
import { loadWeekView, neighborDate } from '../../src/app/week-view';
import { daysElsewhere, ownerOf } from '../../src/domain/time/week';
import { openDb, type DataDb } from '../../src/persistence/db';
import { createActivity, createFixed, getWeek, listWeeks, seedInitialTypes } from '../../src/persistence/repositories';
import { updateSettings } from '../../src/persistence/repositories/settings-repository';
import { createFakeClock, type FakeClock } from '../../src/platform/clock';

const at = (date: string): number => Date.parse(`${date}T00:00:00Z`) / 1000;

let db: DataDb;
let clock: FakeClock;
const open = async () => ok(db);

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}

const view = (date: string) => must(loadWeekView(date, clock, open));
const stored = (start: string) => must(getWeek(db, start));
/** Cada gravação em um segundo diferente, como no uso real (a mais antiga é a dona do dia). */
const build = async (date: string) => {
  clock.set(clock.nowSeconds() + 1);
  expect(await buildWeek(date, clock, open)).toBe('built');
};
const startOn = (weekStartDay: 0 | 1 | 3 | 6) => must(updateSettings(db, { weekStartDay }, clock.nowSeconds()));

beforeEach(async () => {
  db = await must(openDb(new IDBFactory()));
  clock = createFakeClock(at('2026-12-21'));
  await must(seedInitialTypes(db, clock.nowSeconds()));
  await must(createFixed(db, { title: 'Trabalho', typeId: 1, days: [0, 1, 2, 3, 4, 5, 6], start: 540, end: 1080 }, clock.nowSeconds()));
  await must(createActivity(db, { title: 'Academia', typeId: 5, sessions: 7, sessionMinutes: 60, priority: 'media', window: null, windowStrict: false }, clock.nowSeconds()));
});

describe('D-87: semana de transição', () => {
  it('o dia gravado continua na semana antiga; a nova vale do primeiro dia não coberto, sem repetir sessões', async () => {
    await build('2026-12-21');
    const old = await stored('2026-12-21');
    await startOn(6); // domingo

    // domingo 27 já está gravado: continua na semana antiga, com a sessão dele
    const sunday = await view('2026-12-27');
    expect(sunday.days[0]!.date).toBe('2026-12-21');
    expect(sunday.blocks.filter((b) => b.column === 6 && b.kind === 'session')).toHaveLength(1);

    const next = await view('2026-12-28');
    expect(next.days.map((d) => d.away)).toEqual([true, false, false, false, false, false, false]);
    expect(next.ref).toBe('2026-12-28');
    expect(next.blocks.filter((b) => b.column === 0)).toEqual([]);
    expect(next.free[0]).toBe(0);
    expect(neighborDate(next, -1)).toBe('2026-12-27');

    await build(next.ref);
    const transition = (await stored('2026-12-27'))!;
    expect(transition.sessions.map((s) => s.day).sort()).toEqual([0, 1, 2, 3, 4, 5]); // meta proporcional: 6 de 7, nenhuma no domingo
    expect(await view('2026-12-28')).toMatchObject({ pending: 0, notFit: 0 });
    expect(await stored('2026-12-21')).toEqual(old);
    expect((await view('2026-12-27')).days[0]!.date).toBe('2026-12-21');

    // nada se põe à mão no dia que é da outra semana
    const moved = await applyAdjust('2026-12-28', { kind: 'move', sessionId: transition.sessions[0]!.id, day: 6, start: 420 }, [], clock, open);
    expect(moved).toEqual({ status: 'error', code: 'INVALID_PLACEMENT' });
    expect(await must(listWeeks(db))).toHaveLength(2);
  });

  it('só um dia livre: meta proporcional, e a navegação não pula nem repete semana', async () => {
    await build('2026-12-21');
    await startOn(1); // terça: a janela de 22 a 28 só tem o dia 28 livre
    const next = await view('2026-12-28');
    expect(next.days.filter((d) => !d.away).map((d) => d.date)).toEqual(['2026-12-28']);
    await build(next.ref);
    expect((await stored('2026-12-22'))!.sessions.map((s) => s.day)).toEqual([0]);
    expect(neighborDate(next, -1)).toBe('2026-12-27');
    expect(neighborDate(next, 1)).toBe('2026-12-29');
  });

  it('semana futura já gravada continua dona dos dias dela, mesmo com início posterior', async () => {
    await build('2026-12-28');
    const future = await stored('2026-12-28');
    await startOn(6);
    const before = await view('2026-12-27');
    expect(before.days.map((d) => d.away)).toEqual([false, true, true, true, true, true, true]);
    await build(before.ref);
    expect((await stored('2026-12-27'))!.sessions.map((s) => s.day)).toEqual([6]);
    expect((await view('2026-12-28')).days[0]!.date).toBe('2026-12-28');
    expect(await stored('2026-12-28')).toEqual(future);
  });

  it('meta atingida na transição não fica pendente nem vira "Não coube"', async () => {
    await must(createActivity(db, { title: 'Leitura', typeId: 5, sessions: 3, sessionMinutes: 30, priority: 'media', window: null, windowStrict: false }, clock.nowSeconds()));
    await build('2026-12-21');
    await startOn(1);
    await build('2026-12-28');
    expect((await stored('2026-12-22'))!.sessions).toHaveLength(2); // 1 de cada: teto de 7/7 e de 3/7
    expect(await view('2026-12-28')).toMatchObject({ pending: 0, notFit: 0 });
    expect((await must(loadNotFit('2026-12-28', false, clock, open))).items).toEqual([]);
  });

  it('o que não cabe na transição usa a meta proporcional e não sugere mudar as vezes por semana', async () => {
    await build('2026-12-21');
    await startOn(6);
    await must(createActivity(db, { title: 'Curso', typeId: 5, sessions: 7, sessionMinutes: 480, priority: 'baixa', window: null, windowStrict: false }, clock.nowSeconds()));
    await build('2026-12-28');
    const { items, pending } = await must(loadNotFit('2026-12-28', true, clock, open));
    expect(pending).toBe(0);
    expect(items).toHaveLength(1);
    expect(items[0]!.partial).toContain('6');
    expect(items[0]!.suggestions.map((s) => s.kind)).not.toContain('reduce_sessions');
  });

  it('virada de ano e duas trocas seguidas: nenhum dia em duas semanas', async () => {
    await build('2026-12-28'); // segunda a domingo, até 3/1/2027
    await startOn(6);
    await startOn(1); // terça
    const next = await view('2027-01-04');
    expect(next.days.filter((d) => !d.away).map((d) => d.date)).toEqual(['2027-01-04']);
    await build(next.ref);
    expect((await stored('2026-12-29'))!.sessions.map((s) => s.day)).toEqual([0]);
    expect((await view('2027-01-03')).days[0]!.date).toBe('2026-12-28');
  });

  it('janela em que os dias próprios já passaram não oferece montar', async () => {
    await build('2026-12-28');
    await startOn(3); // quinta: de 24 a 30, só 24 a 27 são livres
    expect((await view('2026-12-25')).canBuild).toBe(true);
    clock.set(at('2026-12-29'));
    expect(await view('2026-12-25')).toMatchObject({ frozen: false, canBuild: false });
  });

  it('a dona do dia é a gravada há mais tempo; no empate, a de início anterior', () => {
    const a = { weekStart: '2026-12-21', createdAt: 5 };
    const b = { weekStart: '2026-12-27', createdAt: 9 };
    expect(ownerOf('2026-12-27', [b, a])).toBe(a);
    expect(ownerOf('2026-12-27', [{ ...b, createdAt: 1 }, a])).toEqual({ ...b, createdAt: 1 });
    expect(ownerOf('2026-12-27', [{ ...b, createdAt: 5 }, a])).toBe(a);
    expect(daysElsewhere('2026-12-27', [a, b])).toEqual([6]);
    expect(daysElsewhere('2026-12-21', [a, b])).toEqual([]);
  });
});
