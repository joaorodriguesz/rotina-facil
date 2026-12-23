// T-057: exportar e importar com cópia, substituição atômica, conferência e descarte (RF-19, RN-62, RN-71, D-45, SEC-34).
import { readFileSync } from 'node:fs';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmImport, exportData, markExported, previewImport, type ExchangeOptions, type ImportSummary } from '../../src/app/exchange';
import { LIMITS } from '../../src/domain/limits';
import type { AppState } from '../../src/domain/model/types';
import { DEFAULT_SETTINGS } from '../../src/domain/model/settings';
import { ok } from '../../src/domain/result';
import { readBackup, retryPendingDiscard } from '../../src/persistence/backup';
import { openDb, runTransaction, type DataDb } from '../../src/persistence/db';
import { readAll, replaceAll } from '../../src/persistence/exchange';
import { STORAGE_KEYS } from '../../src/persistence/storage-keys';
import { createFakeClock, isoWithOffset } from '../../src/platform/clock';
import { T0, aTask, aType } from './data-fixtures';

const fixture = (name: string): string => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
/** Ida e volta ignora só `exportedAt` e `appVersion` (RN-71). */
const content = (text: string): string => text.replace(/^ {2}"(exportedAt|appVersion)": .*$/gm, '');

const oldState: AppState = {
  types: [aType({ isDefault: true })],
  fixed: [],
  activities: [],
  weeks: [],
  tasks: [aTask({ id: 7, title: 'Apagar na importação' })],
  subroutineItems: [],
  settings: DEFAULT_SETTINGS,
  usage: { phrasesTotal: 9, phrasesUnderstood: 9 },
  counters: { type: 1, fixed: 0, activity: 0, session: 0, task: 7, subroutineItem: 0 },
};

let factory: IDBFactory;
let db: DataDb;
let writer: boolean;
const clock = createFakeClock(T0 + 1000);
const notify = vi.fn();
let options: ExchangeOptions;

async function open(): Promise<DataDb> {
  const r = await openDb(factory, { canWrite: () => writer, afterWrite: () => undefined });
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
}

const names = async (): Promise<(string | undefined)[]> => (await factory.databases()).map((d) => d.name).sort();
const device = async () => runTransaction(db, [], 'readonly', (tx) => tx.device());

async function preview(text: string): Promise<ImportSummary> {
  const r = await previewImport(new Blob([text]), options);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
}

async function exported(): Promise<string> {
  const r = await exportData(options);
  if (!r.ok) throw new Error(r.error.code);
  return r.value.text;
}

beforeEach(async () => {
  factory = new IDBFactory();
  writer = true;
  notify.mockClear();
  db = await open();
  options = { clock, factory, notify, appVersion: '9.9.9+test', open: async () => ok(db) };
  expect(await replaceAll(db, oldState, null)).toEqual(ok(undefined));
});

afterEach(() => {
  vi.restoreAllMocks();
  db.close();
});

describe('exportData', () => {
  it('monta nome, cabeçalho com deslocamento de fuso e não marca a última exportação', async () => {
    const at = { ...createFakeClock(Date.UTC(2026, 0, 1, 1, 30) / 1000), utcOffsetMinutes: () => -180 };
    const r = await exportData({ ...options, clock: at });
    expect(r.ok && r.value.filename).toBe('rotinafacil-2025-12-31.json');
    expect(r.ok && r.value.text).toContain('"exportedAt": "2025-12-31T22:30:00-03:00"');
    expect(r.ok && r.value.text).toContain('"appVersion": "9.9.9+test"');
    expect(await device()).toEqual(ok({}));
  });

  it('formata deslocamentos positivos, quebrados e zero', () => {
    expect(isoWithOffset(0, 330)).toBe('1970-01-01T05:30:00+05:30');
    expect(isoWithOffset(0, 0)).toBe('1970-01-01T00:00:00+00:00');
  });

  it('funciona na aba somente leitura; markExported é recusado nela e grava na escritora (D-45)', async () => {
    writer = false;
    expect((await exportData(options)).ok).toBe(true);
    expect(await markExported(options)).toEqual({ ok: false, error: { code: 'READ_ONLY' } });
    writer = true;
    expect(await markExported(options)).toEqual(ok(undefined));
    expect(await device()).toEqual(ok({ lastExportAt: T0 + 1000 }));
  });
});

describe('importar: ida e volta (RN-71)', () => {
  it.each(['export-v1.json', 'export-max.json'])('%s: importa e exporta o mesmo conteúdo, sem sobra nem cópia', async (name) => {
    const file = fixture(name);
    const summary = await preview(file);
    expect(Object.isFrozen(summary.state.weeks)).toBe(true);
    expect(summary.counts.weeks).toBe(summary.state.weeks.length);
    expect(await confirmImport(summary, options)).toEqual(ok({ backupDiscarded: true }));
    expect(content(await exported()) === content(file)).toBe(true);
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
    expect(await device()).toEqual(ok({ lastExportAt: T0 + 1000 }));
    expect(notify).toHaveBeenCalledOnce();
  }, 60_000);

  it('item apagado antes de importar não é legível em nenhum banco depois (SEC-34)', async () => {
    const summary = await preview(fixture('export-v1.json'));
    expect(await confirmImport(summary, options)).toEqual(ok({ backupDiscarded: true }));
    const after = await readAll(db);
    expect(JSON.stringify(after)).not.toContain('Apagar na importação');
    expect(await names()).not.toContain(STORAGE_KEYS.backupDbName);
  });
});

/** Falha a gravação em `store` do banco principal ou do de cópia. */
function failPutOn(store: string): void {
  const original = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
    if (this.name === store) throw new DOMException('falha injetada', 'QuotaExceededError');
    return original.apply(this, args);
  });
}

describe('importar: falha em cada etapa sem perda (RN-62)', () => {
  const untouched = async (): Promise<void> => {
    expect(await readAll(db)).toEqual(ok(oldState));
    expect(await device()).toEqual(ok({}));
    expect(notify).not.toHaveBeenCalled();
  };

  it('arquivo grande demais nem é lido; ilegível e inválido não alteram nada', async () => {
    const text = vi.fn(async () => '');
    const big = await previewImport({ size: LIMITS.importFileMaxBytes + 1, text }, options);
    expect(big).toEqual({ ok: false, error: [{ code: 'FILE_TOO_LARGE', path: '' }] });
    expect(text).not.toHaveBeenCalled();
    const unreadable = await previewImport({ size: 1, text: () => Promise.reject(new Error('x')) }, options);
    expect(unreadable).toEqual({ ok: false, error: { code: 'FILE_UNREADABLE' } });
    const invalid = await previewImport(new Blob(['{']), options);
    expect(invalid).toEqual({ ok: false, error: [{ code: 'NOT_JSON', path: '' }] });
    await untouched();
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('aba que virou somente leitura e prévia velha são recusadas antes da cópia', async () => {
    const summary = await preview(fixture('export-v1.json'));
    writer = false;
    expect(await confirmImport(summary, options)).toEqual({ ok: false, error: { code: 'READ_ONLY' } });
    writer = true;
    expect(await confirmImport({ ...summary, basedOnDbVersion: 0 }, options)).toEqual({ ok: false, error: { code: 'STALE_PREVIEW' } });
    await untouched();
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('cópia que não grava: nada muda', async () => {
    const summary = await preview(fixture('export-v1.json'));
    failPutOn('backup');
    const r = await confirmImport(summary, options);
    expect(r.ok).toBe(false);
    await untouched();
  });

  it.each(['types', 'tasks', 'subroutine_items', 'kv'])('substituição que falha em %s: nada muda e a cópia fica', async (store) => {
    const summary = await preview(fixture('export-v1.json'));
    failPutOn(store);
    const r = await confirmImport(summary, options);
    expect(!r.ok && r.error.code).toBe('STORAGE_FULL');
    vi.restoreAllMocks();
    await untouched();
    const copy = await readBackup({ factory });
    expect(copy.ok && copy.value?.status).toBe('ready');
    // a abertura seguinte não apaga a cópia de uma substituição que não confirmou
    expect((await retryPendingDiscard(db, { canWrite: () => true, factory })).ok).toBe(true);
    expect(await names()).toContain(STORAGE_KEYS.backupDbName);
    // tentar de novo funciona e descarta a cópia
    expect(await confirmImport(summary, options)).toEqual(ok({ backupDiscarded: true }));
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('conferência que falha depois de gravar: erro próprio e a cópia sobrevive à próxima abertura', async () => {
    const summary = await preview(fixture('export-v1.json'));
    // só a releitura posterior diverge do que foi pedido
    const changed: AppState = { ...summary.state, usage: { phrasesTotal: 99, phrasesUnderstood: 0 } };
    const tampered = async (): Promise<void> => {
      await runTransaction(db, [], 'readwrite', (tx) => tx.putUsage(changed.usage));
    };
    let pending: Promise<void> | undefined;
    const r = await confirmImport(summary, { ...options, notify: () => void (pending = tampered()) });
    await pending;
    expect(r).toEqual({ ok: false, error: { code: 'IMPORT_NOT_VERIFIED' } });
    expect((await retryPendingDiscard(db, { canWrite: () => true, factory })).ok).toBe(true);
    const copy = await readBackup({ factory });
    expect(copy.ok && copy.value?.data.tasks?.length).toBe(1);
  });

  it('descarte que falha não desfaz a importação; a abertura seguinte apaga a cópia', async () => {
    const summary = await preview(fixture('export-v1.json'));
    const original = factory.deleteDatabase.bind(factory);
    vi.spyOn(factory, 'deleteDatabase').mockImplementationOnce(() => {
      const request = {} as IDBOpenDBRequest;
      queueMicrotask(() => request.onerror?.(new Event('error')));
      return request;
    }).mockImplementation(original);
    expect(await confirmImport(summary, options)).toEqual(ok({ backupDiscarded: false }));
    expect((await retryPendingDiscard(db, { canWrite: () => true, factory })).ok).toBe(true);
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });

  it('duas confirmações seguidas não se atrapalham', async () => {
    const summary = await preview(fixture('export-v1.json'));
    const both = await Promise.all([confirmImport(summary, options), confirmImport(summary, options)]);
    expect(both).toEqual([ok({ backupDiscarded: true }), ok({ backupDiscarded: true })]);
    expect(await names()).toEqual([STORAGE_KEYS.dbName]);
  });
});

describe('aparelho sem tipos gravados (T-058)', () => {
  it('o arquivo exportado leva os tipos iniciais e é aceito na importação', async () => {
    const empty: AppState = {
      ...oldState,
      types: [],
      tasks: [],
      counters: { ...oldState.counters, type: 0, task: 0 },
    };
    expect((await replaceAll(db, empty, null)).ok).toBe(true);
    const summary = await preview(await exported());
    expect(summary.counts.types).toBe(5);
    expect(summary.state.counters.type).toBe(5);
  });
});
