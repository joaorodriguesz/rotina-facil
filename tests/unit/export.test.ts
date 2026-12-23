// T-054: exportação canônica `schemaVersion` 1 (RF-19, RN-71, D-45, RN-73, D-48).
import { readFileSync, writeFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createTaskUseCase, removeTaskUseCase, updateTaskUseCase } from '../../src/app/usecases/task-use-cases';
import { exportFileName, headerProblems } from '../../src/domain/model/export-format';
import type { AppState } from '../../src/domain/model/types';
import { LIMITS, codePointLength } from '../../src/domain/limits';
import { ok } from '../../src/domain/result';
import { textProblem } from '../../src/domain/text';
import { openDb, runTransaction } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import {
  checkPairs, decodeActivity, decodeChecklistItem, decodeFixedItem, decodeMeta, decodeRoutineType, decodeSettings,
  decodeTask, decodeUsage, decodeWeek,
} from '../../src/persistence/decoders';
import { canonicalize, readAll, replaceAll } from '../../src/persistence/exchange';
import { seedInitialTypes } from '../../src/persistence/repositories';
import { createFakeClock } from '../../src/platform/clock';
import { T0 } from './data-fixtures';
import { HEADER, maxState, v1State } from './export-fixtures';

const fixtureUrl = (name: string): URL => new URL(`../fixtures/${name}`, import.meta.url);

const CASES = [
  ['export-v1.json', v1State],
  ['export-max.json', maxState],
] as const;

if (process.env.UPDATE_FIXTURES === '1') {
  for (const [name, build] of CASES) writeFileSync(fixtureUrl(name), canonicalize(build(), HEADER));
}

const read = (name: string): string => readFileSync(fixtureUrl(name), 'utf8');

interface FileShape {
  format: string;
  schemaVersion: number;
  data: Omit<AppState, 'subroutineItems' | 'counters'> & { subroutine: { items: AppState['subroutineItems'] }; meta: { counters: AppState['counters'] } };
}

/** Só para o teste: quem lê arquivo de verdade é o validador (T-055). */
function stateOf(fileText: string): AppState {
  const { data } = JSON.parse(fileText) as FileShape;
  const { subroutine, meta, ...rest } = data;
  return { ...rest, subroutineItems: subroutine.items, counters: meta.counters };
}

/** Inverte listas e a ordem de inserção das chaves em todos os níveis (menos `windows` e `days`, cuja ordem é dado). */
function scramble(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) {
    const items = value.map((v) => scramble(v));
    return key === 'windows' || key === 'days' ? items : items.reverse();
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).reverse().map(([k, v]) => [k, scramble(v, k)]));
  }
  return value;
}

async function open(): Promise<DataDb> {
  const r = await openDb(new IDBFactory());
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
}

describe.each(CASES)('fixture %s', (name, build) => {
  it('é o texto canônico do estado, byte a byte (LF, sem BOM)', () => {
    const file = read(name);
    expect(canonicalize(build(), HEADER) === file).toBe(true);
    expect(file.charCodeAt(0)).toBe('{'.charCodeAt(0));
    expect(file).not.toContain('\r');
  });

  it('não depende da ordem das listas nem das chaves do estado', () => {
    const state = build();
    const before = JSON.stringify(state);
    expect(canonicalize(scramble(state) as AppState, HEADER) === read(name)).toBe(true);
    expect(JSON.stringify(state)).toBe(before); // a entrada não é alterada
  });

  it('todo registro passa pelos decodificadores e as referências fecham', () => {
    const file = JSON.parse(read(name)) as FileShape;
    expect([file.format, file.schemaVersion]).toEqual(['rotinafacil-backup', 1]);
    const s = stateOf(read(name));
    const decoded = [
      ...s.types.map(decodeRoutineType), ...s.fixed.map(decodeFixedItem), ...s.activities.map(decodeActivity),
      ...s.weeks.map(decodeWeek), ...s.tasks.map(decodeTask), ...s.subroutineItems.map(decodeChecklistItem),
      decodeSettings(s.settings), decodeUsage(s.usage), decodeMeta({ counters: s.counters }),
    ];
    expect(decoded.filter((d) => !d.ok)).toEqual([]);
    expect(checkPairs(s.fixed, 'fixed')).toEqual([]);

    const types = new Set(s.types.map((t) => t.id));
    const activities = new Set(s.activities.map((a) => a.id));
    const typeRefs = [...s.fixed, ...s.activities, ...s.subroutineItems, ...s.settings.reminders, ...s.weeks.flatMap((w) => w.fixedCopy)].map((r) => r.typeId);
    expect([...typeRefs, ...s.tasks.flatMap((t) => (t.typeId === null ? [] : [t.typeId]))].filter((id) => !types.has(id))).toEqual([]);
    const sessions = s.weeks.flatMap((w) => w.sessions);
    expect(sessions.filter((x) => !activities.has(x.activityId))).toEqual([]);
    expect(s.types.filter((t) => t.isDefault)).toHaveLength(1);

    const lists = [
      [s.types, s.counters.type], [s.fixed, s.counters.fixed], [s.activities, s.counters.activity],
      [sessions, s.counters.session], [s.tasks, s.counters.task], [s.subroutineItems, s.counters.subroutineItem],
    ] as const;
    for (const [list, counter] of lists) {
      expect(new Set(list.map((r) => r.id)).size).toBe(list.length);
      expect(list.every((r) => r.id <= counter)).toBe(true);
    }
    const positions = new Map<string, number[]>();
    for (const i of s.subroutineItems) positions.set(`i${i.typeId}`, [...(positions.get(`i${i.typeId}`) ?? []), i.position]);
    for (const t of s.tasks) if (t.position !== null) positions.set(t.date, [...(positions.get(t.date) ?? []), t.position]);
    for (const [key, list] of positions) {
      // I-08: itens em 1..n; tarefas só únicas por data e >= 1 (lacunas aceitas)
      if (key.startsWith('i')) expect([...list].sort((a, b) => a - b)).toEqual(list.map((_, i) => i + 1));
      else expect([new Set(list).size, Math.min(...list) >= 1]).toEqual([list.length, true]);
    }
  });

  it('gravado no banco e lido de volta dá o mesmo texto', async () => {
    const db = await open();
    expect(await replaceAll(db, stateOf(read(name)), null)).toEqual(ok(undefined));
    const state = await readAll(db);
    if (!state.ok) throw new Error(state.error.code);
    expect(canonicalize(state.value, HEADER) === read(name)).toBe(true);
    db.close();
  }, 60_000);
});

describe('formato', () => {
  it('mantém raiz, chaves de `data` e uma entidade por linha, nas ordens fixas', () => {
    const file = canonicalize(v1State(), HEADER);
    const parsed = JSON.parse(file) as Record<string, unknown> & { data: Record<string, unknown> };
    expect(Object.keys(parsed)).toEqual(['format', 'schemaVersion', 'exportedAt', 'appVersion', 'data']);
    expect(Object.keys(parsed.data)).toEqual(['types', 'fixed', 'activities', 'weeks', 'tasks', 'subroutine', 'settings', 'usage', 'meta']);
    expect(file).toContain('\n      {"id":1,"title":"Pagar boleto","date":"2026-12-21",');
    expect(file).toContain(
      '\n    "settings": {"weekStartDay":0,"activeStart":360,"activeEnd":1320,"minGap":15,"exportReminderDays":14,"noticeText":"generic","reminders":[{"typeId":1,"enabled":true,"intervalMin":30}]},\n',
    );
    expect(file.endsWith('\n  }\n}\n')).toBe(true);
  });

  it('listas vazias e estado sem nada gravado saem completos', async () => {
    const db = await open();
    const state = await readAll(db);
    if (!state.ok) throw new Error(state.error.code);
    const parsed = JSON.parse(canonicalize(state.value, HEADER)) as FileShape;
    expect(parsed.data.weeks).toEqual([]);
    expect(parsed.data.subroutine).toEqual({ items: [] });
    expect(Object.keys(parsed.data.settings)).toHaveLength(7);
    expect(Object.keys(parsed.data.meta.counters)).toHaveLength(6);
  });

  it('escapa só aspas, contrabarra e controles; o resto sai literal e sem normalizar', () => {
    const file = canonicalize(v1State(), { ...HEADER, appVersion: 'a"b\\c\n\u0001\u001f/é\u2028e\u0301' });
    expect(file).toContain('"appVersion": "a\\"b\\\\c\\u000a\\u0001\\u001f/é\u2028e\u0301",');
  });

  it('leva todos os campos de `AppState`', () => {
    const { data } = JSON.parse(canonicalize(v1State(), HEADER)) as { data: Record<string, unknown> };
    const inFile: Partial<Record<keyof AppState, string>> = { subroutineItems: 'subroutine', counters: 'meta' };
    expect((Object.keys(v1State()) as (keyof AppState)[]).map((k) => inFile[k] ?? k).sort()).toEqual(Object.keys(data).sort());
  });

  it('surrogate solto é texto proibido; o par de um emoji não', () => {
    for (const text of ['x\uD83C', '\uDFCAx']) expect(textProblem(text, 1, 80)).toBe('CONTROL_CHARS');
    expect(textProblem('Natação \u{1F3CA}', 1, 80)).toBeNull();
  });

  it('cabeçalho: domínio de `exportedAt` e `appVersion`', () => {
    expect(headerProblems(HEADER)).toEqual([]);
    expect(headerProblems({ exportedAt: '2026-12-20T23:59:59Z', appVersion: 'a'.repeat(64) })).toEqual([]);
    for (const exportedAt of ['2026-12-20T14:03:00.000Z', new Date(0).toISOString(), '2026-02-29T10:00:00Z', '2026-12-20T24:00:00Z', '2026-12-20T14:03:00+14:15', '2026-12-20T14:03:00']) {
      expect(headerProblems({ ...HEADER, exportedAt })).toEqual(['exportedAt']);
    }
    for (const appVersion of ['', 'a b', 'a'.repeat(65)]) expect(headerProblems({ ...HEADER, appVersion })).toEqual(['appVersion']);
  });

  it('`archived` só aparece quando verdadeiro', () => {
    expect(canonicalize(v1State(), HEADER)).not.toContain('archived');
    expect(canonicalize(maxState(), HEADER).match(/"archived":true/g)).toHaveLength(1);
  });

  it('nome do arquivo leva a data', () => {
    expect(exportFileName('2026-12-20')).toBe('rotinafacil-2026-12-20.json');
  });
});

describe('estado produzido pelos casos de uso (I-08)', () => {
  it('depois de remover, mudar a data e dar horário, as tarefas saem com lacunas e sem posição repetida', async () => {
    const db = await open();
    const deps = { db, clock: createFakeClock(T0) };
    await seedInitialTypes(db, T0);
    const input = (title: string) => ({ title, date: '2026-12-21', start: null, minutes: null });
    for (const title of ['a', 'b', 'c', 'd', 'e', 'f']) await createTaskUseCase(deps, input(title)).run([]);
    await removeTaskUseCase(deps, 1).run([]);
    await updateTaskUseCase(deps, 3, { ...input('c'), date: '2026-12-22' }).run([]);
    await updateTaskUseCase(deps, 5, { ...input('e'), start: 600, minutes: 30 }).run([]);
    const state = await readAll(db);
    if (!state.ok) throw new Error(state.error.code);
    const { tasks } = (JSON.parse(canonicalize(state.value, HEADER)) as FileShape).data;
    expect(tasks.filter((t) => t.date === '2026-12-21' && t.position !== null).map((t) => [t.title, t.position])).toEqual([['b', 2], ['d', 4], ['f', 6]]);
    expect(tasks.map((t) => decodeTask(t)).filter((r) => !r.ok)).toEqual([]);
    db.close();
  });
});

describe('dados do aparelho (D-45)', () => {
  const DEVICE_WORDS = ['device', 'lastExportAt', 'persist', 'cleanup', 'doneUpTo', 'reminderState', 'voiceConsent', 'replaced', 'granted'];

  it('o que está em `kv/device` e `kv/replaced` não entra no arquivo', async () => {
    const db = await open();
    expect(await replaceAll(db, v1State(), 'copia-ficticia-123')).toEqual(ok(undefined));
    const put = await runTransaction(db, [], 'readwrite', (tx) => tx.putDevice({ persist: 'granted', cleanup: { at: 1766200000, doneUpTo: 1766200000 } }));
    expect(put.ok).toBe(true);
    const state = await readAll(db);
    if (!state.ok) throw new Error(state.error.code);
    const file = canonicalize(state.value, HEADER);
    for (const word of [...DEVICE_WORDS, 'copia-ficticia-123']) expect(file).not.toContain(word);
    expect(file === read('export-v1.json')).toBe(true);
  });

  it('campo fora do esquema no estado é ignorado em qualquer nível', () => {
    const extra = { lastExportAt: 1766200000, device: { persist: 'granted' } };
    const tainted = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map((v) => (typeof v === 'object' ? tainted(v) : v));
      if (typeof value !== 'object' || value === null) return value;
      return { ...Object.fromEntries(Object.entries(value).map(([k, v]) => [k, tainted(v)])), ...extra };
    };
    expect(canonicalize(tainted(v1State()) as AppState, HEADER)).toBe(canonicalize(v1State(), HEADER));
  });
});

describe('export-max no limite', () => {
  it('tem as quantidades de RN-73, os textos de D-48 e os casos obrigatórios (G1)', () => {
    const s = stateOf(read('export-max.json'));
    expect([s.types.length, s.fixed.length, s.weeks.length]).toEqual([LIMITS.typesMax, LIMITS.fixedMax, LIMITS.weeksMax]);
    expect(s.activities.filter((a) => a.archived !== true)).toHaveLength(LIMITS.activitiesMax);
    expect(s.tasks.filter((t) => !t.done)).toHaveLength(LIMITS.activeTasksMax);
    expect(s.weeks.every((w) => w.fixedCopy.length === LIMITS.fixedMax && w.sessions.length === LIMITS.sessionsPerWeekMax)).toBe(true);
    for (const t of s.types) {
      expect(codePointLength(t.name)).toBe(LIMITS.typeNameMax);
      expect(s.subroutineItems.filter((i) => i.typeId === t.id)).toHaveLength(LIMITS.checklistItemsPerTypeMax);
    }
    expect(s.fixed.every((f) => codePointLength(f.title) === LIMITS.itemTitleMax)).toBe(true);
    expect(s.tasks.every((t) => codePointLength(t.title) === LIMITS.taskTitleMax)).toBe(true);
    const w = s.weeks[0]!;
    expect(w.accepted).not.toBeNull();
    expect(w.sessions[0]!.needsReadjust).toBe(true);
    expect(w.sessions.filter((x) => x.manual && x.activityId === 2 && x.day === 0)).toHaveLength(2);
    expect(s.fixed.filter((f) => f.pairId === 1)).toHaveLength(2);
    expect(s.tasks.some((t) => t.start === 600)).toBe(true);
    expect(s.counters.type).toBeGreaterThan(s.types.length); // tipo removido e reatribuído
  });

  it('cabe no limite de importação', () => {
    const bytes = new TextEncoder().encode(read('export-max.json')).length;
    expect(bytes).toBeLessThan(LIMITS.importFileMaxBytes);
    console.info(`export-max.json: ${bytes} bytes`);
  });
});
