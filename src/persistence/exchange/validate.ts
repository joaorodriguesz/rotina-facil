// Validador do arquivo de importação (T-055; DATA_MODEL "Regras de validação"; ARCHITECTURE seção 9; SEC-08..11, SEC-14; D-68).
// Puro: não toca o banco, então arquivo inválido não altera nada. Lista de permissão e tudo-ou-nada: ou sai um `AppState`
// inteiro, feito de objetos NOVOS pelos decodificadores de T-017 (SEC-07), ou saem só códigos e caminhos.
// Ordem: tamanho, JSON, árvore, formato e versão, migração em memória, esquema, integridade.
import type { FieldIssue } from '../../domain/model/data-error';
import { EXPORT_FORMAT, EXPORT_SCHEMA_VERSION, headerProblems, importSizeAllowed } from '../../domain/model/export-format';
import type { ExportHeader } from '../../domain/model/export-format';
import { IMPORT_ERRORS_MAX } from '../../domain/model/import-error';
import type { ImportError, ImportErrorCode, ImportWarnings } from '../../domain/model/import-error';
import type { AppState } from '../../domain/model/types';
import { LIMITS } from '../../domain/limits';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { countImportWarnings } from '../../domain/rules/import-warnings';
import { typeNameKey } from '../../domain/rules/routine-types';
import {
  checkPairs, decodeActivity, decodeChecklistItem, decodeFixedItem, decodeMeta, decodeRoutineType, decodeSettings,
  decodeTask, decodeUsage, decodeWeek,
} from '../decoders';
import type { Decoded } from '../decoders';
import { Issues, join, readObject } from '../decoders/common';

/** O formato usa 8 níveis: raiz, `data`, `weeks`, semana, `fixedCopy`, cópia, `days`, dia. */
const MAX_DEPTH = 8;
/** Folga: os limites de quantidade impedem que um arquivo legítimo do próprio app chegue a este total. */
const MAX_NODES = 2_000_000;
const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

export interface BackupV1 {
  /** Versão do arquivo, antes da migração. */
  readonly schemaVersion: number;
  readonly exportedAt: string;
  readonly appVersion: string;
  readonly state: AppState;
}

export interface Validated {
  readonly backup: BackupV1;
  readonly warnings: ImportWarnings;
}

type Outcome<T> = Result<T, readonly ImportError[]>;

/** Lista de erros com teto (M15). */
class Errors {
  readonly list: ImportError[] = [];

  add(code: ImportErrorCode, path: string): void {
    if (!this.full) this.list.push({ code, path });
  }

  /** Problemas de um decodificador, com o caminho do registro na frente. */
  take(issues: readonly FieldIssue[], at: string): void {
    for (const issue of issues) this.add(issue.code, issue.path === '' ? at : at === '' ? issue.path : join(at, issue.path));
  }

  get full(): boolean {
    return this.list.length >= IMPORT_ERRORS_MAX;
  }

  get empty(): boolean {
    return this.list.length === 0;
  }
}

const fail = (code: ImportErrorCode, path = ''): Outcome<never> => err([{ code, path }]);

/** Percurso sem recursão (SEC-08): profundidade, total de valores e chaves proibidas em qualquer nível. */
function treeProblem(root: unknown): ImportErrorCode | null {
  const stack: { readonly value: unknown; readonly depth: number }[] = [{ value: root, depth: 1 }];
  let nodes = 1;
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    const { value, depth } = next;
    if (typeof value !== 'object' || value === null) continue;
    const isList = Array.isArray(value);
    const keys = Object.keys(value);
    nodes += keys.length;
    if (nodes > MAX_NODES) return 'TOO_MANY_NODES';
    if (keys.length > 0 && depth >= MAX_DEPTH) return 'TOO_DEEP';
    for (const key of keys) {
      if (!isList && FORBIDDEN_KEYS.has(key)) return 'FORBIDDEN_KEY';
      stack.push({ value: (value as Record<string, unknown>)[key], depth: depth + 1 });
    }
  }
  return null;
}

/** Árvore, `format` e `schemaVersion`, antes de qualquer outro campo. */
export function parseEnvelope(raw: unknown): Outcome<{ readonly schemaVersion: number; readonly raw: unknown }> {
  const tree = treeProblem(raw);
  if (tree !== null) return fail(tree);
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return fail('BAD_FORMAT');
  const o = raw as Record<string, unknown>;
  if (!Object.hasOwn(o, 'format') || o.format !== EXPORT_FORMAT) return fail('BAD_FORMAT', 'format');
  const version = Object.hasOwn(o, 'schemaVersion') ? o.schemaVersion : undefined;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > EXPORT_SCHEMA_VERSION) {
    return fail('UNSUPPORTED_VERSION', 'schemaVersion');
  }
  return ok({ schemaVersion: version, raw });
}

/** Etapas `n -> n+1` sobre dado ainda não validado (só `Object.hasOwn`, objetos novos). A v1 é a primeira: nenhuma etapa. */
const MIGRATIONS: ReadonlyMap<number, (raw: unknown) => unknown> = new Map();

export function migrateBackup(raw: unknown, fromVersion: number): Outcome<unknown> {
  let current = raw;
  for (let version = fromVersion; version < EXPORT_SCHEMA_VERSION; version += 1) {
    const step = MIGRATIONS.get(version);
    if (step === undefined) return fail('UNSUPPORTED_VERSION', 'schemaVersion');
    current = step(current);
  }
  return ok(current);
}

/** Decodifica cada item; para no teto de erros. `max` = limite de quantidade (I-07). */
function readEntities<T>(value: unknown, path: string, errors: Errors, decode: (raw: unknown) => Decoded<T>, max = Infinity): T[] {
  const out: T[] = [];
  if (!Array.isArray(value)) {
    errors.add('WRONG_TYPE', path);
    return out;
  }
  if (value.length > max) {
    errors.add('LIMIT_EXCEEDED', path);
    return out;
  }
  for (let i = 0; i < value.length && !errors.full; i += 1) {
    const decoded = decode(value[i]);
    if (decoded.ok) out.push(decoded.value);
    else errors.take(decoded.error, join(path, i));
  }
  return out;
}

function readOne<T>(value: unknown, path: string, errors: Errors, decode: (raw: unknown) => Decoded<T>): T | undefined {
  const decoded = decode(value);
  if (decoded.ok) return decoded.value;
  errors.take(decoded.error, path);
  return undefined;
}

const DATA_KEYS = ['types', 'fixed', 'activities', 'weeks', 'tasks', 'subroutine', 'settings', 'usage', 'meta'] as const;

/** Forma de cada registro; `null` se algo falhou. */
function readState(data: unknown, errors: Errors): AppState | null {
  const shape = new Issues();
  const d = readObject(data, DATA_KEYS, 'data', shape);
  if (d === null) {
    errors.take(shape.list, '');
    return null;
  }
  const types = readEntities(d.types, 'data.types', errors, decodeRoutineType, LIMITS.typesMax);
  const fixed = readEntities(d.fixed, 'data.fixed', errors, decodeFixedItem, LIMITS.fixedMax);
  const activities = readEntities(d.activities, 'data.activities', errors, decodeActivity); // arquivadas não têm limite
  const weeks = readEntities(d.weeks, 'data.weeks', errors, decodeWeek, LIMITS.weeksMax);
  const tasks = readEntities(d.tasks, 'data.tasks', errors, decodeTask); // concluídas não têm limite (o app não limita)
  const subroutine = readObject(d.subroutine, ['items'], 'data.subroutine', shape);
  const subroutineItems = subroutine === null ? [] : readEntities(
    subroutine.items, 'data.subroutine.items', errors, decodeChecklistItem, LIMITS.typesMax * LIMITS.checklistItemsPerTypeMax,
  );
  errors.take(shape.list, '');
  const settings = readOne(d.settings, 'data.settings', errors, decodeSettings);
  const usage = readOne(d.usage, 'data.usage', errors, decodeUsage);
  const meta = readOne(d.meta, 'data.meta', errors, decodeMeta);
  if (!errors.empty || settings === undefined || usage === undefined || meta === undefined) return null;
  return { types, fixed, activities, weeks, tasks, subroutineItems, settings, usage, counters: meta.counters };
}

/** Invariantes duras entre registros (I-02, I-03, I-06..I-09, I-12, I-13). Sobreposição não entra (I-05c). */
function checkIntegrity(state: AppState, errors: Errors): void {
  const { types, fixed, activities, weeks, tasks, subroutineItems, settings, counters } = state;

  const ids = (list: readonly { readonly id: number }[], path: string, counter: number, seen = new Set<number>()): Set<number> => {
    list.forEach((record, i) => {
      if (seen.has(record.id)) errors.add('DUPLICATE_ID', `${path}[${i}].id`);
      if (record.id > counter) errors.add('COUNTER_BEHIND', `${path}[${i}].id`);
      seen.add(record.id);
    });
    return seen;
  };
  const typeIds = ids(types, 'data.types', counters.type);
  ids(fixed, 'data.fixed', counters.fixed);
  const activityIds = ids(activities, 'data.activities', counters.activity);
  ids(tasks, 'data.tasks', counters.task);
  ids(subroutineItems, 'data.subroutine.items', counters.subroutineItem);

  const refType = (typeId: number | null, path: string): void => {
    if (typeId !== null && !typeIds.has(typeId)) errors.add('DANGLING_REF', path);
  };
  fixed.forEach((f, i) => refType(f.typeId, `data.fixed[${i}].typeId`));
  activities.forEach((a, i) => refType(a.typeId, `data.activities[${i}].typeId`));
  tasks.forEach((t, i) => refType(t.typeId, `data.tasks[${i}].typeId`));
  subroutineItems.forEach((s, i) => refType(s.typeId, `data.subroutine.items[${i}].typeId`));
  settings.reminders.forEach((r, i) => refType(r.typeId, `data.settings.reminders[${i}].typeId`));

  const weekStarts = new Set<string>();
  const sessionIds = new Set<number>(); // globais entre semanas
  weeks.forEach((week, w) => {
    const at = `data.weeks[${w}]`;
    if (weekStarts.has(week.weekStart)) errors.add('DUPLICATE_ID', `${at}.weekStart`);
    weekStarts.add(week.weekStart);
    ids(week.sessions, `${at}.sessions`, counters.session, sessionIds);
    week.sessions.forEach((s, i) => {
      if (!activityIds.has(s.activityId)) errors.add('DANGLING_REF', `${at}.sessions[${i}].activityId`);
    });
    week.fixedCopy.forEach((c, i) => {
      refType(c.typeId, `${at}.fixedCopy[${i}].typeId`);
      if (c.id > counters.fixed) errors.add('COUNTER_BEHIND', `${at}.fixedCopy[${i}].id`);
    });
  });

  const names = new Set<string>();
  types.forEach((t, i) => {
    const key = typeNameKey(t.name);
    if (names.has(key)) errors.add('DUPLICATE_NAME', `data.types[${i}].name`);
    names.add(key);
  });
  if (types.filter((t) => t.isDefault).length !== 1) errors.add('DEFAULT_TYPE_INVALID', 'data.types');

  if (activities.filter((a) => !a.archived).length > LIMITS.activitiesMax) errors.add('LIMIT_EXCEEDED', 'data.activities');
  if (tasks.filter((t) => !t.done).length > LIMITS.activeTasksMax) errors.add('LIMIT_EXCEEDED', 'data.tasks');

  // I-08: tarefas aceitam lacunas, mas não posição repetida no dia; itens da subrotina são 1..n por tipo.
  const taken = new Set<string>();
  tasks.forEach((t, i) => {
    if (t.position === null) return;
    const key = `${t.date}:${t.position}`;
    if (taken.has(key)) errors.add('BAD_POSITION', `data.tasks[${i}].position`);
    taken.add(key);
  });
  const perType = new Map<number, number>();
  for (const item of subroutineItems) perType.set(item.typeId, (perType.get(item.typeId) ?? 0) + 1);
  if ([...perType.values()].some((n) => n > LIMITS.checklistItemsPerTypeMax)) errors.add('LIMIT_EXCEEDED', 'data.subroutine.items');
  const positions = new Set<string>();
  subroutineItems.forEach((s, i) => {
    const key = `${s.typeId}:${s.position}`;
    // sem repetição e nenhuma acima da quantidade do tipo = exatamente 1..n
    if (positions.has(key) || s.position > perType.get(s.typeId)!) errors.add('BAD_POSITION', `data.subroutine.items[${i}].position`);
    positions.add(key);
  });

  errors.take(checkPairs(fixed, 'data.fixed'), '');
}

/** Esquema atual (depois da migração). Repete a conferência da árvore para valer também a quem chamar direto; o limite de
 * tamanho é só de `validateBackupText`. */
export function validate(raw: unknown): Outcome<Validated> {
  const tree = treeProblem(raw);
  if (tree !== null) return fail(tree);
  const shape = new Issues();
  const o = readObject(raw, ['format', 'schemaVersion', 'exportedAt', 'appVersion', 'data'], '', shape);
  const errors = new Errors();
  if (o === null) {
    errors.take(shape.list, '');
    return err(errors.list);
  }
  if (o.format !== EXPORT_FORMAT) errors.add('BAD_FORMAT', 'format');
  if (o.schemaVersion !== EXPORT_SCHEMA_VERSION) errors.add('UNSUPPORTED_VERSION', 'schemaVersion');
  const header: ExportHeader = {
    exportedAt: typeof o.exportedAt === 'string' ? o.exportedAt : '',
    appVersion: typeof o.appVersion === 'string' ? o.appVersion : '',
  };
  for (const key of headerProblems(header)) {
    errors.add(typeof o[key] !== 'string' ? 'WRONG_TYPE' : key === 'exportedAt' ? 'INVALID_DATE' : 'OUT_OF_RANGE', key);
  }
  const state = readState(o.data, errors);
  if (state !== null) checkIntegrity(state, errors);
  if (state === null || !errors.empty) return err(errors.list);
  return ok({ backup: { schemaVersion: EXPORT_SCHEMA_VERSION, ...header, state }, warnings: countImportWarnings(state) });
}

/**
 * Entrada única para o texto de um arquivo. Quem lê o arquivo confere `importSizeAllowed(File.size)` ANTES de ler; aqui o
 * limite vale de novo sobre os bytes UTF-8 do texto.
 */
export function validateBackupText(text: string): Outcome<Validated> {
  // cada unidade UTF-16 ocupa ao menos 1 byte: o primeiro teste evita codificar um texto enorme
  if (!importSizeAllowed(text.length) || !importSizeAllowed(new TextEncoder().encode(text).length)) return fail('FILE_TOO_LARGE');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('NOT_JSON'); // a mensagem do navegador cita o conteúdo: não sai daqui
  }
  const envelope = parseEnvelope(raw);
  if (!envelope.ok) return envelope;
  const migrated = migrateBackup(envelope.value.raw, envelope.value.schemaVersion);
  if (!migrated.ok) return migrated;
  const valid = validate(migrated.value);
  if (!valid.ok) return valid;
  return ok({ ...valid.value, backup: { ...valid.value.backup, schemaVersion: envelope.value.schemaVersion } });
}
