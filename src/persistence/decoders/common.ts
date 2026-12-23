// Leitores de campo dos decodificadores (T-017; DATA_MODEL "Convenções" e "Domínio dos campos").
// É o único código de campo: valida gravação, leitura do banco e (T-055) importação. Constrói objetos NOVOS campo a campo
// (nunca spread nem `Object.assign` do valor lido) e só devolve caminhos e códigos, nunca o valor (pode ser dado pessoal).
import type { DayOfWeek } from '../../domain/time/calendar';
import { isDayOfWeek } from '../../domain/time/calendar';
import { checkGridTime, GRID_MINUTES } from '../../domain/time/grid';
import { textProblem } from '../../domain/text';
import type { FieldIssue, FieldIssueCode } from '../../domain/model/data-error';
import { isStoredDate, MAX_ID, MAX_STAMP, MIN_STAMP } from '../../domain/model/stored-ranges';
import type { TimeWindow } from '../../domain/model/types';

export class Issues {
  readonly list: FieldIssue[] = [];

  add(code: FieldIssueCode, path: string): void {
    this.list.push({ code, path });
  }

  get empty(): boolean {
    return this.list.length === 0;
  }
}

export function join(path: string, key: string | number): string {
  if (typeof key === 'number') return `${path}[${key}]`;
  return path === '' ? key : `${path}.${key}`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Objeto com o conjunto EXATO de chaves (lista de permissão): chave desconhecida = `UNKNOWN_KEY`, faltante = `MISSING_KEY`.
 * Devolve `null` (com o problema registrado) se não for objeto simples ou se as chaves não conferirem.
 */
export function readObject(raw: unknown, keys: readonly string[], path: string, issues: Issues): Record<string, unknown> | null {
  if (!isPlainObject(raw)) {
    issues.add('WRONG_TYPE', path);
    return null;
  }
  let ok = true;
  // SEC-14: o nome da chave desconhecida vem do dado; o caminho é o do objeto, uma vez só.
  if (Object.keys(raw).some((key) => !keys.includes(key))) {
    issues.add('UNKNOWN_KEY', path);
    ok = false;
  }
  for (const key of keys) {
    if (!Object.hasOwn(raw, key)) {
      issues.add('MISSING_KEY', join(path, key));
      ok = false;
    }
  }
  return ok ? raw : null;
}

/** Inteiro em notação comum (sem fração, sem `-0`, seguro) em `min..max`. */
export function readInt(value: unknown, path: string, issues: Issues, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || Object.is(value, -0)) {
    issues.add('WRONG_TYPE', path);
    return undefined;
  }
  if (value < min || value > max) {
    issues.add('OUT_OF_RANGE', path);
    return undefined;
  }
  return value;
}

export function readId(value: unknown, path: string, issues: Issues): number | undefined {
  return readInt(value, path, issues, 1, MAX_ID);
}

export function readNullableId(value: unknown, path: string, issues: Issues): number | null | undefined {
  return value === null ? null : readId(value, path, issues);
}

/** Carimbo: segundos desde 1970 UTC entre 2000-01-01 e 2100-01-01. */
export function readStamp(value: unknown, path: string, issues: Issues): number | undefined {
  return readInt(value, path, issues, MIN_STAMP, MAX_STAMP);
}

export function readNullableStamp(value: unknown, path: string, issues: Issues): number | null | undefined {
  return value === null ? null : readStamp(value, path, issues);
}

export function readBool(value: unknown, path: string, issues: Issues): boolean | undefined {
  if (typeof value !== 'boolean') {
    issues.add('WRONG_TYPE', path);
    return undefined;
  }
  return value;
}

/** Texto NFC, aparado, sem caracteres proibidos, comprimento em pontos de código `min..max`. */
export function readText(value: unknown, path: string, issues: Issues, min: number, max: number): string | undefined {
  if (typeof value !== 'string') {
    issues.add('WRONG_TYPE', path);
    return undefined;
  }
  const problem = textProblem(value, min, max);
  if (problem !== null) {
    issues.add(problem, path);
    return undefined;
  }
  return value;
}

export function readEnum<T extends string>(value: unknown, path: string, issues: Issues, allowed: readonly T[]): T | undefined {
  if (typeof value !== 'string') {
    issues.add('WRONG_TYPE', path);
    return undefined;
  }
  const found = allowed.find((a) => a === value);
  if (found === undefined) {
    issues.add('INVALID_ENUM', path);
    return undefined;
  }
  return found;
}

/** Data `AAAA-MM-DD` real, com ano 2000..2100 nos dados gravados. */
export function readDate(value: unknown, path: string, issues: Issues): string | undefined {
  if (typeof value !== 'string') {
    issues.add('WRONG_TYPE', path);
    return undefined;
  }
  if (!isStoredDate(value)) {
    issues.add('INVALID_DATE', path);
    return undefined;
  }
  return value;
}

/** Horário na grade de 15 min: início 0..1425, fim 15..1440. */
export function readGridMinute(value: unknown, path: string, issues: Issues, role: 'start' | 'end'): number | undefined {
  if (typeof value !== 'number' || Object.is(value, -0)) {
    issues.add('WRONG_TYPE', path);
    return undefined;
  }
  const checked = checkGridTime(value, role);
  if (!checked.ok) {
    issues.add(checked.error === 'NOT_INTEGER' ? 'WRONG_TYPE' : checked.error, path);
    return undefined;
  }
  return checked.value;
}

/** Duração em minutos: múltiplo de 15 em `min..max`. */
export function readDuration(value: unknown, path: string, issues: Issues, min: number, max: number): number | undefined {
  const n = readInt(value, path, issues, min, max);
  if (n === undefined) return undefined;
  if (n % GRID_MINUTES !== 0) {
    issues.add('NOT_IN_GRID', path);
    return undefined;
  }
  return n;
}

/** Janela `{start,end}` com início < fim na grade. */
export function readWindow(value: unknown, path: string, issues: Issues): TimeWindow | undefined {
  const o = readObject(value, ['start', 'end'], path, issues);
  if (o === null) return undefined;
  const start = readGridMinute(o.start, join(path, 'start'), issues, 'start');
  const end = readGridMinute(o.end, join(path, 'end'), issues, 'end');
  if (start === undefined || end === undefined) return undefined;
  if (start >= end) {
    issues.add('BAD_WINDOWS', path);
    return undefined;
  }
  return { start, end };
}

/** Lista de `min..max` itens; devolve `undefined` se não for lista ou passar do máximo. */
export function readList(value: unknown, path: string, issues: Issues, min: number, max: number): readonly unknown[] | undefined {
  if (!Array.isArray(value)) {
    issues.add('WRONG_TYPE', path);
    return undefined;
  }
  if (value.length < min || value.length > max) {
    issues.add('OUT_OF_RANGE', path);
    return undefined;
  }
  for (let i = 0; i < value.length; i += 1) {
    if (!(i in value)) { // M2: array esparso (buraco) não é lista válida
      issues.add('WRONG_TYPE', join(path, i));
      return undefined;
    }
  }
  return value as readonly unknown[];
}

/** Dias 0..6, crescentes e sem repetição, `1..7` itens. */
export function readDays(value: unknown, path: string, issues: Issues): readonly DayOfWeek[] | undefined {
  const list = readList(value, path, issues, 1, 7);
  if (list === undefined) return undefined;
  const out: DayOfWeek[] = [];
  let ok = true;
  list.forEach((d, i) => {
    if (!isDayOfWeek(d)) {
      issues.add(typeof d === 'number' ? 'OUT_OF_RANGE' : 'WRONG_TYPE', join(path, i));
      ok = false;
      return;
    }
    const prev = out[out.length - 1];
    if (prev !== undefined && d <= prev) {
      issues.add('OUT_OF_RANGE', join(path, i));
      ok = false;
      return;
    }
    out.push(d);
  });
  return ok ? out : undefined;
}

export function readDay(value: unknown, path: string, issues: Issues): DayOfWeek | undefined {
  if (!isDayOfWeek(value)) {
    issues.add(typeof value === 'number' ? 'OUT_OF_RANGE' : 'WRONG_TYPE', path);
    return undefined;
  }
  return value;
}

/** `createdAt <= updatedAt` (I-13). */
export function checkStampOrder(createdAt: number | undefined, updatedAt: number | undefined, path: string, issues: Issues): void {
  if (createdAt !== undefined && updatedAt !== undefined && createdAt > updatedAt) issues.add('INCONSISTENT_FIELDS', path);
}
