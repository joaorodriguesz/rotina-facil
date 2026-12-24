// T-078 (RF-27, RN-80..82, NFR-19; M6 da revisão da T-077): o driver junta relógio simulado, banco e política.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createReminderDriver, type ReminderDriver } from '../../src/app/reminders';
import type { ReminderMark } from '../../src/domain/reminders/due-reminders';
import { DEFAULT_SETTINGS } from '../../src/domain/model/settings';
import type { AppState, FixedItem, Week } from '../../src/domain/model/types';
import { ok } from '../../src/domain/result';
import { openDb, runTransaction, type DataDb } from '../../src/persistence/db';
import { replaceAll } from '../../src/persistence/exchange';
import { setIconBadge } from '../../src/platform/badge';
import { createFakeClock, type FakeClock } from '../../src/platform/clock';
import { aFixed, anItem, aType, aWeek } from './data-fixtures';

const at = (iso: string): number => Date.parse(`${iso}Z`) / 1000;

const state = (fixed: readonly FixedItem[], weeks: readonly Week[] = [], done = false): AppState => ({
  types: [aType({ isDefault: true })],
  fixed,
  activities: [],
  weeks,
  tasks: [],
  subroutineItems: [anItem({ done })],
  settings: DEFAULT_SETTINGS,
  usage: { phrasesTotal: 0, phrasesUnderstood: 0 },
  counters: { type: 1, fixed: 2, activity: 0, session: 0, task: 0, subroutineItem: 1 },
});

let db: DataDb;
let clock: FakeClock;
let writer: boolean;
const driver = (): ReminderDriver => createReminderDriver({ clock, open: async () => ok(db), isWriter: async () => writer });
const load = async (d: ReminderDriver) => {
  await d.refresh();
  return d.store.getState();
};
/** Valor cru do store `kv`, sem decodificador. */
const raw = (key: string): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const request = db.idb.transaction('kv', 'readonly').objectStore('kv').get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
const marks = async () => (await raw('reminders')) as ReminderMark[] | undefined;
let hookCalls: number;

beforeEach(async () => {
  hookCalls = 0;
  const opened = await openDb(new IDBFactory(), { canWrite: () => true, afterWrite: () => void (hookCalls += 1) });
  if (!opened.ok) throw new Error(opened.error.code);
  db = opened.value;
  clock = createFakeClock(at('2026-12-22T09:00:00'));
  writer = true;
});

afterEach(() => db.close());

describe('driver dos lembretes', () => {
  it('RN-80: grava a marca por tipo; fechar vale até o próximo intervalo, também depois de recarregar', async () => {
    expect(await replaceAll(db, state([aFixed()]), null)).toEqual(ok(undefined));
    const first = driver();
    const [card] = await load(first);
    expect(card).toMatchObject({ typeName: 'Trabalho', pending: ['Responder e-mails'], dismissed: false });
    expect(await marks()).toHaveLength(1);

    await first.dismiss([card!.key]);
    expect(first.store.getState()[0]!.dismissed).toBe(true);
    clock.set(at('2026-12-22T09:29:00'));
    expect((await load(driver()))[0]!.dismissed).toBe(true);
    clock.set(at('2026-12-22T09:30:00'));
    expect((await load(driver()))[0]!.dismissed).toBe(false);
    clock.set(at('2026-12-22T18:00:00'));
    expect(await load(driver())).toEqual([]);
  });

  it('aba somente leitura mostra e fecha sem gravar', async () => {
    await replaceAll(db, state([aFixed()]), null);
    writer = false;
    const d = driver();
    const [card] = await load(d);
    await d.dismiss([card!.key]);
    expect((await load(d))[0]!.dismissed).toBe(true);
    expect(await marks()).toBeUndefined();
  });

  it('RF-29: o número do ícone segue os pendentes do bloco ativo, também com a faixa fechada, e zera fora dele', async () => {
    await replaceAll(db, state([aFixed()]), null);
    const counts: number[] = [];
    const d = createReminderDriver({ clock, open: async () => ok(db), isWriter: async () => writer, badge: (n) => counts.push(n) });
    const [card] = await load(d);
    expect(card).toMatchObject({ colorId: expect.any(String), iconId: expect.any(String) });
    await d.dismiss([card!.key]);
    await load(d);
    clock.set(at('2026-12-22T18:00:00'));
    await load(d);
    expect(counts).toEqual([1, 1, 0]);
  });

  it('RF-29: sem a API do ícone, ou com ela recusando, nada quebra; nenhuma permissão é pedida', async () => {
    expect(() => setIconBadge(2, undefined)).not.toThrow();
    expect(() => setIconBadge(2, {})).not.toThrow();
    expect(() => setIconBadge(2, { setAppBadge: () => Promise.reject(new Error('NotAllowedError')) })).not.toThrow();
    expect(() =>
      setIconBadge(0, {
        clearAppBadge: () => {
          throw new Error('x');
        },
      }),
    ).not.toThrow();
    const calls: (number | 'clear')[] = [];
    const nav = { setAppBadge: async (n: number) => void calls.push(n), clearAppBadge: async () => void calls.push('clear') };
    setIconBadge(3, nav);
    setIconBadge(0, nav);
    expect(calls).toEqual([3, 'clear']);
  });

  it('T-080: aviso só do que vence com o app fora da vista, uma vez por intervalo, só na aba escritora', async () => {
    await replaceAll(db, state([aFixed()]), null);
    let hidden = false;
    const notices: unknown[] = [];
    const listening = async () => {
      const d = createReminderDriver({ clock, open: async () => ok(db), isWriter: async () => writer, hidden: () => hidden });
      d.onNotice((n) => notices.push(n));
      await load(d);
    };
    await listening(); // visível: a faixa basta
    hidden = true;
    await listening(); // mesmo intervalo
    expect(notices).toEqual([]);
    clock.set(at('2026-12-22T09:30:00'));
    writer = false;
    await listening();
    expect(notices).toEqual([]);
    writer = true;
    await listening();
    await listening();
    expect(notices).toEqual([{ withTypeName: false, types: [{ typeId: expect.any(Number), typeName: 'Trabalho', count: 1 }] }]);
  });

  it('sem item pendente não há lembrete', async () => {
    await replaceAll(db, state([aFixed()], [], true), null);
    expect(await load(driver())).toEqual([]);
  });

  it('M6: par noturno de domingo para segunda, com a véspera na semana anterior', async () => {
    const pair = [
      aFixed({ id: 1, days: [6], start: 1320, end: 1440, pairId: 1 }),
      aFixed({ id: 2, days: [0], start: 0, end: 360, pairId: 1 }),
    ];
    await replaceAll(db, state(pair), null);
    clock.set(at('2026-12-28T00:30:00')); // segunda
    expect(await load(driver())).toHaveLength(1);
    // contado desde as 22:00 de domingo
    expect((await marks())![0]!.slot).toBe(5);
  });

  it('M6: fixo suprimido no dia não avisa', async () => {
    const week = aWeek({ sessions: [], suppressed: [{ fixedId: 1, day: 1 }] });
    await replaceAll(db, state([aFixed()], [week]), null);
    expect(await load(driver())).toEqual([]);
  });

  it('importar zera as marcas', async () => {
    await replaceAll(db, state([aFixed()]), null);
    await load(driver());
    expect(await marks()).toHaveLength(1);
    await replaceAll(db, state([aFixed()]), null);
    expect(await marks()).toBeUndefined();
  });

  it('G1: as marcas não tocam em kv/device, que a versão anterior continua lendo', async () => {
    await replaceAll(db, state([aFixed()]), null);
    const device = { persist: 'granted', cleanup: { at: 1766200000, doneUpTo: 1766200000 }, lastExportAt: 1766200000, exportSnoozedAt: 1766200000 } as const;
    await runTransaction(db, [], 'readwrite', (tx) => tx.putDevice(device));
    const d = driver();
    const [card] = await load(d);
    await d.dismiss([card!.key]);
    expect(await marks()).toHaveLength(1);
    // só as chaves que o decodificador de `kv/device` de `main` (antes da T-078) aceita, sem mudança
    expect(await raw('device')).toEqual(device);
  });

  it('M2: gravar e fechar as marcas não passa pelo gancho que pede armazenamento persistente', async () => {
    await replaceAll(db, state([aFixed()]), null);
    hookCalls = 0;
    const d = driver();
    const [card] = await load(d);
    await d.dismiss([card!.key]);
    expect(await marks()).toHaveLength(1);
    expect(hookCalls).toBe(0);
  });

  it('kv/reminders recusa marca fora do esquema e não sobrescreve registro ilegível', async () => {
    const good = { typeId: 1, blockKey: '1', slot: 0, firedAt: 1766200000, intervalMin: 30 as const, endsAt: 2 };
    for (const bad of [{ ...good, intervalMin: 20 }, { ...good, blockKey: 'x' }, { ...good, extra: 1 }, { ...good, dismissed: false }]) {
      const put = await runTransaction(db, [], 'readwrite', (tx) => tx.putReminderMarks([bad] as never));
      expect(put.ok).toBe(false);
    }
    await replaceAll(db, state([aFixed()]), null);
    db.idb.transaction('kv', 'readwrite').objectStore('kv').put('lixo', 'reminders');
    expect(await load(driver())).toHaveLength(1);
    expect(await raw('reminders')).toBe('lixo');
  });
});
