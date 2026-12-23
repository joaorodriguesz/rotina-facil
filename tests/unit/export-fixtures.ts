// Estados fictícios das fixtures de exportação (T-054). Nada de dado real (D-24).
// `export-v1.json` e `export-max.json` são o texto canônico destes estados; para regravar depois de mudar o formato:
//   UPDATE_FIXTURES=1 npx vitest run tests/unit/export.test.ts
import { LIMITS } from '../../src/domain/limits';
import type { AppState, Session, SessionReason, Task, Week } from '../../src/domain/model/types';
import { COLOR_IDS, TYPE_ICON_IDS } from '../../src/domain/model/type-catalog';
import { addDays } from '../../src/domain/time/calendar';
import type { DayOfWeek } from '../../src/domain/time/calendar';
import { T0, aFixed, aTask, aType, aWeek, anActivity, anItem } from './data-fixtures';

export const HEADER = { exportedAt: '2026-12-20T14:03:00-03:00', appVersion: '0.1.0+abc1234' };

/** Arquivo pequeno com um registro de cada entidade. */
export function v1State(): AppState {
  return {
    types: [
      aType({ windows: [{ start: 480, end: 720 }, { start: 780, end: 1080 }] }),
      aType({ id: 2, name: 'Outros', colorId: 'slate', iconId: 'shapes', isDefault: true }),
    ],
    fixed: [aFixed({ title: 'Expediente "central" / sala 2 \\ anexo' })],
    activities: [anActivity({ title: 'Natação 🏊 às terças' })],
    weeks: [aWeek({ accepted: T0 + 60, adjustmentsAtAcceptance: 1 })],
    tasks: [aTask(), aTask({ id: 2, title: 'Médico', typeId: 2, start: 600, minutes: 30, position: null })],
    subroutineItems: [anItem()],
    settings: {
      weekStartDay: 0, activeStart: 360, activeEnd: 1320, minGap: 15, exportReminderDays: 14, noticeText: 'generic',
      reminders: [{ typeId: 1, enabled: true, intervalMin: 30 }],
    },
    usage: { phrasesTotal: 3, phrasesUnderstood: 2 },
    counters: { type: 2, fixed: 1, activity: 1, session: 1, task: 2, subroutineItem: 1 },
  };
}

/** Texto com exatamente `length` pontos de código, com acentos, emoji, aspas, barra e contrabarra. */
function text(length: number, seed: number): string {
  const points = Array.from(`Item ${seed} ação "já" 🏋 /\\ ${'é ç ã õ '.repeat(20)}`).slice(0, length);
  while (points.length < length) points.push('x');
  if (points[length - 1] === ' ') points[length - 1] = '.';
  return points.join('');
}

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

const REASONS: readonly SessionReason[] = ['janela_atendida', 'fora_da_janela', 'unico_espaco_dia', 'sem_janela', 'ajuste_manual'];

/** O tipo 6 foi removido (tipo reatribuído): o contador está à frente e ninguém aponta para ele. */
const TYPE_IDS = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11];
const typeOf = (i: number): number => TYPE_IDS[i % TYPE_IDS.length]!;

/** No limite de RN-73 (156 semanas, 60 fixos, 40 atividades ativas, 100 sessões por semana, 1000 tarefas ativas) e de D-48. */
export function maxState(): AppState {
  const types = TYPE_IDS.map((id, i) =>
    aType({
      id, name: text(LIMITS.typeNameMax, id), colorId: COLOR_IDS[i % COLOR_IDS.length]!, iconId: TYPE_ICON_IDS[i % TYPE_ICON_IDS.length]!,
      isDefault: id === 5, windows: range(4).map((w) => ({ start: 360 + w * 240, end: 480 + w * 240 })),
    }),
  );
  // 1 e 2 são o par que cruza a meia-noite; os demais se sobrepõem de propósito (fixo sobre fixo)
  const fixed = range(LIMITS.fixedMax).map((i) =>
    aFixed({
      id: i + 1, title: text(LIMITS.itemTitleMax, i + 1), typeId: typeOf(i),
      days: i === 0 ? [0] : i === 1 ? [1] : [0, 1, 2, 3, 4, 5, 6],
      start: i === 0 ? 1320 : i === 1 ? 0 : 540, end: i === 0 ? 1440 : i === 1 ? 360 : 1080, pairId: i < 2 ? 1 : null,
    }),
  );
  const activities = range(LIMITS.activitiesMax + 1).map((i) =>
    anActivity({
      id: i + 1, title: text(LIMITS.itemTitleMax, i + 100), typeId: typeOf(i),
      ...(i === LIMITS.activitiesMax ? { archived: true as const } : {}),
    }),
  );
  const fixedCopy = fixed.map(({ createdAt: _c, updatedAt: _u, ...copy }) => copy);
  const session = (w: number, i: number): Session => ({
    id: w * LIMITS.sessionsPerWeekMax + i + 1, activityId: (i % LIMITS.activitiesMax) + 1, day: (i % 7) as DayOfWeek,
    start: 360 + (i % 60) * 15, minutes: 60, locked: i % 9 === 0, manual: false, needsReadjust: false, reason: REASONS[i % REASONS.length]!,
  });
  const weeks = range(LIMITS.weeksMax).map((w): Week => {
    const sessions = range(LIMITS.sessionsPerWeekMax).map((i) => session(w, i));
    // sessão sobre fixo (needsReadjust); manual sobre sessão; duas manuais da mesma atividade no mesmo dia
    sessions[0] = { ...sessions[0]!, day: 0, start: 600, needsReadjust: true };
    sessions[1] = { ...sessions[1]!, activityId: 2, day: 0, start: 1200, manual: true, reason: 'ajuste_manual' };
    sessions[2] = { ...sessions[2]!, activityId: 2, day: 0, start: 1230, manual: true, reason: 'ajuste_manual' };
    return aWeek({
      weekStart: addDays('2024-01-01', w * 7)!, seed: w, adjustments: 3,
      accepted: w % 2 === 0 ? T0 + w : null, adjustmentsAtAcceptance: w % 2 === 0 ? 2 : null,
      fixedCopy, suppressed: [{ fixedId: 3, day: 2 }, { fixedId: 3, day: 4 }], sessions,
    });
  });
  // 10 ativas por data; a primeira de cada data tem horário (sobre fixo); mais 2 concluídas
  const tasks: Task[] = range(LIMITS.activeTasksMax + 2).map((i) => {
    const timed = i % 10 === 0 && i < LIMITS.activeTasksMax;
    const done = i >= LIMITS.activeTasksMax;
    return aTask({
      id: i + 1, title: text(LIMITS.taskTitleMax, i + 1000), date: addDays('2026-12-21', Math.floor(i / 10))!,
      typeId: i % 3 === 0 ? null : typeOf(i), start: timed ? 600 : null, minutes: timed ? 30 : null,
      position: timed ? null : done ? i - LIMITS.activeTasksMax + 1 : i % 10, done, doneAt: done ? T0 + 100 : null,
    });
  });
  const subroutineItems = range(TYPE_IDS.length * LIMITS.checklistItemsPerTypeMax).map((i) =>
    anItem({
      id: i + 1, typeId: typeOf(Math.floor(i / LIMITS.checklistItemsPerTypeMax)), text: text(LIMITS.checklistTextMax, i + 1),
      position: (i % LIMITS.checklistItemsPerTypeMax) + 1, done: i % 2 === 0,
    }),
  );
  return {
    types, fixed, activities, weeks, tasks, subroutineItems,
    settings: {
      weekStartDay: 0, activeStart: 0, activeEnd: 1440, minGap: 30, exportReminderDays: 365, noticeText: 'withTypeName',
      reminders: TYPE_IDS.map((typeId) => ({ typeId, enabled: true, intervalMin: 60 as const })),
    },
    usage: { phrasesTotal: 1_000_000_000, phrasesUnderstood: 1_000_000_000 },
    counters: {
      type: 11, fixed: fixed.length, activity: activities.length, session: weeks.length * LIMITS.sessionsPerWeekMax,
      task: tasks.length, subroutineItem: subroutineItems.length,
    },
  };
}
