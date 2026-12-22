// Visão da semana (T-037; RF-13, RN-08, RN-65, RN-66). Só leitura: nada é gravado aqui. A tela recebe os blocos prontos
// (fixos da semana, menos as supressões, e as sessões da semana gravada); a geometria é da UI.
import type { DataError } from '../domain/model/data-error';
import type { Activity, FixedCopy, Id, RoutineType, Session, Suppression } from '../domain/model/types';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { addDays, diffDays, type DateStr, type DayOfWeek } from '../domain/time/calendar';
import { listActivities } from '../persistence/repositories/activities-repository';
import { getSettings } from '../persistence/repositories/settings-repository';
import { loadTypesState } from '../persistence/repositories/types-repository';
import { systemClock, type Clock } from '../platform/clock';
import { appDb } from './review';
import { loadWeek } from './usecases/saved-week-use-cases';
import { WeekUseCaseError } from './usecases/week-use-cases';

export interface WeekBlock {
  /** Único na semana (tipo, registro e coluna). */
  readonly key: string;
  readonly kind: 'fixed' | 'session';
  /** Coluna 0..6, na ordem em que a semana começa. */
  readonly column: number;
  readonly start: number;
  readonly end: number;
  /** `null` = sessão cuja atividade não existe mais (a tela diz "Sem nome"). */
  readonly title: string | null;
  readonly typeId: Id | null;
  /** Par noturno (RN-66): de onde a metade vem ou para onde vai. */
  readonly continues: { readonly until: number } | null;
  readonly continued: { readonly from: number } | null;
}

export interface WeekDay {
  readonly date: DateStr;
  readonly day: DayOfWeek;
  readonly dayOfMonth: number;
  readonly month: number;
  readonly year: number;
  readonly today: boolean;
}

export interface WeekView {
  readonly days: readonly WeekDay[];
  readonly currentYear: number;
  readonly activeStart: number;
  readonly activeEnd: number;
  readonly blocks: readonly WeekBlock[];
  readonly types: readonly RoutineType[];
  /** Há atividades cadastradas, mas nenhuma sessão nesta semana (montar é da T-039). */
  readonly unscheduledActivities: boolean;
}

/** Coluna do dia `day` (0 segunda..6 domingo) numa semana que começa em `weekStartDay`. */
const columnOf = (day: DayOfWeek, weekStartDay: DayOfWeek): number => (day - weekStartDay + 7) % 7;

export function weekBlocks(input: {
  readonly weekStartDay: DayOfWeek;
  readonly fixed: readonly FixedCopy[];
  readonly suppressed: readonly Suppression[];
  readonly sessions: readonly Session[];
  readonly activities: readonly Activity[];
}): readonly WeekBlock[] {
  const out: WeekBlock[] = [];
  for (const f of input.fixed) {
    const other = f.pairId === null ? undefined : input.fixed.find((o) => o.pairId === f.pairId && o.id !== f.id);
    for (const day of f.days) {
      if (input.suppressed.some((s) => s.fixedId === f.id && s.day === day)) continue;
      out.push({
        key: `f${f.id}-${day}`,
        kind: 'fixed',
        column: columnOf(day, input.weekStartDay),
        start: f.start,
        end: f.end,
        title: f.title,
        typeId: f.typeId,
        continues: other !== undefined && f.end === 1440 ? { until: other.end } : null,
        continued: other !== undefined && f.start === 0 ? { from: other.start } : null,
      });
    }
  }
  for (const s of input.sessions) {
    const activity = input.activities.find((a) => a.id === s.activityId);
    out.push({
      key: `s${s.id}`,
      kind: 'session',
      column: columnOf(s.day, input.weekStartDay),
      start: s.start,
      end: s.start + s.minutes,
      title: activity?.title ?? null,
      typeId: activity?.typeId ?? null,
      continues: null,
      continued: null,
    });
  }
  return out.sort((a, b) => a.column - b.column || a.start - b.start || a.end - b.end || a.key.localeCompare(b.key));
}

/** A semana que contém `date` (`null` = hoje). Semana gravada mantém o início dela (D-66). */
export async function loadWeekView(
  date: DateStr | null,
  clock: Clock = systemClock,
  open: typeof appDb = appDb,
): Promise<Result<WeekView, DataError>> {
  const db = await open();
  if (!db.ok) return db;
  const today = clock.localNow().date;
  let week;
  try {
    week = await loadWeek({ db: db.value, clock }, date ?? today);
  } catch (e) {
    if (e instanceof WeekUseCaseError) return err(e.error ?? { code: 'TRANSACTION_FAILED' });
    throw e;
  }
  const settings = await getSettings(db.value);
  if (!settings.ok) return settings;
  const activities = await listActivities(db.value);
  if (!activities.ok) return activities;
  // Banco novo ainda sem os tipos iniciais: não há nada a pintar.
  let types: readonly RoutineType[] = [];
  if (week.fixed.length > 0 || week.plan.sessions.length > 0) {
    const state = await loadTypesState(db.value);
    if (!state.ok) return state;
    types = state.value.types;
  }

  const days: WeekDay[] = [];
  for (let column = 0; column < 7; column += 1) {
    const current = addDays(week.weekStart, column)!;
    const [year, month, dayOfMonth] = current.split('-').map(Number) as [number, number, number];
    days.push({ date: current, day: ((week.weekStartDay + column) % 7) as DayOfWeek, dayOfMonth, month, year, today: diffDays(today, current) === 0 });
  }
  return ok({
    days,
    currentYear: Number(today.slice(0, 4)),
    activeStart: settings.value.activeStart,
    activeEnd: settings.value.activeEnd,
    blocks: weekBlocks({
      weekStartDay: week.weekStartDay,
      fixed: week.fixed,
      suppressed: week.record?.suppressed ?? [],
      sessions: week.plan.sessions,
      activities: activities.value,
    }),
    types,
    unscheduledActivities: activities.value.length > 0 && week.plan.sessions.length === 0 && !week.frozen,
  });
}

/** Data de referência da semana vizinha: a véspera do primeiro dia ou o dia seguinte ao último. */
export const neighborDate = (view: WeekView, direction: -1 | 1): DateStr | null =>
  addDays(direction < 0 ? view.days[0]!.date : view.days[6]!.date, direction);
