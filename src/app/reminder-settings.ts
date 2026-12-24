// Tela 15, lembretes por tipo (T-080; RF-28, RN-81, D-47). Lê e grava `kv/settings` pelo esquema de T-018.
import { DEFAULT_REMINDER, MIN_GAP_VALUES, REMINDER_INTERVALS } from '../domain/model/settings';
import type { ColorId, IconId } from '../domain/model/type-catalog';
import type { Id, ReminderInterval, Settings } from '../domain/model/types';
import { getSettings, setReminder, updateSettings } from '../persistence/repositories/settings-repository';
import { appDb } from './review';
import { loadTypes } from './routine-types';

export { MIN_GAP_VALUES, REMINDER_INTERVALS };

/** Dia e semana (RF-21): muda só a validação; nenhum item é movido. */
export type DaySettings = Pick<Settings, 'activeStart' | 'activeEnd' | 'minGap' | 'weekStartDay'>;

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
  readonly day: DaySettings;
}

/** `null` = não deu para ler. */
export async function loadReminderSettings(open: typeof appDb = appDb): Promise<ReminderSettings | null> {
  const types = await loadTypes(undefined, open);
  const db = await open();
  if (!types.ok || !db.ok) return null;
  const settings = await getSettings(db.value);
  if (!settings.ok) return null;
  const { activeStart, activeEnd, minGap, weekStartDay } = settings.value;
  return {
    day: { activeStart, activeEnd, minGap, weekStartDay },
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

export async function saveDaySettings(patch: Partial<DaySettings>, open: typeof appDb = appDb): Promise<boolean> {
  const db = await open();
  return db.ok && (await updateSettings(db.value, patch)).ok;
}
