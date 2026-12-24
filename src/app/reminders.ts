// Driver dos lembretes da subrotina (T-078; RF-27, RN-80..82, NFR-19): junta o relógio, os blocos de ontem e de hoje,
// as listas e as marcas, e aplica a política pura de `domain/reminders`. Só a aba escritora grava as marcas em
// `kv/device.reminderState`; a somente leitura mostra a faixa sem gravar. Sem notificação do sistema nem permissão.
import { dueReminders, type ReminderBlock, type ReminderMark } from '../domain/reminders/due-reminders';
import type { Id } from '../domain/model/types';
import { ok } from '../domain/result';
import { addDays, type DateStr } from '../domain/time/calendar';
import { runTransaction, type DataDb } from '../persistence/db';
import { listAllActivities } from '../persistence/repositories/activities-repository';
import { getSettings } from '../persistence/repositories/settings-repository';
import { loadTypesState } from '../persistence/repositories/types-repository';
import { systemClock, type Clock } from '../platform/clock';
import { appDb } from './review';
import { claimWriterRole } from './storage-status';
import { createStore, type Store } from './store';
import type { UseCase } from './use-case';
import { loadWeekContext } from './usecases/saved-week-use-cases';
import { loadSubroutine } from './usecases/subroutine-use-cases';
import { weekBlocks } from './week-view';

export interface ReminderCard {
  /** Identifica o aviso deste intervalo: fechar vale até o seguinte. */
  readonly key: string;
  readonly typeId: Id;
  readonly typeName: string;
  /** Textos dos itens não feitos, na ordem da pessoa. */
  readonly pending: readonly string[];
  readonly dismissed: boolean;
}

export interface ReminderOptions {
  readonly clock?: Clock;
  readonly open?: typeof appDb;
  readonly isWriter?: () => Promise<boolean>;
}

export interface ReminderDriver {
  /** Estado: os lembretes ativos agora. A marca `editing` segura a faixa enquanto há formulário em edição. */
  readonly store: Store<readonly ReminderCard[]>;
  refresh(): Promise<unknown>;
  dismiss(keys: readonly string[]): Promise<unknown>;
}

/** Fixos (sem os suprimidos) e sessões de ontem e de hoje; ontem pode ser da semana anterior. */
async function recentBlocks(db: DataDb, clock: Clock, today: DateStr): Promise<readonly ReminderBlock[]> {
  const activities = await listAllActivities(db);
  if (!activities.ok) return [];
  const yesterday = addDays(today, -1) ?? today;
  const out: ReminderBlock[] = [];
  let weekStart: DateStr | null = null;
  for (const date of [today, yesterday]) {
    if (weekStart !== null && date >= weekStart) continue; // já veio na semana de hoje
    const { state: week } = await loadWeekContext({ db, clock }, date);
    weekStart = week.weekStart;
    const blocks = weekBlocks({
      weekStartDay: week.weekStartDay,
      fixed: week.fixed,
      suppressed: week.record?.suppressed ?? [],
      sessions: week.plan.sessions,
      activities: activities.value,
    });
    for (const b of blocks) {
      const day = addDays(week.weekStart, b.column)!;
      if (b.typeId !== null && (day === today || day === yesterday)) {
        out.push({ date: day, typeId: b.typeId, start: b.start, end: b.end, continued: b.continued !== null });
      }
    }
  }
  return out;
}

async function readMarks(db: DataDb): Promise<readonly ReminderMark[]> {
  const device = await runTransaction(db, [], 'readonly', (tx) => tx.device());
  return device.ok ? (device.value.reminderState ?? []) : [];
}

function writeMarks(db: DataDb, marks: readonly ReminderMark[]) {
  return runTransaction(db, [], 'readwrite', async (tx) => {
    const device = await tx.device();
    if (!device.ok) return device; // registro ilegível fica como está
    const saved = await tx.putDevice({ ...device.value, reminderState: marks });
    return saved.ok ? ok(undefined) : saved;
  });
}

export function createReminderDriver({ clock = systemClock, open = appDb, isWriter = claimWriterRole }: ReminderOptions = {}): ReminderDriver {
  const store = createStore<readonly ReminderCard[]>([]);
  // fechados nesta página: é o que vale na aba somente leitura, que não grava
  const closed = new Set<string>();
  const keyOf = (m: ReminderMark): string => `${m.typeId}:${m.blockKey}:${m.slot}`;

  async function evaluate(): Promise<readonly ReminderCard[]> {
    const db = await open();
    if (!db.ok) return [];
    const items = await loadSubroutine(db.value);
    // sem pendente não há o que avisar: nem lê a semana
    if (!items.ok || !items.value.some((i) => !i.done)) return [];
    const settings = await getSettings(db.value);
    const types = await loadTypesState(db.value);
    if (!settings.ok || !types.ok) return [];
    const { date, minute } = clock.localNow();
    const marks = await readMarks(db.value);
    const outcome = dueReminders({
      now: { date, minute, seconds: clock.nowSeconds() },
      blocks: await recentBlocks(db.value, clock, date),
      items: items.value,
      settings: settings.value.reminders,
      marks,
    });
    if (JSON.stringify(outcome.marks) !== JSON.stringify(marks) && (await isWriter())) await writeMarks(db.value, outcome.marks);
    return outcome.reminders.map(({ typeId, pending }) => {
      const mark = outcome.marks.find((m) => m.typeId === typeId)!;
      const key = keyOf(mark);
      return {
        key,
        typeId,
        typeName: types.value.types.find((t) => t.id === typeId)?.name ?? '',
        pending: pending.map((i) => i.text),
        dismissed: mark.dismissed === true || closed.has(key),
      };
    });
  }

  // a fila da store serializa as avaliações e o fechar: duas não gravam por cima uma da outra
  const step = (run: UseCase<readonly ReminderCard[]>['run']): UseCase<readonly ReminderCard[]> => ({
    name: 'reminders',
    adjustDelta: 0,
    run,
    inverse: (before) => step(() => before), // aviso não se desfaz; a forma do caso de uso pede o inverso
  });

  return {
    store,
    refresh: () => store.execute(step(evaluate)),
    dismiss: (keys) =>
      store.execute(
        step(async (cards) => {
          keys.forEach((key) => closed.add(key));
          const db = await open();
          if (db.ok && (await isWriter())) {
            const marks = await readMarks(db.value);
            await writeMarks(
              db.value,
              marks.map((m) => (keys.includes(keyOf(m)) ? { ...m, dismissed: true as const } : m)),
            );
          }
          return cards.map((c) => (keys.includes(c.key) ? { ...c, dismissed: true } : c));
        }),
      ),
  };
}

export const reminderDriver = createReminderDriver();
