// Tarefas do dia (T-046; RF-15, RF-16, RF-17) com fake-indexeddb e relógio falso. Dados fictícios.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  loadAllTasks,
  loadHomeTasks,
  markCleanupShown,
  moveTaskToToday,
  pendingTasks,
  purgeDoneTasks,
  removeTask,
  reorderTask,
  saveTask,
  setTaskDone,
  tasksOfDay,
  type TaskOutcome,
} from '../../src/app/tasks';
import { confirmReview } from '../../src/app';
import { ok } from '../../src/domain/result';
import { openDb, runTransaction, type DataDb } from '../../src/persistence/db';
import { seedInitialTypes } from '../../src/persistence/repositories';
import { createFakeClock, type FakeClock } from '../../src/platform/clock';
import { T0 } from './data-fixtures';

let db: DataDb;
let clock: FakeClock;
const DAY = 86_400;
const TODAY = '2025-12-20'; // sábado (T0)

const options = () => ({ clock, open: async () => ok(db) });
const all = async () => {
  const r = await loadAllTasks(options());
  if (!r.ok) throw new Error('leitura');
  return r.value;
};
const titles = async (date = TODAY) => tasksOfDay(await all(), date).map((t) => t.title);
function done(outcome: TaskOutcome) {
  if (!outcome.ok) throw new Error(outcome.problem);
  return outcome;
}
const add = async (title: string, date = TODAY, start: number | null = null, minutes: number | null = start === null ? null : 30) =>
  done(await saveTask(null, { title, date, start, minutes }, options()));
const idOf = async (title: string) => (await all()).find((t) => t.title === title)!.id;
/** Fixo aos sábados, das 09:00 às 18:00. */
const fixedOnSaturday = () =>
  confirmReview({ db, clock }, [{ kind: 'fixed', title: 'Plantão', typeId: 1, days: [5], start: 540, end: 1080 }]).run({ fixed: [], activities: [] });

beforeEach(async () => {
  const opened = await openDb(new IDBFactory());
  if (!opened.ok) throw new Error('banco');
  db = opened.value;
  clock = createFakeClock(T0);
  await seedInitialTypes(db, T0);
});
afterEach(() => db.close());

describe('tarefas do dia', () => {
  it('RN-50: título de até 80 caracteres, sem vazio; 81 é recusado e nada é gravado', async () => {
    expect(await saveTask(null, { title: '   ', date: TODAY, start: null, minutes: null }, options())).toMatchObject({ problem: 'title-empty' });
    expect(await saveTask(null, { title: 'a'.repeat(81), date: TODAY, start: null, minutes: null }, options())).toMatchObject({ problem: 'title-too-long' });
    expect(await all()).toEqual([]);
    await add('a'.repeat(80));
    expect(await all()).toHaveLength(1);
  });

  it('RN-51: horário só fora dos fixos, mostrando as lacunas; encostar pode', async () => {
    await fixedOnSaturday();
    const over = await saveTask(null, { title: 'Banco', date: TODAY, start: 600, minutes: 30 }, options());
    expect(over).toMatchObject({ problem: 'over-fixed', gaps: [{ start: 0, end: 540 }, { start: 1080, end: 1440 }] });
    expect(await saveTask(null, { title: 'Banco', date: TODAY, start: 605, minutes: 30 }, options())).toMatchObject({ problem: 'start-grid' });
    expect(await saveTask(null, { title: 'Banco', date: TODAY, start: 1425, minutes: 30 }, options())).toMatchObject({ problem: 'past-midnight' });
    await add('Antes', TODAY, 510);
    await add('Depois', TODAY, 1080);
    expect(await titles()).toEqual(['Antes', 'Depois']);
  });

  it('RN-52: sem horário no topo por ordem de cadastro; subir e descer reordenam e têm inverso', async () => {
    await add('Com hora', TODAY, 480);
    await add('A');
    await add('B');
    await add('C');
    expect(await titles()).toEqual(['A', 'B', 'C', 'Com hora']);
    const up = done(await reorderTask(await idOf('C'), -1, options()));
    expect(await titles()).toEqual(['A', 'C', 'B', 'Com hora']);
    done(await reorderTask(await idOf('A'), -1, options())); // ponta: nada muda
    expect(await titles()).toEqual(['A', 'C', 'B', 'Com hora']);
    expect(await up.undo()).toBe('undone');
    expect(await titles()).toEqual(['A', 'B', 'C', 'Com hora']);
  });

  it('RN-61: remover, editar e concluir devolvem o inverso, que repõe o registro exato', async () => {
    await add('Boleto');
    const [before] = await all();
    const removed = done(await removeTask(before!.id, options()));
    expect(await all()).toEqual([]);
    expect(await removed.undo()).toBe('undone');
    expect(await all()).toEqual([before]);
    clock.advance(60);
    const edited = done(await saveTask(before!.id, { title: 'Pagar boleto', date: TODAY, start: 600, minutes: 45 }, options()));
    expect((await all())[0]).toMatchObject({ title: 'Pagar boleto', start: 600, minutes: 45, position: null });
    expect(await edited.undo()).toBe('undone');
    expect(await all()).toEqual([before]);
    const marked = done(await setTaskDone(before!.id, true, options()));
    expect((await all())[0]).toMatchObject({ done: true, doneAt: T0 + 60 });
    expect(await marked.undo()).toBe('undone');
    expect(await all()).toEqual([before]);
  });

  it('criar e desfazer sem mudança no meio remove a tarefa', async () => {
    const added = await add('Boleto', TODAY, 600);
    expect(await added.undo()).toBe('undone');
    expect(await all()).toEqual([]);
  });

  it('o inverso recusa se a tarefa mudou depois', async () => {
    const added = await add('Boleto');
    done(await setTaskDone(await idOf('Boleto'), true, options()));
    expect(await added.undo()).not.toBe('undone');
    expect(await all()).toHaveLength(1);
  });

  it('RN-53: pendente de dia passado não migra sozinha; mover para hoje mantém o horário livre ou o retira', async () => {
    await add('Ontem', '2025-12-19', 600);
    await add('Cedo', '2025-12-19', 480);
    await add('Já existe');
    await fixedOnSaturday();
    expect(pendingTasks(await all(), TODAY).map((t) => t.title)).toEqual(['Cedo', 'Ontem']);
    expect(await titles()).toEqual(['Já existe']);
    const task = async (title: string) => (await all()).find((t) => t.title === title)!;
    expect(done(await moveTaskToToday(await task('Ontem'), options())).droppedTime).toBe(true);
    expect(done(await moveTaskToToday(await task('Cedo'), options())).droppedTime).toBe(false);
    expect(await titles()).toEqual(['Já existe', 'Ontem', 'Cedo']);
    expect(pendingTasks(await all(), TODAY)).toEqual([]);
  });

  it('RN-54: a tarefa é de uma data só: não aparece na semana seguinte', async () => {
    await add('Remédio');
    expect(await titles('2025-12-27')).toEqual([]);
  });
});

describe('limpeza de concluídas com relógio simulado', () => {
  const home = async () => {
    const r = await loadHomeTasks(options());
    if (!r.ok) throw new Error('leitura');
    if (r.value.unsaved) await markCleanupShown(options()); // como a tela, ao desenhar o aviso
    return r.value;
  };
  const complete = async (title: string) => {
    await add(title);
    done(await setTaskDone(await idOf(title), true, options()));
  };

  it('RN-53: avisa 7 dias antes e só apaga depois do aviso, com 90 dias; pendente nunca é apagada', async () => {
    await complete('Velha');
    await add('Aberta');
    clock.set(T0 + 82 * DAY);
    expect((await home()).warning).toBeNull();
    clock.set(T0 + 83 * DAY);
    expect((await home()).warning).toEqual({ count: 1, days: 7 });
    clock.set(T0 + 90 * DAY - 1);
    expect(await purgeDoneTasks(options())).toBe(0);
    expect((await home()).warning).toEqual({ count: 1, days: 1 });
    clock.set(T0 + 90 * DAY);
    expect(await purgeDoneTasks(options())).toBe(1);
    expect((await all()).map((t) => t.title)).toEqual(['Aberta']);
  });

  it('RN-53: sem aviso nada é apagado, mesmo muito depois; o prazo conta a partir do aviso', async () => {
    await complete('Velha');
    clock.set(T0 + 400 * DAY);
    expect(await purgeDoneTasks(options())).toBe(0);
    expect((await home()).warning).toEqual({ count: 1, days: 7 });
    clock.advance(7 * DAY - 1);
    expect(await purgeDoneTasks(options())).toBe(0);
    clock.advance(1);
    expect(await purgeDoneTasks(options())).toBe(1);
  });

  it('RN-53: aviso lido mas não desenhado não conta prazo', async () => {
    await complete('Velha');
    clock.set(T0 + 100 * DAY);
    expect(await loadHomeTasks(options())).toMatchObject({ ok: true, value: { unsaved: true, warning: { count: 1, days: 7 } } });
    clock.advance(30 * DAY);
    expect(await purgeDoneTasks(options())).toBe(0);
    expect(await all()).toHaveLength(1);
  });

  it('RN-53: aba somente leitura não grava o aviso nem apaga', async () => {
    await complete('Velha');
    clock.set(T0 + 100 * DAY);
    const readOnly = { clock, open: async () => ok({ ...db, hooks: { canWrite: () => false, afterWrite: () => undefined } }) };
    const r = await loadHomeTasks(readOnly);
    expect(r).toMatchObject({ ok: true, value: { warning: null } });
    const device = await runTransaction(db, [], 'readonly', (tx) => tx.device());
    expect(device).toEqual(ok({}));
    expect(await saveTask(null, { title: 'x', date: TODAY, start: null, minutes: null }, readOnly)).toMatchObject({ problem: 'read-only' });
    expect(await purgeDoneTasks(readOnly)).toBe(0);
  });
});
