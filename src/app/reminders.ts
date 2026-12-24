// Driver dos lembretes da subrotina (T-078; RF-27, RN-80..82, NFR-19): junta o relógio, os blocos de ontem e de hoje,
// as listas e as marcas, e aplica a política pura de `domain/reminders`. Só a aba escritora grava as marcas em
// `kv/reminders`; a somente leitura mostra a faixa sem gravar. Com o app aberto mas fora da vista, o que vence vira
// pedido de aviso do sistema (T-080), só na aba escritora e depois de gravada a marca. Nenhuma permissão é pedida aqui.
// Cada avaliação também atualiza o número no ícone do app com os pendentes dos blocos ativos (T-079; RF-29).
import { dueReminders, type ReminderBlock, type ReminderMark } from '../domain/reminders/due-reminders';
import type { ColorId, IconId } from '../domain/model/type-catalog';
import type { Id } from '../domain/model/types';
import { addDays, dayOfWeek, type DateStr } from '../domain/time/calendar';
import { runTransaction, type DataDb } from '../persistence/db';
import { listAllActivities } from '../persistence/repositories/activities-repository';
import { getSettings } from '../persistence/repositories/settings-repository';
import { loadTypesState } from '../persistence/repositories/types-repository';
import { setIconBadge } from '../platform/badge';
import { pageHidden } from '../platform/notices';
import { systemClock, type Clock } from '../platform/clock';
import { appDb } from './review';
import { claimWriterRole } from './storage-status';
import { createStore, type Store } from './store';
import type { UseCase } from './use-case';
import { hiddenOccurrences, loadWeekContext } from './usecases/saved-week-use-cases';
import { loadSubroutine } from './usecases/subroutine-use-cases';
import { weekBlocks } from './week-view';

export interface ReminderCard {
  /** Identifica o aviso deste intervalo: fechar vale até o seguinte. */
  readonly key: string;
  readonly typeId: Id;
  readonly typeName: string;
  readonly colorId: ColorId;
  readonly iconId: IconId;
  /** Textos dos itens não feitos, na ordem da pessoa. */
  readonly pending: readonly string[];
  readonly dismissed: boolean;
}

/** Lembretes que venceram com o app fora da vista. `withTypeName` é a opção D-47. */
export interface DueNotice {
  readonly withTypeName: boolean;
  readonly types: readonly { readonly typeId: Id; readonly typeName: string; readonly count: number }[];
}

export interface ReminderOptions {
  readonly hidden?: () => boolean;
  readonly clock?: Clock;
  readonly open?: typeof appDb;
  readonly isWriter?: () => Promise<boolean>;
  readonly badge?: (count: number) => void;
}

export interface ReminderDriver {
  /** Estado: os lembretes ativos agora. A marca `editing` segura a faixa enquanto há formulário em edição. */
  readonly store: Store<readonly ReminderCard[]>;
  refresh(): Promise<unknown>;
  dismiss(keys: readonly string[]): Promise<unknown>;
  onNotice(listener: (notice: DueNotice) => void): () => void;
}

/** Fixos (sem os suprimidos) e sessões de ontem e de hoje; ontem pode ser da semana anterior. */
async function recentBlocks(db: DataDb, clock: Clock, today: DateStr): Promise<readonly ReminderBlock[]> {
  const activities = await listAllActivities(db);
  if (!activities.ok) return [];
  const yesterday = addDays(today, -1) ?? today;
  const out: ReminderBlock[] = [];
  const covered = new Set<DateStr>();
  for (const date of [today, yesterday]) {
    if (covered.has(date)) continue; // já veio na semana de hoje
    const { state: week } = await loadWeekContext({ db, clock }, date);
    for (let i = 0; i < 7; i += 1) {
      const day = addDays(week.weekStart, i)!;
      if (!week.away.includes(dayOfWeek(day))) covered.add(day);
    }
    const blocks = weekBlocks({
      weekStartDay: week.weekStartDay,
      fixed: week.fixed,
      suppressed: hiddenOccurrences(week),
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

/** `null` = registro ilegível: fica como está. */
async function readMarks(db: DataDb): Promise<readonly ReminderMark[] | null> {
  const marks = await runTransaction(db, [], 'readonly', (tx) => tx.reminderMarks());
  return marks.ok ? marks.value : null;
}

// automática: gravar as marcas ao abrir não pode levar ao pedido de armazenamento persistente
const writeMarks = (db: DataDb, marks: readonly ReminderMark[]) =>
  runTransaction(db, [], 'readwrite', (tx) => tx.putReminderMarks(marks), { automatic: true });

export function createReminderDriver({ clock = systemClock, open = appDb, isWriter = claimWriterRole, badge = setIconBadge, hidden = pageHidden }: ReminderOptions = {}): ReminderDriver {
  const store = createStore<readonly ReminderCard[]>([]);
  // fechados nesta página: é o que vale na aba somente leitura, que não grava
  const closed = new Set<string>();
  const listeners = new Set<(notice: DueNotice) => void>();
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
    const stored = await readMarks(db.value);
    const marks = stored ?? [];
    const outcome = dueReminders({
      now: { date, minute, seconds: clock.nowSeconds() },
      blocks: await recentBlocks(db.value, clock, date),
      items: items.value,
      settings: settings.value.reminders,
      marks,
    });
    let saved = false;
    if (JSON.stringify(outcome.marks) !== JSON.stringify(marks) && stored !== null && (await isWriter())) saved = (await writeMarks(db.value, outcome.marks)).ok;
    const due = outcome.reminders.filter((x) => x.due);
    // sem a marca gravada o mesmo intervalo venceria de novo a cada avaliação
    if (saved && due.length > 0 && hidden()) {
      const notice: DueNotice = {
        withTypeName: settings.value.noticeText === 'withTypeName',
        types: due.map((x) => ({ typeId: x.typeId, typeName: types.value.types.find((y) => y.id === x.typeId)?.name ?? '', count: x.pending.length })),
      };
      listeners.forEach((listener) => listener(notice));
    }
    return outcome.reminders.map(({ typeId, pending }) => {
      const mark = outcome.marks.find((m) => m.typeId === typeId)!;
      const key = keyOf(mark);
      const type = types.value.types.find((t) => t.id === typeId);
      return {
        key,
        typeId,
        typeName: type?.name ?? '',
        colorId: type?.colorId ?? 'slate',
        iconId: type?.iconId ?? 'shapes',
        pending: pending.map((i) => i.text),
        dismissed: mark.dismissed === true || closed.has(key),
      };
    });
  }

  // fechar a faixa não zera o número: os itens continuam por fazer
  async function evaluateAndCount(): Promise<readonly ReminderCard[]> {
    const cards = await evaluate();
    badge(cards.reduce((total, c) => total + c.pending.length, 0));
    return cards;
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
    refresh: () => store.execute(step(evaluateAndCount)),
    onNotice: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    dismiss: (keys) =>
      store.execute(
        step(async (cards) => {
          keys.forEach((key) => closed.add(key));
          const db = await open();
          if (db.ok && (await isWriter())) {
            const marks = await readMarks(db.value);
            if (marks !== null) {
              await writeMarks(
                db.value,
                marks.map((m) => (keys.includes(keyOf(m)) ? { ...m, dismissed: true as const } : m)),
              );
            }
          }
          return cards.map((c) => (keys.includes(c.key) ? { ...c, dismissed: true } : c));
        }),
      ),
  };
}

export const reminderDriver = createReminderDriver();
