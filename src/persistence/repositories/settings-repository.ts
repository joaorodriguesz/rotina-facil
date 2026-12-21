// Repositório de `kv/settings` (T-018; DATA_MODEL "Configurações"; RN-06, RN-07, RN-81, D-47). Só o esquema: as telas (T-080, T-081)
// e a exportação (T-054) o usam sem alterá-lo. Cada operação é UMA transação (I-01); valor inválido é recusado e nada muda.
import { REMINDERS_MAX } from '../../domain/model/settings';
import type { ReminderSetting, Settings } from '../../domain/model/types';
import type { DataError } from '../../domain/model/data-error';
import type { Id } from '../../domain/model/types';
import { err, ok } from '../../domain/result';
import type { Result } from '../../domain/result';
import { runTransaction } from '../db';
import { STORE } from '../storage-keys';
import type { DataDb } from '../db';

/** Configurações gravadas ou os padrões (DEFAULT_SETTINGS) quando nada foi gravado. */
export function getSettings(db: DataDb): Promise<Result<Settings, DataError>> {
  return runTransaction(db, [], 'readonly', (tx) => tx.settings());
}

/** Substitui as configurações inteiras (conjunto completo de chaves). */
export function saveSettings(db: DataDb, settings: Settings): Promise<Result<Settings, DataError>> {
  return runTransaction(db, ['types'], 'readwrite', (tx) => tx.putSettings(settings));
}

/** Muda só os campos informados, lendo e gravando na mesma transação. */
export function updateSettings(db: DataDb, patch: Partial<Settings>): Promise<Result<Settings, DataError>> {
  return runTransaction(db, ['types'], 'readwrite', async (tx) => {
    const current = await tx.settings();
    if (!current.ok) return current;
    return tx.putSettings({ ...current.value, ...patch });
  });
}

/** Liga, desliga ou muda o intervalo do lembrete de um tipo (no máximo uma entrada por tipo, RN-81). */
export function setReminder(db: DataDb, reminder: ReminderSetting): Promise<Result<Settings, DataError>> {
  return runTransaction(db, ['types'], 'readwrite', async (tx) => {
    const current = await tx.settings();
    if (!current.ok) return current;
    const others = current.value.reminders.filter((r) => r.typeId !== reminder.typeId);
    if (others.length + 1 > REMINDERS_MAX) return err({ code: 'LIMIT_REACHED', store: STORE.kv, details: { max: REMINDERS_MAX } });
    return tx.putSettings({ ...current.value, reminders: [...others, reminder] });
  });
}

/** Remove a entrada do tipo (volta ao padrão: ligado, 30 min). Sem entrada é sucesso sem mudança. */
export function clearReminder(db: DataDb, typeId: Id): Promise<Result<Settings, DataError>> {
  return runTransaction(db, ['types'], 'readwrite', async (tx) => {
    const current = await tx.settings();
    if (!current.ok) return current;
    if (!current.value.reminders.some((r) => r.typeId === typeId)) return ok(current.value);
    return tx.putSettings({ ...current.value, reminders: current.value.reminders.filter((r) => r.typeId !== typeId) });
  });
}
