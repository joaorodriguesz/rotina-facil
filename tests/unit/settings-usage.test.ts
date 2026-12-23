import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_REMINDER, DEFAULT_SETTINGS, DEFAULT_USAGE, USAGE_MAX } from '../../src/domain/model/settings';
import type { Settings } from '../../src/domain/model/types';
import { decodeSettings, decodeUsage } from '../../src/persistence/decoders';
import { openDb, runTransaction } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import { clearReminder, getSettings, getUsage, recordPhrase, saveSettings, setReminder, updateSettings } from '../../src/persistence/repositories';
import { err } from '../../src/domain/result';
import { aType } from './data-fixtures';

let factory: IDBFactory;

async function open(): Promise<DataDb> {
  const r = await openDb(factory);
  if (!r.ok) throw new Error(`abrir falhou: ${r.error.code}`);
  return r.value;
}

function rawPut(db: DataDb, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.idb.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function rawGet(db: DataDb, key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = db.idb.transaction('kv', 'readonly').objectStore('kv').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Cria N tipos (IDs 1..N) pela transação normal. */
async function seedTypes(db: DataDb, n: number): Promise<void> {
  const r = await runTransaction(db, ['types'], 'readwrite', async (tx) => {
    for (let i = 0; i < n; i += 1) {
      const c = await tx.create('types', (id) => aType({ id, name: `Tipo ${id}` }));
      if (!c.ok) return c;
    }
    return { ok: true as const, value: undefined };
  });
  if (!r.ok) throw new Error(`semear tipos falhou: ${r.error.code}`);
}

const VALID: Settings = {
  weekStartDay: 6, activeStart: 420, activeEnd: 1380, minGap: 15, exportReminderDays: 30, noticeText: 'withTypeName',
  reminders: [{ typeId: 2, enabled: false, intervalMin: 45 }],
};

beforeEach(() => {
  factory = new IDBFactory();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('settings: padrões válidos sem RF-21 (RN-06a, RN-07a, RN-08a, D-47)', () => {
  it('RN-06a: sem nada gravado vale o dia ativo 06:00-22:00; RN-07a: intervalo 0; RN-08a: semana na segunda', async () => {
    const db = await open();
    const r = await getSettings(db);
    expect(r).toEqual({ ok: true, value: DEFAULT_SETTINGS });
    expect(DEFAULT_SETTINGS).toMatchObject({ activeStart: 360, activeEnd: 1320, minGap: 0, weekStartDay: 0, exportReminderDays: 14, noticeText: 'generic', reminders: [] });
    expect(DEFAULT_REMINDER).toEqual({ enabled: true, intervalMin: 30 });
    expect(await rawGet(db, 'settings')).toBeUndefined(); // padrão não é gravado por ler
    db.close();
  });

  it('os padrões passam no próprio decodificador (esquema fechado e completo)', () => {
    expect(decodeSettings(DEFAULT_SETTINGS)).toEqual({ ok: true, value: DEFAULT_SETTINGS });
    expect(decodeUsage(DEFAULT_USAGE)).toEqual({ ok: true, value: DEFAULT_USAGE });
  });
});

describe('settings: gravar e ler (RN-81a, D-47)', () => {
  it('grava o conjunto completo e lê de volta igual, também depois de reabrir o banco', async () => {
    const db = await open();
    await seedTypes(db, 2);
    expect(await saveSettings(db, VALID)).toEqual({ ok: true, value: VALID });
    db.close();
    const again = await open();
    expect(await getSettings(again)).toEqual({ ok: true, value: VALID });
    again.close();
  });

  it('updateSettings muda só o informado e preserva o resto', async () => {
    const db = await open();
    const r = await updateSettings(db, { noticeText: 'withTypeName', minGap: 30 });
    expect(r).toEqual({ ok: true, value: { ...DEFAULT_SETTINGS, noticeText: 'withTypeName', minGap: 30 } });
    db.close();
  });

  it('RN-81a: liga, desliga e muda o intervalo por tipo; uma entrada por tipo, ordenada por typeId; clearReminder volta ao padrão', async () => {
    const db = await open();
    await seedTypes(db, 3);
    await setReminder(db, { typeId: 3, enabled: true, intervalMin: 60 });
    await setReminder(db, { typeId: 1, enabled: true, intervalMin: 15 });
    const r = await setReminder(db, { typeId: 3, enabled: false, intervalMin: 45 });
    expect(r).toEqual({ ok: true, value: { ...DEFAULT_SETTINGS, reminders: [
      { typeId: 1, enabled: true, intervalMin: 15 },
      { typeId: 3, enabled: false, intervalMin: 45 },
    ] } });
    const cleared = await clearReminder(db, 1);
    expect(cleared.ok && cleared.value.reminders).toEqual([{ typeId: 3, enabled: false, intervalMin: 45 }]);
    const noop = await clearReminder(db, 99);
    expect(noop.ok && noop.value.reminders).toHaveLength(1);
    db.close();
  });

  it('RN-81a: no máximo 10 entradas de lembrete (LIMIT_REACHED, nada muda)', async () => {
    const db = await open();
    await seedTypes(db, 11);
    for (let id = 1; id <= 10; id += 1) expect((await setReminder(db, { typeId: id, enabled: true, intervalMin: 30 })).ok).toBe(true);
    const r = await setReminder(db, { typeId: 11, enabled: true, intervalMin: 30 });
    expect(r).toMatchObject({ ok: false, error: { code: 'LIMIT_REACHED', store: 'kv' } });
    const s = await getSettings(db);
    expect(s.ok && s.value.reminders).toHaveLength(10);
    db.close();
  });
});

describe('settings: valor inválido é rejeitado e nada muda (leitura defensiva)', () => {
  const bad: [string, unknown, string][] = [
    ['dia da semana fora de 0..6', { ...DEFAULT_SETTINGS, weekStartDay: 7 }, 'weekStartDay'],
    ['início do dia fora da grade', { ...DEFAULT_SETTINGS, activeStart: 361 }, 'activeStart'],
    ['fim do dia 24:15', { ...DEFAULT_SETTINGS, activeEnd: 1455 }, 'activeEnd'],
    ['início depois do fim', { ...DEFAULT_SETTINGS, activeStart: 1320, activeEnd: 360 }, 'activeStart'],
    ['intervalo mínimo 20', { ...DEFAULT_SETTINGS, minGap: 20 }, 'minGap'],
    ['lembrar de exportar em 0 dias', { ...DEFAULT_SETTINGS, exportReminderDays: 0 }, 'exportReminderDays'],
    ['lembrar de exportar em 366 dias', { ...DEFAULT_SETTINGS, exportReminderDays: 366 }, 'exportReminderDays'],
    ['texto do aviso fora da lista', { ...DEFAULT_SETTINGS, noticeText: 'full' }, 'noticeText'],
    ['intervalo do lembrete 20', { ...DEFAULT_SETTINGS, reminders: [{ typeId: 1, enabled: true, intervalMin: 20 }] }, 'reminders[0].intervalMin'],
    ['enabled não booleano', { ...DEFAULT_SETTINGS, reminders: [{ typeId: 1, enabled: 'sim', intervalMin: 30 }] }, 'reminders[0].enabled'],
    ['dois lembretes do mesmo tipo', { ...DEFAULT_SETTINGS, reminders: [{ typeId: 1, enabled: true, intervalMin: 30 }, { typeId: 1, enabled: false, intervalMin: 15 }] }, 'reminders[1].typeId'],
    ['chave desconhecida', { ...DEFAULT_SETTINGS, extra: 1 }, ''], // o nome da chave vem do dado (SEC-14)
    ['chave faltando', { activeStart: 360 }, 'weekStartDay'],
    ['objeto vazio', {}, 'weekStartDay'],
  ];

  it.each(bad)('decodificador recusa: %s (só o caminho, nunca o valor)', (_name, value, path) => {
    const r = decodeSettings(value);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.map((i) => i.path)).toContain(path);
      expect(JSON.stringify(r.error)).not.toContain('full'); // nenhum valor vaza
    }
  });

  it('decodificador recusa lista com mais de 10 lembretes e valor que não é objeto', () => {
    const many = Array.from({ length: 11 }, (_v, i) => ({ typeId: i + 1, enabled: true, intervalMin: 30 }));
    expect(decodeSettings({ ...DEFAULT_SETTINGS, reminders: many }).ok).toBe(false);
    expect(decodeSettings(null).ok).toBe(false);
    expect(decodeSettings([]).ok).toBe(false);
  });

  it('gravação com valor inválido devolve INVALID_RECORD sem gravar; o valor anterior fica', async () => {
    const db = await open();
    expect((await saveSettings(db, DEFAULT_SETTINGS)).ok).toBe(true);
    const r = await saveSettings(db, { ...DEFAULT_SETTINGS, minGap: 20 as never });
    expect(r).toMatchObject({ ok: false, error: { code: 'INVALID_RECORD', store: 'kv', key: 'settings', issues: [{ code: 'OUT_OF_RANGE', path: 'minGap' }] } });
    expect(JSON.stringify(r)).not.toContain('20');
    expect(await getSettings(db)).toEqual({ ok: true, value: DEFAULT_SETTINGS }); // o valor anterior continua
    db.close();
  });

  it('lembrete de tipo inexistente é recusado (I-02, DANGLING_REF)', async () => {
    const db = await open();
    const r = await setReminder(db, { typeId: 5, enabled: true, intervalMin: 30 });
    expect(r).toMatchObject({ ok: false, error: { code: 'INVALID_RECORD', issues: [{ code: 'DANGLING_REF', path: 'reminders[0].typeId' }] } });
    db.close();
  });

  it('dado corrompido no banco vira INCONSISTENT_RECORD sem valor e fica como está', async () => {
    const db = await open();
    await rawPut(db, 'settings', { ...DEFAULT_SETTINGS, activeStart: 'segredo-pessoal' });
    const r = await getSettings(db);
    expect(r).toMatchObject({ ok: false, error: { code: 'INCONSISTENT_RECORD', store: 'kv' } });
    expect(JSON.stringify(r)).not.toContain('segredo-pessoal');
    expect(await rawGet(db, 'settings')).toMatchObject({ activeStart: 'segredo-pessoal' });
    const u = await updateSettings(db, { minGap: 15 }); // não "conserta" em silêncio
    expect(u.ok).toBe(false);
    db.close();
  });
});

describe('usage: contadores só locais (RN-35a, RN-70a, SEC-30)', () => {
  it('RN-35a: sem nada gravado são zeros; cada frase soma ao total e, se entendida, ao marcador de entendidas', async () => {
    const db = await open();
    expect(await getUsage(db)).toEqual({ ok: true, value: { phrasesTotal: 0, phrasesUnderstood: 0 } });
    expect(await recordPhrase(db, true)).toEqual({ ok: true, value: { phrasesTotal: 1, phrasesUnderstood: 1 } });
    expect(await recordPhrase(db, false)).toEqual({ ok: true, value: { phrasesTotal: 2, phrasesUnderstood: 1 } });
    expect(await recordPhrase(db, true)).toEqual({ ok: true, value: { phrasesTotal: 3, phrasesUnderstood: 2 } });
    db.close();
    const again = await open();
    expect(await getUsage(again)).toEqual({ ok: true, value: { phrasesTotal: 3, phrasesUnderstood: 2 } });
    expect(await rawGet(again, 'usage')).toEqual({ phrasesTotal: 3, phrasesUnderstood: 2 }); // só números, sem texto de frase
    again.close();
  });

  it('RN-70a: contar e ler não usa rede (fetch, beacon, XHR, WebSocket)', async () => {
    const fetchSpy = vi.fn();
    const beaconSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubGlobal('navigator', { sendBeacon: beaconSpy });
    vi.stubGlobal('XMLHttpRequest', vi.fn());
    vi.stubGlobal('WebSocket', vi.fn());
    const db = await open();
    await recordPhrase(db, true);
    await getUsage(db);
    await saveSettings(db, DEFAULT_SETTINGS);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(beaconSpy).not.toHaveBeenCalled();
    expect(globalThis.XMLHttpRequest).not.toHaveBeenCalled();
    expect(globalThis.WebSocket).not.toHaveBeenCalled();
    db.close();
    vi.unstubAllGlobals();
  });

  it('decodificador de usage: só as 2 chaves, 0..1.000.000.000, entendidas <= total; vazio é inválido', () => {
    expect(decodeUsage({}).ok).toBe(false);
    expect(decodeUsage({ phrasesTotal: 1 }).ok).toBe(false);
    expect(decodeUsage({ phrasesTotal: 1, phrasesUnderstood: 0, weeks: 1 }).ok).toBe(false);
    expect(decodeUsage({ phrasesTotal: -1, phrasesUnderstood: 0 }).ok).toBe(false);
    expect(decodeUsage({ phrasesTotal: 1.5, phrasesUnderstood: 0 }).ok).toBe(false);
    expect(decodeUsage({ phrasesTotal: USAGE_MAX + 1, phrasesUnderstood: 0 }).ok).toBe(false);
    expect(decodeUsage({ phrasesTotal: 1, phrasesUnderstood: 2 })).toEqual({ ok: false, error: [{ code: 'INCONSISTENT_FIELDS', path: 'phrasesUnderstood' }] });
    expect(decodeUsage({ phrasesTotal: USAGE_MAX, phrasesUnderstood: USAGE_MAX }).ok).toBe(true);
  });

  it('no limite de 1.000.000.000 recusa com LIMIT_REACHED e nada muda', async () => {
    const db = await open();
    await rawPut(db, 'usage', { phrasesTotal: USAGE_MAX, phrasesUnderstood: 5 });
    expect(await recordPhrase(db, true)).toMatchObject({ ok: false, error: { code: 'LIMIT_REACHED' } });
    expect(await rawGet(db, 'usage')).toEqual({ phrasesTotal: USAGE_MAX, phrasesUnderstood: 5 });
    db.close();
  });

  it('dado corrompido no banco vira INCONSISTENT_RECORD e o contador não é sobrescrito', async () => {
    const db = await open();
    await rawPut(db, 'usage', { phrasesTotal: 1, phrasesUnderstood: 9 });
    expect(await recordPhrase(db, true)).toMatchObject({ ok: false, error: { code: 'INCONSISTENT_RECORD', store: 'kv' } });
    expect(await rawGet(db, 'usage')).toEqual({ phrasesTotal: 1, phrasesUnderstood: 9 });
    db.close();
  });
});

describe('settings e usage: transação revertida (I-01; RN-75a)', () => {
  it('falha depois de gravar configurações e uso desfaz as duas gravações', async () => {
    const db = await open();
    const r = await runTransaction(db, ['types'], 'readwrite', async (tx) => {
      expect((await tx.putSettings(DEFAULT_SETTINGS)).ok).toBe(true);
      expect((await tx.putUsage({ phrasesTotal: 4, phrasesUnderstood: 2 })).ok).toBe(true);
      return err({ code: 'TRANSACTION_FAILED' as const });
    });
    expect(r.ok).toBe(false);
    expect(await rawGet(db, 'settings')).toBeUndefined();
    expect(await rawGet(db, 'usage')).toBeUndefined();
    db.close();
  });

  it('exceção no meio do incremento desfaz o contador', async () => {
    const db = await open();
    await recordPhrase(db, true);
    const r = await runTransaction(db, [], 'readwrite', async (tx) => {
      await tx.putUsage({ phrasesTotal: 50, phrasesUnderstood: 50 });
      throw new Error('falha no meio');
    });
    expect(r).toMatchObject({ ok: false, error: { code: 'TRANSACTION_FAILED' } });
    expect(await getUsage(db)).toEqual({ ok: true, value: { phrasesTotal: 1, phrasesUnderstood: 1 } });
    db.close();
  });

  it('dois incrementos seguidos não se perdem (leitura e gravação na mesma transação)', async () => {
    const db = await open();
    await Promise.all([recordPhrase(db, true), recordPhrase(db, false), recordPhrase(db, true)]);
    expect(await getUsage(db)).toEqual({ ok: true, value: { phrasesTotal: 3, phrasesUnderstood: 2 } });
    db.close();
  });
});
