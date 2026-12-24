// Decodificadores de `kv/settings` e `kv/usage` (T-018; DATA_MODEL "Domínio dos campos", I-02, I-13).
// Mesmo padrão de `entities.ts`: `unknown` entra, objeto NOVO e tipado sai, ou só caminhos e códigos (nunca valores).
import { err, ok } from '../../domain/result';
import { DEFAULT_SETTINGS, EXPORT_REMINDER_DAYS_MAX, EXPORT_REMINDER_DAYS_MIN, MIN_GAP_VALUES, NOTICE_TEXTS, REMINDERS_MAX, REMINDER_INTERVALS, USAGE_MAX } from '../../domain/model/settings';
import type { DeviceState, PersistResult, ReminderInterval, ReminderSetting, Settings, Usage } from '../../domain/model/types';
import type { ReminderMark } from '../../domain/reminders/due-reminders';
import { Issues, join, readBool, readDay, readEnum, readGridMinute, readId, readInt, readList, readObject, readStamp } from './common';
import type { Decoded } from './entities';

const SETTINGS_KEYS = ['weekStartDay', 'activeStart', 'activeEnd', 'minGap', 'exportReminderDays', 'noticeText', 'reminders'] as const;
const REMINDER_KEYS = ['typeId', 'enabled', 'intervalMin'] as const;
const USAGE_KEYS = ['phrasesTotal', 'phrasesUnderstood'] as const;

/** Número de uma lista fechada de valores (ex.: `minGap`): outro valor = `OUT_OF_RANGE`. */
function readOneOf<T extends number>(value: unknown, path: string, issues: Issues, allowed: readonly T[]): T | undefined {
  const n = readInt(value, path, issues, Math.min(...allowed), Math.max(...allowed));
  if (n === undefined) return undefined;
  const found = allowed.find((a) => a === n);
  if (found === undefined) issues.add('OUT_OF_RANGE', path);
  return found;
}

function readReminders(value: unknown, path: string, issues: Issues): readonly ReminderSetting[] | undefined {
  const list = readList(value, path, issues, 0, REMINDERS_MAX);
  if (list === undefined) return undefined;
  const out: ReminderSetting[] = [];
  const seen = new Set<number>();
  let good = true;
  list.forEach((raw, i) => {
    const p = join(path, i);
    const o = readObject(raw, REMINDER_KEYS, p, issues);
    if (o === null) {
      good = false;
      return;
    }
    const typeId = readId(o.typeId, join(p, 'typeId'), issues);
    const enabled = readBool(o.enabled, join(p, 'enabled'), issues);
    const intervalMin = readOneOf<ReminderInterval>(o.intervalMin, join(p, 'intervalMin'), issues, REMINDER_INTERVALS);
    if (typeId === undefined || enabled === undefined || intervalMin === undefined) {
      good = false;
      return;
    }
    if (seen.has(typeId)) { // RN-81: no máximo uma entrada por tipo
      issues.add('DUPLICATE_ID', join(p, 'typeId'));
      good = false;
      return;
    }
    seen.add(typeId);
    out.push({ typeId, enabled, intervalMin });
  });
  if (!good) return undefined;
  return out.sort((a, b) => a.typeId - b.typeId); // ordem canônica por typeId (ARCHITECTURE seção 8)
}

/** `kv/settings`: todas as chaves, nenhuma a mais. Registro ausente não passa por aqui (a leitura usa os padrões). */
export function decodeSettings(raw: unknown): Decoded<Settings> {
  const issues = new Issues();
  const o = readObject(raw, SETTINGS_KEYS, '', issues);
  if (o === null) return err(issues.list);
  const weekStartDay = readDay(o.weekStartDay, 'weekStartDay', issues);
  const activeStart = readGridMinute(o.activeStart, 'activeStart', issues, 'start');
  const activeEnd = readGridMinute(o.activeEnd, 'activeEnd', issues, 'end');
  if (activeStart !== undefined && activeEnd !== undefined && activeStart >= activeEnd) issues.add('BAD_WINDOWS', 'activeStart');
  const minGap = readOneOf<Settings['minGap']>(o.minGap, 'minGap', issues, MIN_GAP_VALUES);
  const exportReminderDays = readInt(o.exportReminderDays, 'exportReminderDays', issues, EXPORT_REMINDER_DAYS_MIN, EXPORT_REMINDER_DAYS_MAX);
  const noticeText = readEnum(o.noticeText, 'noticeText', issues, NOTICE_TEXTS);
  const reminders = readReminders(o.reminders, 'reminders', issues);
  if (!issues.empty) return err(issues.list);
  return ok({
    weekStartDay: weekStartDay ?? DEFAULT_SETTINGS.weekStartDay,
    activeStart: activeStart ?? DEFAULT_SETTINGS.activeStart,
    activeEnd: activeEnd ?? DEFAULT_SETTINGS.activeEnd,
    minGap: minGap ?? DEFAULT_SETTINGS.minGap,
    exportReminderDays: exportReminderDays ?? DEFAULT_SETTINGS.exportReminderDays,
    noticeText: noticeText ?? DEFAULT_SETTINGS.noticeText,
    reminders: reminders ?? [],
  });
}

/** `kv/usage`: exatamente `phrasesTotal` e `phrasesUnderstood`; `phrasesUnderstood <= phrasesTotal` (I-13). Objeto vazio é inválido. */
export function decodeUsage(raw: unknown): Decoded<Usage> {
  const issues = new Issues();
  const o = readObject(raw, USAGE_KEYS, '', issues);
  if (o === null) return err(issues.list);
  const phrasesTotal = readInt(o.phrasesTotal, 'phrasesTotal', issues, 0, USAGE_MAX);
  const phrasesUnderstood = readInt(o.phrasesUnderstood, 'phrasesUnderstood', issues, 0, USAGE_MAX);
  if (phrasesTotal !== undefined && phrasesUnderstood !== undefined && phrasesUnderstood > phrasesTotal) {
    issues.add('INCONSISTENT_FIELDS', 'phrasesUnderstood');
  }
  if (!issues.empty || phrasesTotal === undefined || phrasesUnderstood === undefined) return err(issues.list);
  return ok({ phrasesTotal, phrasesUnderstood });
}

const PERSIST_RESULTS: readonly PersistResult[] = ['granted', 'denied'];

/** Folga sobre os 10 tipos: a marca de um tipo removido só sai quando o bloco dele termina. */
const MARKS_MAX = 100;
const MARK_KEYS = ['typeId', 'blockKey', 'slot', 'firedAt', 'intervalMin', 'endsAt'] as const;

function readMarks(value: unknown, path: string, issues: Issues): readonly ReminderMark[] | undefined {
  const list = readList(value, path, issues, 0, MARKS_MAX);
  if (list === undefined) return undefined;
  const out: ReminderMark[] = [];
  list.forEach((raw, i) => {
    const p = join(path, i);
    const dismissed = typeof raw === 'object' && raw !== null && Object.hasOwn(raw, 'dismissed');
    const o = readObject(raw, dismissed ? [...MARK_KEYS, 'dismissed'] : MARK_KEYS, p, issues);
    if (o === null) return;
    const typeId = readId(o.typeId, join(p, 'typeId'), issues);
    // minutos de parede desde 1970 do início do bloco, como texto
    const blockKey = typeof o.blockKey === 'string' && /^-?\d{1,10}$/.test(o.blockKey) ? o.blockKey : undefined;
    if (blockKey === undefined) issues.add('OUT_OF_RANGE', join(p, 'blockKey'));
    const slot = readInt(o.slot, join(p, 'slot'), issues, 0, Number.MAX_SAFE_INTEGER);
    const firedAt = readStamp(o.firedAt, join(p, 'firedAt'), issues);
    const intervalMin = readOneOf<ReminderInterval>(o.intervalMin, join(p, 'intervalMin'), issues, REMINDER_INTERVALS);
    const endsAt = readInt(o.endsAt, join(p, 'endsAt'), issues, 0, Number.MAX_SAFE_INTEGER);
    if (dismissed && o.dismissed !== true) issues.add('OUT_OF_RANGE', join(p, 'dismissed'));
    if (typeId === undefined || blockKey === undefined || slot === undefined || firedAt === undefined || intervalMin === undefined || endsAt === undefined) return;
    out.push({ typeId, blockKey, slot, firedAt, intervalMin, endsAt, ...(dismissed ? { dismissed: true as const } : {}) });
  });
  return out;
}

/** `kv/reminders` (T-078): último aviso de subrotina por tipo. Fora de `kv/device`, que a versão anterior do app lê. */
export function decodeReminderMarks(raw: unknown): Decoded<readonly ReminderMark[]> {
  const issues = new Issues();
  const marks = readMarks(raw, 'marks', issues);
  return marks === undefined || issues.list.length > 0 ? err(issues.list) : ok(marks);
}

/** `kv/device` (T-044): `persist` é opcional; tarefas seguintes acrescentam as próprias chaves aqui. */
export function decodeDevice(raw: unknown): Decoded<DeviceState> {
  const issues = new Issues();
  const keys = typeof raw === 'object' && raw !== null ? ['persist', 'cleanup', 'lastExportAt', 'exportSnoozedAt'].filter((k) => Object.hasOwn(raw, k)) : [];
  const o = readObject(raw, keys, '', issues);
  if (o === null) return err(issues.list);
  const persist = keys.includes('persist') ? readEnum(o.persist, 'persist', issues, PERSIST_RESULTS) : undefined;
  const lastExportAt = keys.includes('lastExportAt') ? readStamp(o.lastExportAt, 'lastExportAt', issues) : undefined;
  const exportSnoozedAt = keys.includes('exportSnoozedAt') ? readStamp(o.exportSnoozedAt, 'exportSnoozedAt', issues) : undefined;
  let cleanup: DeviceState['cleanup'];
  if (keys.includes('cleanup')) {
    const c = readObject(o.cleanup, ['at', 'doneUpTo'], 'cleanup', issues);
    if (c !== null) {
      const at = readStamp(c.at, 'cleanup.at', issues);
      const doneUpTo = readStamp(c.doneUpTo, 'cleanup.doneUpTo', issues);
      if (at !== undefined && doneUpTo !== undefined) cleanup = { at, doneUpTo };
    }
  }
  if (issues.list.length > 0) return err(issues.list);
  return ok({
    ...(persist === undefined ? {} : { persist }),
    ...(cleanup === undefined ? {} : { cleanup }),
    ...(lastExportAt === undefined ? {} : { lastExportAt }),
    ...(exportSnoozedAt === undefined ? {} : { exportSnoozedAt }),
  });
}
