// Tela 15, lembretes por tipo (T-080; RF-28, RN-81, D-47). Lê e grava `kv/settings` pelo esquema de T-018.
import { DEFAULT_REMINDER, REMINDER_INTERVALS } from '../domain/model/settings';
import type { ColorId, IconId } from '../domain/model/type-catalog';
import type { Id, ReminderInterval } from '../domain/model/types';
import { getSettings, setReminder, updateSettings } from '../persistence/repositories/settings-repository';
import { appDb } from './review';
import { loadTypes } from './routine-types';

export { REMINDER_INTERVALS };

export interface TypeReminder {
  readonly typeId: Id;
  readonly name: string;
  readonly colorId: ColorId;
  readonly iconId: IconId;
  readonly enabled: boolean;
  readonly intervalMin: ReminderInterval;
}

export interface ReminderSettings {
  readonly types: readonly TypeReminder[];
  readonly showTypeName: boolean;
}

/** `null` = não deu para ler. */
export async function loadReminderSettings(open: typeof appDb = appDb): Promise<ReminderSettings | null> {
  const types = await loadTypes(undefined, open);
  const db = await open();
  if (!types.ok || !db.ok) return null;
  const settings = await getSettings(db.value);
  if (!settings.ok) return null;
  return {
    showTypeName: settings.value.noticeText === 'withTypeName',
    types: types.value.state.types.map(({ id, name, colorId, iconId }) => {
      const { enabled, intervalMin } = settings.value.reminders.find((r) => r.typeId === id) ?? DEFAULT_REMINDER;
      return { typeId: id, name, colorId, iconId, enabled, intervalMin };
    }),
  };
}

export async function saveTypeReminder(typeId: Id, enabled: boolean, intervalMin: ReminderInterval, open: typeof appDb = appDb): Promise<boolean> {
  const db = await open();
  return db.ok && (await setReminder(db.value, { typeId, enabled, intervalMin })).ok;
}

export async function saveShowTypeName(show: boolean, open: typeof appDb = appDb): Promise<boolean> {
  const db = await open();
  return db.ok && (await updateSettings(db.value, { noticeText: show ? 'withTypeName' : 'generic' })).ok;
}
