// T-062 (RF-24, RN-72, RN-76, D-45): quando o lembrete de exportar aparece, adiar, alterar e importar. Relógio simulado.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { markExported } from '../../src/app/exchange';
import { loadExportReminder, loadReminderInterval, saveReminderInterval, snoozeExportReminder, type ReminderOptions } from '../../src/app/export-reminder';
import { DEFAULT_SETTINGS } from '../../src/domain/model/settings';
import type { AppState } from '../../src/domain/model/types';
import { ok } from '../../src/domain/result';
import { openDb, type DataDb } from '../../src/persistence/db';
import { replaceAll } from '../../src/persistence/exchange';
import { createFakeClock, type FakeClock } from '../../src/platform/clock';
import { isIos } from '../../src/platform/device';
import { T0, aTask, aType } from './data-fixtures';

const DAY = 86_400;
const state = (tasks: AppState['tasks']): AppState => ({
  types: [aType({ isDefault: true })],
  fixed: [],
  activities: [],
  weeks: [],
  tasks,
  subroutineItems: [],
  settings: DEFAULT_SETTINGS,
  usage: { phrasesTotal: 0, phrasesUnderstood: 0 },
  counters: { type: 1, fixed: 0, activity: 0, session: 0, task: 7, subroutineItem: 0 },
});

let db: DataDb;
let clock: FakeClock;
let options: ReminderOptions;
const load = () => loadExportReminder(options);

beforeEach(async () => {
  const opened = await openDb(new IDBFactory(), { canWrite: () => true, afterWrite: () => undefined });
  if (!opened.ok) throw new Error(opened.error.code);
  db = opened.value;
  clock = createFakeClock(T0);
  options = { clock, open: async () => ok(db), ios: false };
  expect(await replaceAll(db, state([aTask({ id: 7, createdAt: T0, updatedAt: T0 })]), null)).toEqual(ok(undefined));
});

afterEach(() => db.close());

describe('lembrete de exportar', () => {
  it('sem dado da pessoa não há lembrete, por mais que o tempo passe', async () => {
    await replaceAll(db, state([]), null);
    clock.advance(400 * DAY);
    expect(await load()).toBeNull();
  });

  it('nunca exportou: aparece 14 dias depois do primeiro cadastro', async () => {
    clock.advance(13 * DAY);
    expect(await load()).toBeNull();
    clock.advance(DAY);
    expect(await load()).toEqual({ days: null, ios: false });
  });

  it('aparece 14 dias após a última exportação e some ao exportar', async () => {
    await markExported(options);
    clock.advance(13 * DAY);
    expect(await load()).toBeNull();
    clock.advance(DAY);
    expect(await load()).toEqual({ days: 14, ios: false });
    await markExported(options);
    expect(await load()).toBeNull();
  });

  it('importar conta como exportação (D-45)', async () => {
    clock.advance(30 * DAY);
    await replaceAll(db, state([aTask({ id: 7, createdAt: T0, updatedAt: T0 })]), null, clock.nowSeconds());
    expect(await load()).toBeNull();
    clock.advance(14 * DAY);
    expect(await load()).toEqual({ days: 14, ios: false });
  });

  it('"Depois" esconde por 3 dias; exportar desfaz o adiamento', async () => {
    clock.advance(14 * DAY);
    expect(await snoozeExportReminder(options)).toEqual(ok(undefined));
    clock.advance(2 * DAY);
    expect(await load()).toBeNull();
    clock.advance(DAY);
    expect(await load()).not.toBeNull();
    await snoozeExportReminder(options);
    await markExported(options);
    const device = await loadExportReminder({ ...options, clock: createFakeClock(clock.nowSeconds() + 14 * DAY) });
    expect(device).toEqual({ days: 14, ios: false });
  });

  it('relógio atrasado depois de adiar não esconde o lembrete', async () => {
    clock.advance(60 * DAY);
    await snoozeExportReminder(options);
    clock.advance(-10 * DAY);
    expect(await load()).not.toBeNull();
  });

  it('o intervalo é alterável e fica nas configurações', async () => {
    expect(await loadReminderInterval(options)).toBe(14);
    expect(await saveReminderInterval(30, options)).toEqual(ok(undefined));
    expect(await loadReminderInterval(options)).toBe(30);
    clock.advance(29 * DAY);
    expect(await load()).toBeNull();
    clock.advance(DAY);
    expect(await load()).not.toBeNull();
    expect((await saveReminderInterval(0, options)).ok).toBe(false);
  });

  it('o aviso do iPhone vale para iPhone e iPad, não para Android nem computador', () => {
    expect(isIos({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' })).toBe(true);
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe(true);
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 })).toBe(false);
    expect(isIos({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', maxTouchPoints: 5 })).toBe(false);
  });
});
