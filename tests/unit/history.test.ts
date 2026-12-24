// T-082: a pilha de desfazer da sessão e o aviso (RF-17, RN-28, RN-64, SEC-31). Dados fictícios.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  claimFocus,
  clearHistory,
  dismissNotice,
  HISTORY_MAX,
  historySize,
  lastStep,
  NOTICE_MS,
  noticeShown,
  onUndone,
  recordStep,
  undoLast,
} from '../../src/app/history';
import { removeType, saveType, loadTypes, type TypeDraft } from '../../src/app/routine-types';
import { buildWeek } from '../../src/app/week-build';
import { applyAdjust } from '../../src/app/week-adjust';
import { removeItem, removeOccurrence } from '../../src/app/items';
import { blankDraft, confirmDrafts, loadReviewContext, type Draft } from '../../src/app/review';
import { saveTypeReminder, loadReminderSettings } from '../../src/app/reminder-settings';
import { addItem, loadTypeItems, removeItem as removeStep, setItemDone, uncheckAll } from '../../src/app/subroutine';
import { updateSettings } from '../../src/persistence/repositories/settings-repository';
import { loadAllTasks, saveTask, setTaskDone } from '../../src/app/tasks';
import { ok } from '../../src/domain/result';
import { openDb, type DataDb } from '../../src/persistence/db';
import { createActivity, createFixed, getWeek, listActivities, listFixed, seedInitialTypes } from '../../src/persistence/repositories';
import { createFakeClock, type FakeClock } from '../../src/platform/clock';

const undone = async () => 'undone' as const;

describe('pilha e aviso', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearHistory();
  });
  afterEach(() => vi.useRealTimers());

  it('guarda até 20 passos e desfaz do mais recente para trás', async () => {
    const order: number[] = [];
    for (let i = 1; i <= HISTORY_MAX + 3; i++) {
      recordStep('taskAdded', async () => (order.push(i), 'undone'));
    }
    expect(historySize()).toBe(20);
    while (lastStep()) await undoLast();
    expect(order).toEqual(Array.from({ length: 20 }, (_, i) => 23 - i));
  });

  it('o aviso vence em 10 s e o passo continua no histórico', () => {
    recordStep('move', undone);
    vi.advanceTimersByTime(NOTICE_MS - 1);
    expect(noticeShown()).toMatchObject({ result: null, expired: false });
    vi.advanceTimersByTime(1);
    expect(noticeShown()).toMatchObject({ expired: true });
    expect(historySize()).toBe(1);
    dismissNotice();
    expect(noticeShown()).toBeNull();
    expect(historySize()).toBe(1);
  });

  it('recusado, o histórico inteiro sai e o resultado fica no aviso; quem mostra dados é avisado', async () => {
    const listener = vi.fn();
    const off = onUndone(listener);
    recordStep('move', undone);
    recordStep('move', async () => 'UNDO_CONFLICT');
    await undoLast();
    expect(noticeShown()).toMatchObject({ result: 'UNDO_CONFLICT' });
    expect(historySize()).toBe(0);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });

  it('toque repetido desfaz um passo só; o foco é pedido uma vez por passo', async () => {
    recordStep('move', undone);
    recordStep('move', undone);
    await Promise.all([undoLast(), undoLast()]);
    expect(historySize()).toBe(1);
    const { id } = lastStep()!;
    expect([claimFocus(id), claimFocus(id)]).toEqual([true, false]);
  });
});

describe('passos dos casos de uso, em cadeia', () => {
  let db: DataDb;
  let clock: FakeClock;
  const open = async () => ok(db);
  const at = Date.parse('2026-12-21T00:00:00Z') / 1000;

  beforeEach(async () => {
    clearHistory();
    const opened = await openDb(new IDBFactory());
    if (!opened.ok) throw new Error('banco');
    db = opened.value;
    clock = createFakeClock(at);
    await seedInitialTypes(db, at);
  });

  const week = async () => {
    const read = await getWeek(db, '2026-12-21');
    return read.ok ? read.value : null;
  };
  const undo = async () => {
    await undoLast();
    expect(noticeShown()?.result).toBe('undone');
  };

  it('RN-64 e RN-28: montar, mover, travar e remover a atividade voltam um a um, e o ajuste é descontado', async () => {
    const created = await createActivity(
      db,
      { title: 'Treino', typeId: 5, sessions: 2, sessionMinutes: 60, priority: 'media', window: null, windowStrict: false },
      at,
    );
    if (!created.ok) throw new Error('atividade');
    expect(await buildWeek('2026-12-21', clock, open)).toBe('built');
    const built = await week();
    const session = built!.sessions[0]!;
    await applyAdjust('2026-12-21', { kind: 'move', sessionId: session.id, day: 6, start: 600 }, ['outside_day'], clock, open);
    const moved = await week();
    expect(moved!.adjustments).toBe(built!.adjustments + 1);
    await applyAdjust('2026-12-21', { kind: 'lock', sessionId: session.id, locked: true }, [], clock, open);
    await removeItem({ kind: 'activity', id: created.value.id }, clock, open);
    expect((await week())!.sessions).toEqual([]);
    expect(historySize()).toBe(4);

    await undo();
    expect((await week())!.sessions).toHaveLength(2);
    await undo();
    await undo();
    expect((await week())!.adjustments).toBe(built!.adjustments);
    expect((await week())!.sessions).toEqual(built!.sessions);
    await undo();
    expect(await week()).toBeFalsy();
    const activities = await listActivities(db);
    expect(activities.ok && activities.value).toHaveLength(1);
  });

  it('montar de novo sem mudar nada não cria passo', async () => {
    expect(await buildWeek('2026-12-21', clock, open)).toBe('built');
    expect(historySize()).toBe(0);
  });

  it('tarefas: criar e concluir voltam um a um', async () => {
    await saveTask(null, { title: 'Ligar', date: '2026-12-21', start: null, minutes: null }, { clock, open });
    const list = async () => {
      const r = await loadAllTasks({ open });
      return r.ok ? r.value : [];
    };
    await setTaskDone((await list())[0]!.id, true, { clock, open });
    await undo();
    expect((await list())[0]!.done).toBe(false);
    await undo();
    expect(await list()).toEqual([]);
  });

  it('tipo: o desfazer recusa se o cadastro mudou depois por fora do histórico', async () => {
    const draft: TypeDraft = { name: 'Idiomas', colorId: 'slate', iconId: 'shapes', windows: [] };
    const loaded = await loadTypes(clock, open);
    if (!loaded.ok) throw new Error('tipos');
    expect((await saveType(loaded.value, null, draft, clock, open)).ok).toBe(true);
    await undo();
    const again = await loadTypes(clock, open);
    if (!again.ok) throw new Error('tipos');
    expect(again.value.state.types.map((t) => t.name)).not.toContain('Idiomas');

    expect((await saveType(again.value, null, draft, clock, open)).ok).toBe(true);
    await createActivity(db, { title: 'Solta', typeId: 5, sessions: 1, sessionMinutes: 60, priority: 'media', window: null, windowStrict: false }, at);
    await undoLast();
    expect(noticeShown()?.result).toBe('UNDO_CONFLICT');
    const kept = await listActivities(db);
    expect(kept.ok && kept.value).toHaveLength(1);
  });
});

describe('passos dos casos de uso: cadastro, ocorrência, subrotina e semana de transição', () => {
  let db: DataDb;
  let clock: FakeClock;
  const open = async () => ok(db);
  const at = Date.parse('2026-12-21T00:00:00Z') / 1000;
  const activity = { title: 'Treino', typeId: 5, sessions: 2, sessionMinutes: 60, priority: 'media', window: null, windowStrict: false } as const;
  const work = { title: 'Trabalho', typeId: 1, days: [0, 1, 2, 3, 4], start: 540, end: 1080 };

  beforeEach(async () => {
    clearHistory();
    const opened = await openDb(new IDBFactory());
    if (!opened.ok) throw new Error('banco');
    db = opened.value;
    clock = createFakeClock(at);
    await seedInitialTypes(db, at);
  });

  const value = async <T>(p: Promise<{ ok: true; value: T } | { ok: false }>): Promise<T> => {
    const r = await p;
    if (!r.ok) throw new Error('falhou');
    return r.value;
  };
  const week = (start = '2026-12-21') => value(getWeek(db, start));
  const undo = async () => {
    await undoLast();
    expect(noticeShown()?.result).toBe('undone');
  };
  const drafts = async (count: number): Promise<Draft[]> => {
    const context = await value(loadReviewContext(db));
    return Array.from({ length: count }, (_, i) => ({ ...blankDraft(i, 'activity', '', context.types), title: `A${i}`, sessions: 1, minutes: 30 }) as Draft);
  };

  it('confirmar a revisão de 8 itens é 1 passo', async () => {
    expect((await confirmDrafts(db, await value(loadReviewContext(db)), await drafts(8), clock)).ok).toBe(true);
    expect(historySize()).toBe(1);
    await undo();
    expect(await value(listActivities(db))).toEqual([]);
  });

  it('o cadastro que mudou fora do histórico não é sobrescrito', async () => {
    await confirmDrafts(db, await value(loadReviewContext(db)), await drafts(1), clock);
    await createActivity(db, activity, at);
    await undoLast();
    expect(noticeShown()?.result).toBe('UNDO_CONFLICT');
    expect(await value(listActivities(db))).toHaveLength(2);
  });

  it('só esta ocorrência de um fixo volta', async () => {
    const fixed = await value(createFixed(db, work, at));
    await createActivity(db, activity, at);
    await buildWeek('2026-12-21', clock, open);
    const built = await week();
    expect(await removeOccurrence(fixed[0]!.id, '2026-12-23', clock, open)).toBe('removed');
    expect((await week())!.suppressed).toHaveLength(1);
    await undo();
    expect((await week())!.suppressed).toEqual([]);
    expect((await week())!.sessions).toEqual(built!.sessions);
    expect(await value(listFixed(db))).toHaveLength(1);
  });

  it('subrotina: criar, marcar, desmarcar todos e remover voltam um a um', async () => {
    const list = async () => (await value(loadTypeItems(1, { open }))).map((i) => [i.text, i.done]);
    await addItem(1, 'um', { clock, open });
    const { id } = (await value(loadTypeItems(1, { open })))[0]!;
    await setItemDone(id, true, { clock, open });
    await uncheckAll(1, { clock, open });
    await removeStep(id, { clock, open });
    await undo();
    expect(await list()).toEqual([['um', false]]);
    await undo();
    expect(await list()).toEqual([['um', true]]);
    await undo();
    expect(await list()).toEqual([['um', false]]);
    await undo();
    expect(await list()).toEqual([]);
  });

  it('semana de transição (D-87): desfazer apaga só a semana nova', async () => {
    await createActivity(db, activity, at);
    await buildWeek('2026-12-21', clock, open);
    const old = await week();
    await updateSettings(db, { weekStartDay: 6 }, at + 1);
    clock.set(at + 2);
    expect(await buildWeek('2026-12-28', clock, open)).toBe('built');
    expect(await week('2026-12-27')).toBeTruthy();
    await undo();
    expect(await week('2026-12-27')).toBeFalsy();
    expect(await week()).toEqual(old);
  });

  it('montar de novo só com a cópia dos fixos renovada é um passo, e o histórico segue desfazendo', async () => {
    await createActivity(db, activity, at);
    await buildWeek('2026-12-21', clock, open);
    const built = await week();
    // fixo de domingo de manhã cedo: não cobre sessão nenhuma
    const context = await value(loadReviewContext(db));
    await confirmDrafts(db, context, [{ ...blankDraft(0, 'fixed', '', context.types), title: 'Cedo', days: [6], start: 0, end: 15 } as Draft], clock);
    await buildWeek('2026-12-21', clock, open);
    expect(historySize()).toBe(3);
    expect((await week())!.sessions).toEqual(built!.sessions);
    await undo();
    await undo();
    await undo();
    expect(await week()).toBeFalsy();
  });

  it('tipo: mudar um lembrete depois não recusa o desfazer, e o lembrete fica', async () => {
    const draft: TypeDraft = { name: 'Idiomas', colorId: 'slate', iconId: 'shapes', windows: [] };
    await saveType(await value(loadTypes(clock, open)), null, draft, clock, open);
    expect(await saveTypeReminder(1, true, 30, open)).toBe(true);
    await undo();
    const settings = await loadReminderSettings(open);
    expect(settings!.types.find((x) => x.typeId === 1)).toMatchObject({ enabled: true, intervalMin: 30 });
  });

  it('tipo removido volta com o lembrete dele', async () => {
    const draft: TypeDraft = { name: 'Idiomas', colorId: 'slate', iconId: 'shapes', windows: [] };
    await saveType(await value(loadTypes(clock, open)), null, draft, clock, open);
    const types = await value(loadTypes(clock, open));
    const { id } = types.state.types.find((x) => x.name === 'Idiomas')!;
    await saveTypeReminder(id, true, 30, open);
    expect((await removeType(types, id, null, clock, open)).ok).toBe(true);
    await undo();
    const settings = await loadReminderSettings(open);
    expect(settings!.types.find((x) => x.typeId === id)).toMatchObject({ enabled: true });
  });
});
