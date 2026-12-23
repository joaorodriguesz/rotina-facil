// Lembrete de exportar (T-062; RF-24, RN-72, RN-76, D-27, D-45). Vence `exportReminderDays` dias de calendário depois da
// última exportação; sem nenhuma, depois do item mais antigo que a pessoa cadastrou. Não há como desligar, só adiar.
import type { DataError } from '../domain/model/data-error';
import { ok } from '../domain/result';
import type { Result } from '../domain/result';
import { runTransaction } from '../persistence/db';
import { STORE } from '../persistence/storage-keys';
import { systemClock, type Clock } from '../platform/clock';
import { isIos } from '../platform/device';
import { localDay } from './exchange';
import { appDb } from './review';

/** "Depois" esconde o lembrete por este número de dias. */
export const SNOOZE_DAYS = 3;

export interface ExportReminder {
  /** Dias desde a última exportação; `null` = nunca exportou. */
  readonly days: number | null;
  /** iPhone ou iPad: o aviso também explica o risco de apagamento (RN-76). */
  readonly ios: boolean;
}

export interface ReminderOptions {
  readonly clock?: Clock;
  readonly open?: typeof appDb;
  readonly ios?: boolean;
}

/** Os itens que a pessoa cadastra; os tipos iniciais não contam como dado dela. */
const USER_STORES = [STORE.fixed, STORE.activities, STORE.tasks, STORE.subroutineItems] as const;

/** `null` = não há o que lembrar agora (ou não deu para ler: o lembrete nunca atrapalha). */
export async function loadExportReminder({ clock = systemClock, open = appDb, ios = isIos() }: ReminderOptions = {}): Promise<ExportReminder | null> {
  const db = await open();
  if (!db.ok) return null;
  const read = await runTransaction(db.value, USER_STORES, 'readonly', async (tx) => {
    const settings = await tx.settings();
    if (!settings.ok) return settings;
    const device = await tx.device();
    if (!device.ok) return device;
    let oldest: number | null = null;
    for (const store of USER_STORES) {
      const items = await tx.getAll(store);
      if (!items.ok) return items;
      for (const { createdAt } of items.value) oldest = oldest === null ? createdAt : Math.min(oldest, createdAt);
    }
    return ok({ every: settings.value.exportReminderDays, device: device.value, oldest });
  });
  if (!read.ok || read.value.oldest === null) return null;
  const { every, device, oldest } = read.value;
  const since = (stamp: number): number => localDay(clock, clock.nowSeconds()) - localDay(clock, stamp);
  const elapsed = since(device.lastExportAt ?? oldest);
  if (elapsed < every) return null;
  // relógio atrasado depois do adiamento (diferença negativa) não esconde o lembrete
  const snoozed = device.exportSnoozedAt === undefined ? -1 : since(device.exportSnoozedAt);
  if (snoozed >= 0 && snoozed < SNOOZE_DAYS) return null;
  return { days: device.lastExportAt === undefined ? null : elapsed, ios };
}

export async function snoozeExportReminder({ clock = systemClock, open = appDb }: ReminderOptions = {}): Promise<Result<void, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  return runTransaction(db.value, [], 'readwrite', async (tx) => {
    const device = await tx.device();
    if (!device.ok) return device;
    const saved = await tx.putDevice({ ...device.value, exportSnoozedAt: clock.nowSeconds() });
    return saved.ok ? ok(undefined) : saved;
  });
}

/** Intervalo do lembrete em dias (`kv/settings`); `null` = não deu para ler. */
export async function loadReminderInterval({ open = appDb }: ReminderOptions = {}): Promise<number | null> {
  const db = await open();
  if (!db.ok) return null;
  const settings = await runTransaction(db.value, [], 'readonly', (tx) => tx.settings());
  return settings.ok ? settings.value.exportReminderDays : null;
}

export async function saveReminderInterval(days: number, { open = appDb }: ReminderOptions = {}): Promise<Result<void, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  // os lembretes por tipo das configurações referem-se a tipos: o store precisa estar na transação
  return runTransaction(db.value, [STORE.types], 'readwrite', async (tx) => {
    const settings = await tx.settings();
    if (!settings.ok) return settings;
    const saved = await tx.putSettings({ ...settings.value, exportReminderDays: days });
    return saved.ok ? ok(undefined) : saved;
  });
}
