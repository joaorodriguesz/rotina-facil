// Serialização canônica do arquivo de exportação, `schemaVersion` 1 (T-054; DATA_MODEL "Serialização canônica"; RN-71).
// Pura: mesmo estado e mesmo cabeçalho, mesmo texto. Só sai o que está nas tabelas de chaves abaixo (lista de
// permissão): `kv/device` (`lastExportAt` e o resto do aparelho, D-45) e qualquer campo estranho não entram.
import { EXPORT_FORMAT, EXPORT_SCHEMA_VERSION } from '../../domain/model/export-format';
import type { ExportHeader } from '../../domain/model/export-format';
import type {
  Activity, AppState, ChecklistItem, Counters, FixedCopy, FixedItem, ReminderSetting, RoutineType, Session,
  Settings, Suppression, Task, TimeWindow, Usage, Week,
} from '../../domain/model/types';

/** A ordem das chaves aqui é a ordem no arquivo; `Record<keyof T, 0>` faz o typecheck exigir todas e nenhuma a mais. */
type KeyOrder<T> = Readonly<Record<keyof T, 0>>;

const WINDOW: KeyOrder<TimeWindow> = { start: 0, end: 0 };
const TYPE: KeyOrder<RoutineType> = { id: 0, name: 0, colorId: 0, iconId: 0, isDefault: 0, windows: 0, createdAt: 0, updatedAt: 0 };
const FIXED_COPY: KeyOrder<FixedCopy> = { id: 0, title: 0, typeId: 0, days: 0, start: 0, end: 0, pairId: 0 };
const FIXED: KeyOrder<FixedItem> = { ...FIXED_COPY, createdAt: 0, updatedAt: 0 };
const ACTIVITY: KeyOrder<Activity> = {
  id: 0, title: 0, typeId: 0, sessions: 0, sessionMinutes: 0, priority: 0, window: 0, windowStrict: 0, archived: 0,
  createdAt: 0, updatedAt: 0,
};
const SESSION: KeyOrder<Session> = {
  id: 0, activityId: 0, day: 0, start: 0, minutes: 0, locked: 0, manual: 0, needsReadjust: 0, reason: 0,
};
const SUPPRESSION: KeyOrder<Suppression> = { fixedId: 0, day: 0 };
const WEEK: KeyOrder<Week> = {
  weekStart: 0, weekStartDay: 0, seed: 0, accepted: 0, adjustments: 0, adjustmentsAtAcceptance: 0,
  fixedCopy: 0, suppressed: 0, sessions: 0, createdAt: 0, updatedAt: 0,
};
const TASK: KeyOrder<Task> = {
  id: 0, title: 0, date: 0, typeId: 0, start: 0, minutes: 0, position: 0, done: 0, doneAt: 0, createdAt: 0, updatedAt: 0,
};
const ITEM: KeyOrder<ChecklistItem> = { id: 0, typeId: 0, text: 0, position: 0, done: 0, createdAt: 0, updatedAt: 0 };
const REMINDER: KeyOrder<ReminderSetting> = { typeId: 0, enabled: 0, intervalMin: 0 };
const SETTINGS: KeyOrder<Settings> = {
  weekStartDay: 0, activeStart: 0, activeEnd: 0, minGap: 0, exportReminderDays: 0, noticeText: 0, reminders: 0,
};
const USAGE: KeyOrder<Usage> = { phrasesTotal: 0, phrasesUnderstood: 0 };
const COUNTERS: KeyOrder<Counters> = { type: 0, fixed: 0, activity: 0, session: 0, task: 0, subroutineItem: 0 };

/** Objeto novo só com as chaves da tabela, na ordem dela; chave opcional ausente continua ausente. */
function pick<T extends object>(value: T, order: KeyOrder<T>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(order) as (keyof T & string)[]) {
    if (value[key] !== undefined) out[key] = value[key];
  }
  return out;
}

const byId = (a: { readonly id: number }, b: { readonly id: number }): number => a.id - b.id;

const sorted = <T>(list: readonly T[], compare: (a: T, b: T) => number): T[] => [...list].sort(compare);

function week(w: Week): Record<string, unknown> {
  // sobrescrever uma chave já presente não muda a posição dela
  return {
    ...pick(w, WEEK),
    fixedCopy: sorted(w.fixedCopy, byId).map((c) => pick(c, FIXED_COPY)),
    suppressed: sorted(w.suppressed, (a, b) => a.fixedId - b.fixedId || a.day - b.day).map((s) => pick(s, SUPPRESSION)),
    sessions: sorted(w.sessions, byId).map((s) => pick(s, SESSION)),
  };
}

/** Só `"`, `\` e os controles (como `\u00xx` minúsculo); o resto sai literal, sem normalizar Unicode. */
function quote(text: string): string {
  return `"${text.replace(/["\\\u0000-\u001f]/g, (c) => (c === '"' || c === '\\' ? `\\${c}` : `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`))}"`;
}

/** JSON compacto, na ordem de inserção das chaves. Os números são inteiros já validados (`String` não usa expoente neles). */
function json(value: unknown): string {
  if (typeof value === 'string') return quote(value);
  if (Array.isArray(value)) return `[${value.map(json).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    return `{${Object.entries(value).map(([k, v]) => `${quote(k)}:${json(v)}`).join(',')}}`;
  }
  return String(value);
}

/** Lista com uma entidade por linha. */
function lines(list: readonly Record<string, unknown>[], indent: string): string {
  if (list.length === 0) return '[]';
  return `[\n${list.map((e) => `${indent}  ${json(e)}`).join(',\n')}\n${indent}]`;
}

/** Texto do arquivo (UTF-8 sem BOM ao gravar), terminado em quebra de linha. O estado já vem validado pelos decodificadores. */
export function canonicalize(state: AppState, header: ExportHeader): string {
  const settings = {
    ...pick(state.settings, SETTINGS),
    reminders: sorted(state.settings.reminders, (a, b) => a.typeId - b.typeId).map((r) => pick(r, REMINDER)),
  };
  // uma entrada por campo de `AppState`: campo novo sem lugar no arquivo não compila. A ordem aqui é a do arquivo.
  const data: Readonly<Record<keyof AppState, string>> = {
    types: `"types": ${lines(sorted(state.types, byId).map((t) => ({ ...pick(t, TYPE), windows: t.windows.map((w) => pick(w, WINDOW)) })), '    ')}`,
    fixed: `"fixed": ${lines(sorted(state.fixed, byId).map((f) => pick(f, FIXED)), '    ')}`,
    activities: `"activities": ${lines(sorted(state.activities, byId).map((a) => ({ ...pick(a, ACTIVITY), window: a.window === null ? null : pick(a.window, WINDOW) })), '    ')}`,
    weeks: `"weeks": ${lines(sorted(state.weeks, (a, b) => (a.weekStart < b.weekStart ? -1 : a.weekStart > b.weekStart ? 1 : 0)).map(week), '    ')}`,
    tasks: `"tasks": ${lines(sorted(state.tasks, byId).map((t) => pick(t, TASK)), '    ')}`,
    subroutineItems: `"subroutine": {"items": ${lines(sorted(state.subroutineItems, byId).map((i) => pick(i, ITEM)), '    ')}}`,
    settings: `"settings": ${json(settings)}`,
    usage: `"usage": ${json(pick(state.usage, USAGE))}`,
    counters: `"meta": ${json({ counters: pick(state.counters, COUNTERS) })}`,
  };
  return [
    '{',
    `  "format": ${quote(EXPORT_FORMAT)},`,
    `  "schemaVersion": ${EXPORT_SCHEMA_VERSION},`,
    `  "exportedAt": ${quote(header.exportedAt)},`,
    `  "appVersion": ${quote(header.appVersion)},`,
    '  "data": {',
    Object.values(data).map((entry) => `    ${entry}`).join(',\n'),
    '  }',
    '}',
    '',
  ].join('\n');
}
