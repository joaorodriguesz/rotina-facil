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
import { saveType, loadTypes, type TypeDraft } from '../../src/app/routine-types';
import { buildWeek } from '../../src/app/week-build';
import { applyAdjust } from '../../src/app/week-adjust';
import { removeItem } from '../../src/app/items';
import { loadAllTasks, saveTask, setTaskDone } from '../../src/app/tasks';
import { ok } from '../../src/domain/result';
import { openDb, type DataDb } from '../../src/persistence/db';
import { createActivity, getWeek, listActivities, seedInitialTypes } from '../../src/persistence/repositories';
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
