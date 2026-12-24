// Visão da semana (T-037; RF-13, RN-08, RN-65, RN-66). Só leitura: montar fica em `week-build.ts`. A tela recebe os blocos prontos
// (fixos da semana, menos as supressões, e as sessões da semana gravada); a geometria é da UI.
import type { DataError } from '../domain/model/data-error';
import { describeReason } from '../domain/proposal/explain';
import type { Activity, FixedCopy, Id, RoutineType, Session, Suppression, Week } from '../domain/model/types';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { addDays, diffDays, type DateStr, type DayOfWeek } from '../domain/time/calendar';
import { listAllActivities } from '../persistence/repositories/activities-repository';
import { getSettings } from '../persistence/repositories/settings-repository';
import { loadTypesState } from '../persistence/repositories/types-repository';
import { systemClock, type Clock } from '../platform/clock';
import { appDb } from './review';
import { hiddenOccurrences, loadWeekContext } from './usecases/saved-week-use-cases';
import { WeekUseCaseError } from './usecases/week-use-cases';
import { weekSummary } from './week-build';

/** Marcas além da cor (RN-33, RN-05, RN-62), na ordem em que são mostradas. */
export type BlockMark = 'conflict' | 'readjust' | 'locked' | 'outside' | 'offday';

export interface WeekBlock {
  /** Único na semana (tipo, registro e coluna). */
  readonly key: string;
  readonly kind: 'fixed' | 'session';
  /** Coluna 0..6, na ordem em que a semana começa. */
  readonly column: number;
  /** Só em fixo: o registro da regra semanal (no par noturno, a metade tocada). */
  readonly fixedId: Id | null;
  /** Só em fixo: os dias em que o compromisso começa (no par noturno, os da 1ª metade). */
  readonly itemDays: readonly DayOfWeek[];
  /** Só em sessão: o registro que o ajuste altera e a atividade dele. */
  readonly sessionId: Id | null;
  readonly activityId: Id | null;
  readonly start: number;
  readonly end: number;
  /** `null` = sessão cuja atividade não existe mais (a tela diz "Sem nome"). */
  readonly title: string | null;
  readonly typeId: Id | null;
  /** Par noturno (RN-66): de onde a metade vem ou para onde vai. */
  readonly continues: { readonly until: number } | null;
  readonly continued: { readonly from: number } | null;
  /** Só em sessão (RN-24). `text` `null`: ajuste manual, ou a janela mudou depois da montagem. */
  readonly reason: { readonly manual: boolean; readonly text: string | null } | null;
  readonly marks: readonly BlockMark[];
}

export interface WeekDay {
  readonly date: DateStr;
  readonly day: DayOfWeek;
  readonly dayOfMonth: number;
  readonly month: number;
  readonly year: number;
  readonly today: boolean;
  /** Dia que está em outra semana gravada (D-87): sem blocos nem ações nesta tela. */
  readonly away: boolean;
}

export interface WeekView {
  readonly days: readonly WeekDay[];
  readonly currentYear: number;
  readonly activeStart: number;
  readonly activeEnd: number;
  readonly blocks: readonly WeekBlock[];
  /** Minutos livres do dia ativo em cada coluna, contando todos os tipos (RN-09, RN-43). */
  readonly free: readonly number[];
  readonly types: readonly RoutineType[];
  /** Semana passada: só leitura (RN-65). */
  readonly frozen: boolean;
  /** Semana aceita (RN-26): o valor congelado e os ajustes feitos depois (informativo, RN-28). `null` = não aceita. */
  readonly acceptance: { readonly adjustments: number; readonly after: number } | null;
  /** Semana não passada e com atividades cadastradas. */
  readonly canBuild: boolean;
  /** Primeiro dia que é desta semana: a data a passar às ações (D-87). */
  readonly ref: DateStr;
  /** Atividades que não couberam (selo "N não couberam"). */
  readonly notFit: number;
  /** Atividades a que faltam sessões que uma nova montagem colocaria. */
  readonly pending: number;
}

/** Coluna do dia `day` (0 segunda..6 domingo) numa semana que começa em `weekStartDay`. */
const columnOf = (day: DayOfWeek, weekStartDay: DayOfWeek): number => (day - weekStartDay + 7) % 7;

/** Motivo da sessão gravada (só o código é persistido; a janela citada vem da atividade ou do tipo). */
function reasonFor(session: Session, activity: Activity | undefined, types: readonly RoutineType[]): WeekBlock['reason'] {
  if (session.reason === 'fora_da_janela') return { manual: false, text: describeReason({ code: 'outside_window' }) };
  if (session.reason === 'sem_janela') return { manual: false, text: describeReason({ code: 'free_choice' }) };
  if (session.reason !== 'janela_atendida') return { manual: true, text: null };
  const windows = activity?.window ? [activity.window] : (types.find((t) => t.id === activity?.typeId)?.windows ?? []);
  const inside = windows.find((w) => session.start >= w.start && session.start + session.minutes <= w.end);
  const text = inside ? describeReason({ code: 'window_met', windowStart: inside.start, windowEnd: inside.end }) : null;
  return { manual: false, text };
}

export function weekBlocks(input: {
  readonly weekStartDay: DayOfWeek;
  readonly fixed: readonly FixedCopy[];
  readonly suppressed: readonly Suppression[];
  readonly sessions: readonly Session[];
  readonly activities: readonly Activity[];
  readonly types?: readonly RoutineType[];
  /** Sessão fora destes limites é sinalizada sem mover (RF-21); fixo pode ficar fora (RN-06). */
  readonly activeDay?: { readonly start: number; readonly end: number };
}): readonly WeekBlock[] {
  const out: Omit<WeekBlock, 'marks'>[] = [];
  const marks = new Map<string, readonly BlockMark[]>();
  for (const f of input.fixed) {
    const other = f.pairId === null ? undefined : input.fixed.find((o) => o.pairId === f.pairId && o.id !== f.id);
    const itemDays = other !== undefined && f.start === 0 ? other.days : f.days;
    for (const day of f.days) {
      if (input.suppressed.some((s) => s.fixedId === f.id && s.day === day)) continue;
      out.push({
        key: `f${f.id}-${day}`,
        kind: 'fixed',
        fixedId: f.id,
        itemDays,
        sessionId: null,
        activityId: null,
        column: columnOf(day, input.weekStartDay),
        start: f.start,
        end: f.end,
        title: f.title,
        typeId: f.typeId,
        continues: other !== undefined && f.end === 1440 ? { until: other.end } : null,
        continued: other !== undefined && f.start === 0 ? { from: other.start } : null,
        reason: null,
      });
    }
  }
  for (const s of input.sessions) {
    const activity = input.activities.find((a) => a.id === s.activityId);
    const own: BlockMark[] = [];
    if (s.needsReadjust) own.push('readjust');
    if (s.locked) own.push('locked');
    if (s.reason === 'fora_da_janela') own.push('outside');
    const limits = input.activeDay;
    if (limits !== undefined && (s.start < limits.start || s.start + s.minutes > limits.end)) own.push('offday');
    marks.set(`s${s.id}`, own);
    out.push({
      key: `s${s.id}`,
      kind: 'session',
      fixedId: null,
      itemDays: [],
      sessionId: s.id,
      activityId: s.activityId,
      column: columnOf(s.day, input.weekStartDay),
      start: s.start,
      end: s.start + s.minutes,
      title: activity?.title ?? null,
      typeId: activity?.typeId ?? null,
      continues: null,
      continued: null,
      reason: reasonFor(s, activity, input.types ?? []),
    });
  }
  // conflito (RN-05): dois blocos que se cruzam no mesmo dia; encostar não é cruzar
  const crosses = (a: (typeof out)[number]): boolean =>
    out.some((b) => b !== a && b.column === a.column && a.start < b.end && b.start < a.end);
  return out
    .map((b) => ({ ...b, marks: [...(crosses(b) ? (['conflict'] as const) : []), ...(marks.get(b.key) ?? [])] }))
    .sort((a, b) => a.column - b.column || a.start - b.start || a.end - b.end || a.key.localeCompare(b.key));
}

/** Filtro por tipo (RF-12): só esconde; marcas e horas livres continuam as da semana inteira (RN-43). */
export const filterBlocks = (blocks: readonly WeekBlock[], typeId: Id | null): readonly WeekBlock[] =>
  typeId === null ? blocks : blocks.filter((b) => b.typeId === typeId);

/** Minutos do dia ativo que nenhum bloco ocupa, por coluna (sobrepostos contam uma vez). */
export function freeMinutes(
  blocks: readonly Pick<WeekBlock, 'column' | 'start' | 'end'>[],
  activeStart: number,
  activeEnd: number,
): readonly number[] {
  return Array.from({ length: 7 }, (_, column) => {
    let covered = activeStart;
    let free = 0;
    for (const b of blocks.filter((x) => x.column === column).sort((a, z) => a.start - z.start)) {
      free += Math.max(0, Math.min(b.start, activeEnd) - covered);
      covered = Math.max(covered, b.end);
    }
    return free + Math.max(0, activeEnd - covered);
  });
}

function acceptanceOf(record: Week | null): WeekView['acceptance'] {
  if (record === null || record.adjustmentsAtAcceptance === null) return null;
  const adjustments = record.adjustmentsAtAcceptance;
  return { adjustments, after: Math.max(0, record.adjustments - adjustments) };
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
  let loaded;
  try {
    loaded = await loadWeekContext({ db: db.value, clock }, date ?? today);
  } catch (e) {
    if (e instanceof WeekUseCaseError) return err(e.error ?? { code: 'TRANSACTION_FAILED' });
    throw e;
  }
  const { state: week, context } = loaded;
  const settings = await getSettings(db.value);
  if (!settings.ok) return settings;
  const activities = await listAllActivities(db.value);
  if (!activities.ok) return activities;
  const active = activities.value.filter((a) => !a.archived);
  // Banco novo ainda sem os tipos iniciais: não há nada a pintar.
  let types: readonly RoutineType[] = [];
  if (week.fixed.length > 0 || activities.value.length > 0) {
    const state = await loadTypesState(db.value);
    if (!state.ok) return state;
    types = state.value.types;
  }

  const days: WeekDay[] = [];
  for (let column = 0; column < 7; column += 1) {
    const current = addDays(week.weekStart, column)!;
    const [year, month, dayOfMonth] = current.split('-').map(Number) as [number, number, number];
    const day = ((week.weekStartDay + column) % 7) as DayOfWeek;
    days.push({ date: current, day, dayOfMonth, month, year, today: diffDays(today, current) === 0, away: week.away.includes(day) });
  }
  const blocks = weekBlocks({
    weekStartDay: week.weekStartDay,
    fixed: week.fixed,
    suppressed: hiddenOccurrences(week),
    sessions: week.plan.sessions,
    activities: activities.value,
    types,
    // semana passada é histórico: não se sinaliza
    ...(week.frozen ? {} : { activeDay: { start: settings.value.activeStart, end: settings.value.activeEnd } }),
  });
  return ok({
    days,
    currentYear: Number(today.slice(0, 4)),
    activeStart: settings.value.activeStart,
    activeEnd: settings.value.activeEnd,
    blocks,
    free: freeMinutes(blocks, settings.value.activeStart, settings.value.activeEnd).map((free, i) => (days[i]!.away ? 0 : free)),
    ref: days.find((d) => !d.away)!.date,
    types,
    frozen: week.frozen,
    acceptance: acceptanceOf(week.record),
    // semana de transição cujos dias já passaram todos não tem onde montar (D-87)
    canBuild: !week.frozen && active.length > 0 && days.some((d) => !d.away && d.date >= today),
    ...weekSummary(db.value, week, context),
  });
}

/** Data de referência da semana vizinha: a véspera do primeiro dia DELA ou o dia seguinte ao último (D-87). */
export function neighborDate(view: WeekView, direction: -1 | 1, from: DateStr | null = null): DateStr | null {
  if (from !== null) return addDays(from, 7 * direction);
  const own = view.days.filter((d) => !d.away);
  return addDays(own[direction < 0 ? 0 : own.length - 1]!.date, direction);
}
