// T-039: montar a semana e "Não coube" na camada app (RF-08, RF-09, RN-22, RN-24, RN-65, ADR-0005). Dados fictícios.
// Relógio falso: a hora local dele é a UTC.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { ok } from '../../src/domain/result';
import { buildWeek, compareWithPlan, loadNotFit } from '../../src/app/week-build';
import { loadWeekView } from '../../src/app/week-view';
import { openDb, type DataDb } from '../../src/persistence/db';
import { createActivity, createFixed, getWeek, listActivities, seedInitialTypes, updateActivity } from '../../src/persistence/repositories';
import { createFakeClock, type FakeClock } from '../../src/platform/clock';

const h = (hh: number, mm = 0): number => hh * 60 + mm;
const at = (date: string, hour = 0): number => Date.parse(`${date}T00:00:00Z`) / 1000 + hour * 3600;

let db: DataDb;
let clock: FakeClock;
const open = async () => ok(db);

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}

const view = (date: string | null = null) => must(loadWeekView(date, clock, open));
const notFit = (suggestions = true, date: string | null = null) => must(loadNotFit(date, suggestions, clock, open));
const build = (date = '2026-12-21') => buildWeek(date, clock, open);
const stored = () => must(getWeek(db, '2026-12-21'));

const fixed = (title: string, start: number, end: number) =>
  must(createFixed(db, { title, typeId: 1, days: [0, 1, 2, 3, 4], start, end }, clock.nowSeconds()));
const activity = (title: string, sessions: number, sessionMinutes: number, strict: boolean) =>
  must(
    createActivity(
      db,
      { title, typeId: 5, sessions, sessionMinutes, priority: 'media', window: { start: h(18), end: h(22) }, windowStrict: strict },
      clock.nowSeconds(),
    ),
  );

beforeEach(async () => {
  db = await must(openDb(new IDBFactory()));
  clock = createFakeClock(at('2026-12-21'));
  await must(seedInitialTypes(db, clock.nowSeconds()));
});

describe('RF-08: montar a semana', () => {
  it('RN-24a: oráculo do PRD, grava com cópia dos fixos e cada sessão traz o motivo', async () => {
    await fixed('Trabalho', h(9), h(18));
    await activity('Academia', 3, 60, false);
    expect(await view()).toMatchObject({ canBuild: true, notFit: 0, pending: 0 });

    expect(await build()).toBe('built');
    const week = await stored();
    expect(week!.sessions.map((s) => [s.day, s.start, s.minutes])).toEqual([[0, h(18), 60], [2, h(18), 60], [4, h(18), 60]]);
    expect(week!.fixedCopy.map((f) => f.title)).toEqual(['Trabalho']);
    expect(week!.seed).toBe(0);
    const sessions = (await view()).blocks.filter((b) => b.kind === 'session');
    expect(sessions[0]!.reason).toEqual({ manual: false, text: 'Janela atendida: 18:00 às 22:00.' });

    // mesma semente, mesmas entradas: mesma proposta, sem contar ajuste
    expect(await build()).toBe('built');
    expect((await stored())!.sessions).toEqual(week!.sessions);
    expect((await stored())!.adjustments).toBe(0);
  });

  it('RN-65a: semana passada não é montada nem oferece o botão', async () => {
    await activity('Academia', 3, 60, false);
    expect(await view('2026-12-16')).toMatchObject({ canBuild: false, notFit: 0 });
    expect(await build('2026-12-16')).toBe('frozen');
    expect(await must(getWeek(db, '2026-12-14'))).toBeNull();
    expect((await notFit(true, '2026-12-16')).status).toBe('past');
  });
});

describe('RF-09: não coube', () => {
  it('RN-22a: 2 de 3 couberam, motivo e sugestões só quando pedidas', async () => {
    await fixed('Trabalho', h(9), h(18));
    await fixed('Faculdade', h(18), h(22));
    await activity('Projeto', 3, 240, true);
    expect((await notFit()).status).toBe('not-built');

    expect(await build()).toBe('built');
    expect(await view()).toMatchObject({ notFit: 1, pending: 0 });
    const light = await notFit(false);
    expect(light.items).toMatchObject([{ title: 'Projeto', partial: '2 de 3 couberam.', suggestions: [] }]);
    const full = await notFit();
    expect(full.items[0]!.reason).toBe('Os dias disponíveis não têm uma lacuna livre do tamanho da sessão.');
    expect(full.items[0]!.suggestions).toEqual([{ kind: 'reduce_sessions', text: 'Reduzir para 2 vezes por semana.' }]);
  });

  it('RN-22a: nada colocado não grava a semana, mas o selo aparece', async () => {
    await fixed('Plantão', h(6), h(22));
    await activity('Projeto', 1, 60, true);
    clock = createFakeClock(at('2027-01-04'));
    await must(createFixed(db, { title: 'Fim de semana', typeId: 1, days: [5, 6], start: h(6), end: h(22) }, clock.nowSeconds()));
    expect(await build('2027-01-04')).toBe('built');
    expect(await must(getWeek(db, '2027-01-04'))).toBeNull();
    expect(await view()).toMatchObject({ notFit: 1 });
    expect((await notFit()).items[0]!.partial).toBe('0 de 1 coube.');
  });

  it('cadastro que mudou depois da montagem vira "pendente", não "não coube"', async () => {
    await activity('Academia', 2, 60, false);
    await build();
    const [saved] = await must(listActivities(db));
    const { id, createdAt: _c, updatedAt: _u, ...data } = saved!;
    await must(updateActivity(db, id, { ...data, sessions: 3 }, clock.nowSeconds()));
    expect(await view()).toMatchObject({ notFit: 0, pending: 1 });
  });

  it('não sugere reduzir para menos do que já está na grade', () => {
    const item = {
      activityId: 1, requested: 3, placed: 1, reason: 'no_gap' as const,
      suggestions: [{ kind: 'reduce_sessions' as const, sessions: 1 }],
    };
    const session = { id: 1, activityId: 1, day: 0 as const, start: 600, minutes: 60, locked: false, manual: false, needsReadjust: false, reason: 'sem_janela' as const };
    const out = compareWithPlan({ sessions: [], notFit: [item] }, [session, { ...session, id: 2 }], [{ id: 1, sessions: 3 }]);
    expect(out.notFit[0]).toMatchObject({ placed: 2, suggestions: [] });
  });
});
