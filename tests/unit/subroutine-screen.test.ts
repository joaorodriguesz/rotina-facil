// Subrotina na tela, camada app (T-051; RF-25, RN-77, RN-78, RF-17): texto, limite, "Desmarcar todos" e desfazer.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { addItem, editItem, itemTextProblem, loadProgress, loadTypeItems, removeItem, setItemDone, uncheckAll, type ItemOutcome } from '../../src/app/subroutine';
import { openDb, type DataDb } from '../../src/persistence/db';
import { seedInitialTypes } from '../../src/persistence/repositories/types-repository';
import { createFakeClock } from '../../src/platform/clock';
import { T0 } from './data-fixtures';

let db: DataDb;
const clock = createFakeClock(T0);
const open = async () => ({ ok: true as const, value: db });
const options = { clock, open };

beforeEach(async () => {
  const opened = await openDb(new IDBFactory());
  if (!opened.ok) throw new Error('abrir falhou');
  db = opened.value;
  await seedInitialTypes(db, T0);
});

const done = async (work: Promise<ItemOutcome>) => {
  const outcome = await work;
  if (!outcome.ok) throw new Error(outcome.problem);
  return outcome.undo;
};
const list = async (typeId = 1) => {
  const r = await loadTypeItems(typeId, options);
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
};
const view = async (typeId = 1) => (await list(typeId)).map((i) => `${i.text}${i.done ? ':feito' : ''}`);

describe('subrotina na tela (T-051)', () => {
  it('RN-77a: texto vazio, invisível, longo ou proibido sai como motivo, sem gravar', async () => {
    for (const empty of ['', '   ', '\u200B', '\u3164']) expect(itemTextProblem(empty)).toBe('text-empty');
    expect(itemTextProblem('a'.repeat(81))).toBe('text-too-long');
    expect(itemTextProblem('a'.repeat(80))).toBeNull();
    expect(await addItem(1, ' ', options)).toEqual({ ok: false, problem: 'text-empty' });
    await done(addItem(1, 'a', options));
    expect(await editItem((await list())[0]!.id, 'a'.repeat(81), options)).toEqual({ ok: false, problem: 'text-too-long' });
    expect(await view()).toEqual(['a']);
  });

  it('RN-77a: o 31º item é recusado', async () => {
    for (let i = 1; i <= 30; i++) await done(addItem(1, `item ${i}`, options));
    expect(await addItem(1, 'extra', options)).toEqual({ ok: false, problem: 'limit' });
    expect(await view()).toHaveLength(30);
  });

  it('RN-78: desmarcar todos vale só para o tipo, num passo com desfazer', async () => {
    for (const [type, text] of [[1, 'a'], [1, 'b'], [1, 'c'], [2, 'x']] as const) await done(addItem(type, text, options));
    for (const item of [...(await list(1)).slice(0, 2), ...(await list(2))]) await done(setItemDone(item.id, true, options));
    const undo = await done(uncheckAll(1, options));
    expect(await view(1)).toEqual(['a', 'b', 'c']);
    expect(await view(2)).toEqual(['x:feito']);
    expect(await undo()).toBe('undone');
    expect(await view(1)).toEqual(['a:feito', 'b:feito', 'c']);
    const counts = await loadProgress(options);
    expect(counts.ok && counts.value.get(1)).toEqual({ pending: 1, total: 3 });
    expect(counts.ok && counts.value.get(3)).toBeUndefined();
  });

  it('apagar desfaz; desfazer depois de outra mudança no item é recusado; item sumido é avisado', async () => {
    await done(addItem(1, 'a', options));
    await done(addItem(1, 'b', options));
    const [a] = await list();
    const undo = await done(removeItem(a!.id, options));
    expect(await view()).toEqual(['b']);
    expect(await undo()).toBe('undone');
    expect(await view()).toEqual(['a', 'b']);
    const stale = await done(setItemDone(a!.id, true, options));
    await done(editItem(a!.id, 'outro', options));
    expect(await stale()).toBe('NO_CHANGE');
    expect(await view()).toEqual(['outro:feito', 'b']);
    expect(await setItemDone(999, true, options)).toEqual({ ok: false, problem: 'gone' });
    expect(await addItem(99, 'z', options)).toEqual({ ok: false, problem: 'type-gone' });
  });
});
