// Decodificadores dos registros do banco (T-017; DATA_MODEL "Entidades", I-02..I-13, SEC-07).
// Leitura defensiva: `unknown` entra, objeto NOVO e tipado sai, ou a lista de problemas (códigos e caminhos, sem valores).
// Sobreposição NÃO é inconsistência (I-05c): sessão sobre fixo, fixo sobre fixo etc. decodificam normalmente.
// `settings` e `usage` (T-018) estão em `settings.ts`; `device` é de outra tarefa. Aqui só entidades e `meta` (contadores).
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { COLOR_IDS, TYPE_ICON_IDS } from '../../domain/model/type-catalog';
import { LIMITS } from '../../domain/limits';
import { MAX_ID } from '../../domain/model/stored-ranges';
import type { FieldIssue } from '../../domain/model/data-error';
import type {
  Activity,
  ChecklistItem,
  Counters,
  FixedCopy,
  FixedItem,
  Priority,
  RoutineType,
  Session,
  SessionReason,
  Suppression,
  Task,
  TimeWindow,
  Week,
} from '../../domain/model/types';
import { firstDayOfWeek } from '../../domain/time/calendar';
import type { DayOfWeek } from '../../domain/time/calendar';
import {
  Issues,
  checkStampOrder,
  join,
  readBool,
  readDate,
  readDay,
  readDays,
  readDuration,
  readEnum,
  readGridMinute,
  readId,
  readInt,
  readList,
  readNullableId,
  readNullableStamp,
  readObject,
  readStamp,
  readText,
  readWindow,
} from './common';

export type Decoded<T> = Result<T, readonly FieldIssue[]>;

const PRIORITIES: readonly Priority[] = ['alta', 'media', 'baixa'];
const REASONS: readonly SessionReason[] = ['janela_atendida', 'fora_da_janela', 'unico_espaco_dia', 'sem_janela', 'ajuste_manual'];
const MAX_ADJUSTMENTS = 10000;
const MAX_WINDOWS_PER_TYPE = 4;

function finish<T>(issues: Issues, build: () => T): Decoded<T> {
  return issues.empty ? ok(build()) : err(issues.list);
}

function readWindows(value: unknown, path: string, issues: Issues): readonly TimeWindow[] | undefined {
  const list = readList(value, path, issues, 0, MAX_WINDOWS_PER_TYPE);
  if (list === undefined) return undefined;
  const out: TimeWindow[] = [];
  let good = true;
  list.forEach((w, i) => {
    const win = readWindow(w, join(path, i), issues);
    if (win === undefined) {
      good = false;
      return;
    }
    const prev = out[out.length - 1];
    if (prev !== undefined && win.start < prev.end) {
      issues.add('BAD_WINDOWS', join(path, i)); // fora de ordem ou sobrepondo
      good = false;
      return;
    }
    out.push(win);
  });
  return good ? out : undefined;
}

export function decodeRoutineType(raw: unknown): Decoded<RoutineType> {
  const issues = new Issues();
  const o = readObject(raw, ['id', 'name', 'colorId', 'iconId', 'isDefault', 'windows', 'createdAt', 'updatedAt'], '', issues);
  if (o === null) return err(issues.list);
  const id = readId(o.id, 'id', issues);
  const name = readText(o.name, 'name', issues, 1, LIMITS.typeNameMax);
  const colorId = readEnum(o.colorId, 'colorId', issues, COLOR_IDS);
  const iconId = readEnum(o.iconId, 'iconId', issues, TYPE_ICON_IDS);
  const isDefault = readBool(o.isDefault, 'isDefault', issues);
  const windows = readWindows(o.windows, 'windows', issues);
  const createdAt = readStamp(o.createdAt, 'createdAt', issues);
  const updatedAt = readStamp(o.updatedAt, 'updatedAt', issues);
  checkStampOrder(createdAt, updatedAt, 'updatedAt', issues);
  return finish(issues, () => ({
    id: id!, name: name!, colorId: colorId!, iconId: iconId!, isDefault: isDefault!, windows: windows!, createdAt: createdAt!, updatedAt: updatedAt!,
  }));
}

const FIXED_FIELDS = ['id', 'title', 'typeId', 'days', 'start', 'end', 'pairId'] as const;

function readFixedFields(o: Record<string, unknown>, path: string, issues: Issues) {
  const id = readId(o.id, join(path, 'id'), issues);
  const title = readText(o.title, join(path, 'title'), issues, 1, LIMITS.itemTitleMax);
  const typeId = readId(o.typeId, join(path, 'typeId'), issues);
  const days = readDays(o.days, join(path, 'days'), issues);
  const start = readGridMinute(o.start, join(path, 'start'), issues, 'start');
  const end = readGridMinute(o.end, join(path, 'end'), issues, 'end');
  if (start !== undefined && end !== undefined && start >= end) issues.add('OUT_OF_RANGE', join(path, 'end'));
  const pairId = readNullableId(o.pairId, join(path, 'pairId'), issues);
  return { id, title, typeId, days, start, end, pairId };
}

export function decodeFixedItem(raw: unknown): Decoded<FixedItem> {
  const issues = new Issues();
  const o = readObject(raw, [...FIXED_FIELDS, 'createdAt', 'updatedAt'], '', issues);
  if (o === null) return err(issues.list);
  const f = readFixedFields(o, '', issues);
  const createdAt = readStamp(o.createdAt, 'createdAt', issues);
  const updatedAt = readStamp(o.updatedAt, 'updatedAt', issues);
  checkStampOrder(createdAt, updatedAt, 'updatedAt', issues);
  return finish(issues, () => ({
    id: f.id!, title: f.title!, typeId: f.typeId!, days: f.days!, start: f.start!, end: f.end!, pairId: f.pairId!,
    createdAt: createdAt!, updatedAt: updatedAt!,
  }));
}

export function decodeActivity(raw: unknown): Decoded<Activity> {
  const issues = new Issues();
  // `archived` é a única chave opcional, e só com o valor `true`
  const archived = typeof raw === 'object' && raw !== null && Object.hasOwn(raw, 'archived');
  const o = readObject(
    raw,
    ['id', 'title', 'typeId', 'sessions', 'sessionMinutes', 'priority', 'window', 'windowStrict', 'createdAt', 'updatedAt', ...(archived ? ['archived'] : [])],
    '',
    issues,
  );
  if (o === null) return err(issues.list);
  if (archived && o.archived !== true) issues.add('WRONG_TYPE', 'archived');
  const id = readId(o.id, 'id', issues);
  const title = readText(o.title, 'title', issues, 1, LIMITS.itemTitleMax);
  const typeId = readId(o.typeId, 'typeId', issues);
  const sessions = readInt(o.sessions, 'sessions', issues, 1, 7);
  const sessionMinutes = readDuration(o.sessionMinutes, 'sessionMinutes', issues, 15, 480);
  const priority = readEnum(o.priority, 'priority', issues, PRIORITIES);
  const window = o.window === null ? null : readWindow(o.window, 'window', issues);
  const windowStrict = readBool(o.windowStrict, 'windowStrict', issues);
  if (windowStrict === true && window === null) issues.add('INCONSISTENT_FIELDS', 'windowStrict'); // I-13
  const createdAt = readStamp(o.createdAt, 'createdAt', issues);
  const updatedAt = readStamp(o.updatedAt, 'updatedAt', issues);
  checkStampOrder(createdAt, updatedAt, 'updatedAt', issues);
  return finish(issues, () => ({
    id: id!, title: title!, typeId: typeId!, sessions: sessions!, sessionMinutes: sessionMinutes!, priority: priority!,
    window: window!, windowStrict: windowStrict!, createdAt: createdAt!, updatedAt: updatedAt!,
    ...(archived ? { archived: true as const } : {}),
  }));
}

/** I-13: `pairId` nulo ou em exatamente dois registros do mesmo escopo, igual ao menor `id` dos dois. */
export function checkPairs(list: readonly { readonly id: number; readonly pairId: number | null }[], path: string): FieldIssue[] {
  const groups = new Map<number, number[]>();
  for (const item of list) {
    if (item.pairId === null) continue;
    const ids = groups.get(item.pairId) ?? [];
    ids.push(item.id);
    groups.set(item.pairId, ids);
  }
  const out: FieldIssue[] = [];
  for (const [pairId, ids] of groups) {
    if (ids.length !== 2 || Math.min(...ids) !== pairId) out.push({ code: 'BAD_PAIR', path });
  }
  return out;
}

function decodeFixedCopy(raw: unknown, path: string, issues: Issues): FixedCopy | undefined {
  const o = readObject(raw, FIXED_FIELDS, path, issues);
  if (o === null) return undefined;
  const before = issues.list.length;
  const f = readFixedFields(o, path, issues);
  if (issues.list.length > before) return undefined;
  return { id: f.id!, title: f.title!, typeId: f.typeId!, days: f.days!, start: f.start!, end: f.end!, pairId: f.pairId! };
}

function decodeSession(raw: unknown, path: string, issues: Issues): Session | undefined {
  const o = readObject(raw, ['id', 'activityId', 'day', 'start', 'minutes', 'locked', 'manual', 'needsReadjust', 'reason'], path, issues);
  if (o === null) return undefined;
  const before = issues.list.length;
  const id = readId(o.id, join(path, 'id'), issues);
  const activityId = readId(o.activityId, join(path, 'activityId'), issues);
  const day = readDay(o.day, join(path, 'day'), issues);
  const start = readGridMinute(o.start, join(path, 'start'), issues, 'start');
  const minutes = readDuration(o.minutes, join(path, 'minutes'), issues, 15, 480);
  if (start !== undefined && minutes !== undefined && start + minutes > 1440) issues.add('OUT_OF_RANGE', join(path, 'minutes')); // I-05
  const locked = readBool(o.locked, join(path, 'locked'), issues);
  const manual = readBool(o.manual, join(path, 'manual'), issues);
  const needsReadjust = readBool(o.needsReadjust, join(path, 'needsReadjust'), issues);
  const reason = readEnum(o.reason, join(path, 'reason'), issues, REASONS);
  if (issues.list.length > before) return undefined;
  return { id: id!, activityId: activityId!, day: day!, start: start!, minutes: minutes!, locked: locked!, manual: manual!, needsReadjust: needsReadjust!, reason: reason! };
}

function decodeSuppression(raw: unknown, path: string, issues: Issues): Suppression | undefined {
  const o = readObject(raw, ['fixedId', 'day'], path, issues);
  if (o === null) return undefined;
  const before = issues.list.length;
  const fixedId = readId(o.fixedId, join(path, 'fixedId'), issues);
  const day = readDay(o.day, join(path, 'day'), issues);
  if (issues.list.length > before) return undefined;
  return { fixedId: fixedId!, day: day! };
}

function readEach<T>(
  value: unknown, path: string, issues: Issues, max: number,
  one: (item: unknown, p: string, i: Issues) => T | undefined,
): T[] | undefined {
  const list = readList(value, path, issues, 0, max);
  if (list === undefined) return undefined;
  const out: T[] = [];
  let good = true;
  list.forEach((item, idx) => {
    const v = one(item, join(path, idx), issues);
    if (v === undefined) good = false;
    else out.push(v);
  });
  return good ? out : undefined;
}

export function decodeWeek(raw: unknown): Decoded<Week> {
  const issues = new Issues();
  const o = readObject(
    raw,
    ['weekStart', 'weekStartDay', 'seed', 'accepted', 'adjustments', 'adjustmentsAtAcceptance', 'fixedCopy', 'suppressed', 'sessions', 'createdAt', 'updatedAt'],
    '',
    issues,
  );
  if (o === null) return err(issues.list);
  const weekStart = readDate(o.weekStart, 'weekStart', issues);
  const weekStartDay = readDay(o.weekStartDay, 'weekStartDay', issues);
  if (weekStart !== undefined && weekStartDay !== undefined && firstDayOfWeek(weekStart, weekStartDay as DayOfWeek) !== weekStart) {
    issues.add('WEEK_START_MISMATCH', 'weekStart');
  }
  const seed = readInt(o.seed, 'seed', issues, 0, MAX_ID);
  const accepted = readNullableStamp(o.accepted, 'accepted', issues);
  const adjustments = readInt(o.adjustments, 'adjustments', issues, 0, MAX_ADJUSTMENTS);
  const atAcceptance = o.adjustmentsAtAcceptance === null ? null : readInt(o.adjustmentsAtAcceptance, 'adjustmentsAtAcceptance', issues, 0, MAX_ADJUSTMENTS);
  if ((o.accepted === null) !== (o.adjustmentsAtAcceptance === null)) issues.add('INCONSISTENT_FIELDS', 'adjustmentsAtAcceptance'); // I-10
  const fixedCopy = readEach(o.fixedCopy, 'fixedCopy', issues, LIMITS.fixedMax, decodeFixedCopy);
  const suppressed = readEach(o.suppressed, 'suppressed', issues, LIMITS.fixedMax * 7, decodeSuppression);
  const sessions = readEach(o.sessions, 'sessions', issues, LIMITS.sessionsPerWeekMax, decodeSession);
  const createdAt = readStamp(o.createdAt, 'createdAt', issues);
  const updatedAt = readStamp(o.updatedAt, 'updatedAt', issues);
  checkStampOrder(createdAt, updatedAt, 'updatedAt', issues);

  if (fixedCopy !== undefined) {
    const seen = new Set<number>();
    fixedCopy.forEach((c, i) => {
      if (seen.has(c.id)) issues.add('DUPLICATE_ID', join(join('fixedCopy', i), 'id'));
      seen.add(c.id);
    });
    issues.list.push(...checkPairs(fixedCopy, 'fixedCopy'));
    if (suppressed !== undefined) {
      const ids = new Set(fixedCopy.map((c) => c.id));
      const pairs = new Set<string>();
      suppressed.forEach((s, i) => {
        if (!ids.has(s.fixedId)) issues.add('DANGLING_REF', join(join('suppressed', i), 'fixedId')); // I-04
        const key = `${s.fixedId}:${s.day}`;
        if (pairs.has(key)) issues.add('DUPLICATE_ID', join('suppressed', i));
        pairs.add(key);
      });
    }
  }
  if (sessions !== undefined) {
    const seen = new Set<number>();
    sessions.forEach((s, i) => {
      if (seen.has(s.id)) issues.add('DUPLICATE_ID', join(join('sessions', i), 'id'));
      seen.add(s.id);
    });
  }
  return finish(issues, () => ({
    weekStart: weekStart!, weekStartDay: weekStartDay!, seed: seed!, accepted: accepted!, adjustments: adjustments!,
    adjustmentsAtAcceptance: atAcceptance!, fixedCopy: fixedCopy!, suppressed: suppressed!, sessions: sessions!,
    createdAt: createdAt!, updatedAt: updatedAt!,
  }));
}

export function decodeChecklistItem(raw: unknown): Decoded<ChecklistItem> {
  const issues = new Issues();
  const o = readObject(raw, ['id', 'typeId', 'text', 'position', 'done', 'createdAt', 'updatedAt'], '', issues);
  if (o === null) return err(issues.list);
  const id = readId(o.id, 'id', issues);
  const typeId = readId(o.typeId, 'typeId', issues);
  const text = readText(o.text, 'text', issues, 1, LIMITS.checklistTextMax);
  const position = readInt(o.position, 'position', issues, 1, LIMITS.checklistItemsPerTypeMax);
  const done = readBool(o.done, 'done', issues);
  const createdAt = readStamp(o.createdAt, 'createdAt', issues);
  const updatedAt = readStamp(o.updatedAt, 'updatedAt', issues);
  checkStampOrder(createdAt, updatedAt, 'updatedAt', issues);
  return finish(issues, () => ({
    id: id!, typeId: typeId!, text: text!, position: position!, done: done!, createdAt: createdAt!, updatedAt: updatedAt!,
  }));
}

export function decodeTask(raw: unknown): Decoded<Task> {
  const issues = new Issues();
  const o = readObject(
    raw,
    ['id', 'title', 'date', 'typeId', 'start', 'minutes', 'position', 'done', 'doneAt', 'createdAt', 'updatedAt'],
    '',
    issues,
  );
  if (o === null) return err(issues.list);
  const id = readId(o.id, 'id', issues);
  const title = readText(o.title, 'title', issues, 1, LIMITS.taskTitleMax);
  const date = readDate(o.date, 'date', issues);
  const typeId = readNullableId(o.typeId, 'typeId', issues);
  const start = o.start === null ? null : readGridMinute(o.start, 'start', issues, 'start');
  const minutes = o.minutes === null ? null : readDuration(o.minutes, 'minutes', issues, 15, 1440);
  if ((o.start === null) !== (o.minutes === null)) issues.add('INCONSISTENT_FIELDS', 'minutes'); // RN-51 / DATA_MODEL
  if (typeof start === 'number' && typeof minutes === 'number' && start + minutes > 1440) issues.add('OUT_OF_RANGE', 'minutes');
  const position = o.position === null ? null : readInt(o.position, 'position', issues, 1, LIMITS.activeTasksMax + LIMITS.doneTasksImportMax);
  if (o.start === null && o.position === null) issues.add('BAD_POSITION', 'position'); // sem horário exige posição >= 1
  if (o.start !== null && o.position !== null) issues.add('BAD_POSITION', 'position'); // com horário: nulo
  const done = readBool(o.done, 'done', issues);
  const doneAt = readNullableStamp(o.doneAt, 'doneAt', issues);
  if (done !== undefined && (done ? o.doneAt === null : o.doneAt !== null)) issues.add('INCONSISTENT_FIELDS', 'doneAt'); // I-13
  const createdAt = readStamp(o.createdAt, 'createdAt', issues);
  const updatedAt = readStamp(o.updatedAt, 'updatedAt', issues);
  checkStampOrder(createdAt, updatedAt, 'updatedAt', issues);
  return finish(issues, () => ({
    id: id!, title: title!, date: date!, typeId: typeId!, start: start!, minutes: minutes!, position: position!,
    done: done!, doneAt: doneAt!, createdAt: createdAt!, updatedAt: updatedAt!,
  }));
}

const COUNTER_KEYS = ['type', 'fixed', 'activity', 'session', 'task', 'subroutineItem'] as const;

/** `kv/meta`: `{ counters }` com todas as chaves (nenhum dicionário vazio vale como completo). */
export function decodeMeta(raw: unknown): Decoded<{ readonly counters: Counters }> {
  const issues = new Issues();
  const o = readObject(raw, ['counters'], '', issues);
  if (o === null) return err(issues.list);
  const c = readObject(o.counters, COUNTER_KEYS, 'counters', issues);
  if (c === null) return err(issues.list);
  const v = (key: (typeof COUNTER_KEYS)[number]): number | undefined => readInt(c[key], join('counters', key), issues, 0, MAX_ID);
  const counters = { type: v('type'), fixed: v('fixed'), activity: v('activity'), session: v('session'), task: v('task'), subroutineItem: v('subroutineItem') };
  return finish(issues, () => ({ counters: counters as Counters }));
}
