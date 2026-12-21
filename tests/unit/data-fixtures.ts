// Registros fictícios válidos para os testes da camada de dados (T-017). Nada de dado real (D-24).
import type { Activity, ChecklistItem, FixedItem, RoutineType, Task, Week } from '../../src/domain/model/types';

export const T0 = 1766200000; // 2025-12-20, dentro de 2000..2100

export function aType(over: Partial<RoutineType> = {}): RoutineType {
  return { id: 1, name: 'Trabalho', colorId: 'blue', iconId: 'briefcase', isDefault: false, windows: [], createdAt: T0, updatedAt: T0, ...over };
}

export function aFixed(over: Partial<FixedItem> = {}): FixedItem {
  return { id: 1, title: 'Expediente', typeId: 1, days: [0, 1, 2, 3, 4], start: 540, end: 1080, pairId: null, createdAt: T0, updatedAt: T0, ...over };
}

export function anActivity(over: Partial<Activity> = {}): Activity {
  return {
    id: 1, title: 'Academia', typeId: 1, sessions: 3, sessionMinutes: 60, priority: 'media',
    window: { start: 1080, end: 1320 }, windowStrict: false, createdAt: T0, updatedAt: T0, ...over,
  };
}

export function aTask(over: Partial<Task> = {}): Task {
  return {
    id: 1, title: 'Pagar boleto', date: '2026-12-21', typeId: null, start: null, minutes: null, position: 1,
    done: false, doneAt: null, createdAt: T0, updatedAt: T0, ...over,
  };
}

export function anItem(over: Partial<ChecklistItem> = {}): ChecklistItem {
  return { id: 1, typeId: 1, text: 'Responder e-mails', position: 1, done: false, createdAt: T0, updatedAt: T0, ...over };
}

export function aWeek(over: Partial<Week> = {}): Week {
  return {
    weekStart: '2026-12-21', weekStartDay: 0, seed: 0, accepted: null, adjustments: 1, adjustmentsAtAcceptance: null,
    fixedCopy: [{ id: 1, title: 'Expediente', typeId: 1, days: [0, 1, 2, 3, 4], start: 540, end: 1080, pairId: null }],
    suppressed: [{ fixedId: 1, day: 2 }],
    // a sessão sobrepõe o fixo (needsReadjust): estado legítimo, I-05c
    sessions: [{ id: 1, activityId: 1, day: 0, start: 1050, minutes: 60, locked: false, manual: false, needsReadjust: true, reason: 'janela_atendida' }],
    createdAt: T0, updatedAt: T0, ...over,
  };
}
