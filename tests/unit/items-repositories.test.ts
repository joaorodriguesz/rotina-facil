// Repositórios de fixos e atividades com fake-indexeddb (T-024; RN-73, RN-66, RN-75, I-02, I-07, I-13, I-14).
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/domain/limits';
import type { NewActivityInput, NewFixedInput } from '../../src/persistence/repositories';
import {
  createActivity, createFixed, getActivity, getFixed, listActivities, listFixed, removeActivity, removeFixed, seedInitialTypes,
  updateActivity, updateFixed,
} from '../../src/persistence/repositories';
import { openDb, runTransaction } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import { decodeActivity, decodeFixedItem } from '../../src/persistence/decoders';
import { T0 } from './data-fixtures';

let db: DataDb;

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}
async function fails(p: Promise<{ ok: boolean; error?: unknown }>): Promise<{ code: string; issues?: { code: string; path: string }[]; details?: Record<string, number> }> {
  const r = await p;
  if (r.ok) throw new Error('era para falhar');
  return r.error as { code: string };
}

const fixedIn = (over: Partial<NewFixedInput> = {}): NewFixedInput => ({ title: 'Expediente', typeId: 1, days: [0, 1, 2, 3, 4], start: 540, end: 1080, ...over });
const activityIn = (over: Partial<NewActivityInput> = {}): NewActivityInput => ({
  title: 'Academia', typeId: 3, sessions: 3, sessionMinutes: 60, priority: 'media', window: { start: 1080, end: 1320 }, windowStrict: false, ...over,
});

beforeEach(async () => {
  const opened = await openDb(new IDBFactory());
  if (!opened.ok) throw new Error('abrir falhou');
  db = opened.value;
  await must(seedInitialTypes(db, T0));
});

describe('repositório de fixos', () => {
  it('RN-01: cria e lê o fixo idêntico, e o registro passa pelo decodificador', async () => {
    const [created] = await must(createFixed(db, fixedIn(), T0));
    expect(created).toMatchObject({ id: 1, title: 'Expediente', typeId: 1, days: [0, 1, 2, 3, 4], start: 540, end: 1080, pairId: null, createdAt: T0, updatedAt: T0 });
    const read = await must(getFixed(db, 1));
    expect(read).toEqual(created);
    const decoded = decodeFixedItem(read);
    expect(decoded.ok && decoded.value).toEqual(created);
    expect(await must(listFixed(db))).toEqual([created]);
  });

  it('RN-66a: fixo noturno vira dois registros, cada metade com o pairId = menor id', async () => {
    const pair = await must(createFixed(db, fixedIn({ title: 'Plantão', days: [6], start: 1320, end: 360 }), T0));
    expect(pair).toHaveLength(2);
    expect(pair.map((f) => [f.id, f.days, f.start, f.end, f.pairId])).toEqual([[1, [6], 1320, 1440, 1], [2, [0], 0, 360, 1]]);
    expect((await must(listFixed(db))).length).toBe(2);
  });

  it('RN-66a: "às 00:00" é 24:00 do mesmo dia, bloco único sem par', async () => {
    const out = await must(createFixed(db, fixedIn({ days: [2], start: 1320, end: 0 }), T0));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ end: 1440, pairId: null });
  });

  it('RN-73a: o 61º fixo é recusado com LIMIT_REACHED e nada é gravado', async () => {
    for (let i = 0; i < LIMITS.fixedMax; i += 1) await must(createFixed(db, fixedIn({ title: `F${i}` }), T0));
    const error = await fails(createFixed(db, fixedIn({ title: 'F61' }), T0));
    expect(error).toMatchObject({ code: 'LIMIT_REACHED', details: { count: 60, max: 60 } });
    expect((await must(listFixed(db))).length).toBe(60);
  });

  it('RN-73a: par noturno que passaria de 60 registros é recusado inteiro (nenhuma metade entra)', async () => {
    for (let i = 0; i < LIMITS.fixedMax - 1; i += 1) await must(createFixed(db, fixedIn({ title: `F${i}` }), T0));
    expect((await fails(createFixed(db, fixedIn({ days: [0], start: 1320, end: 360 }), T0))).code).toBe('LIMIT_REACHED');
    expect((await must(listFixed(db))).length).toBe(59);
  });

  it('I-02: typeId inexistente é recusado com DANGLING_REF e o contador não avança', async () => {
    const error = await fails(createFixed(db, fixedIn({ typeId: 99 }), T0));
    expect(error).toMatchObject({ code: 'INVALID_RECORD', issues: [{ code: 'DANGLING_REF', path: 'typeId' }] });
    const [ok] = await must(createFixed(db, fixedIn(), T0));
    expect(ok!.id).toBe(1);
  });

  it('RN-05a: horário fora da grade e fim antes do início sem par possível são recusados', async () => {
    expect((await fails(createFixed(db, fixedIn({ start: 545 }), T0))).code).toBe('INVALID_RECORD');
    expect((await fails(createFixed(db, fixedIn({ days: [] }), T0))).code).toBe('INVALID_RECORD');
    expect((await fails(createFixed(db, fixedIn({ start: 540, end: 540 }), T0))).code).toBe('INVALID_RECORD');
  });

  it('atualiza, mantém createdAt e id, e valida o novo tipo; atualizar o que não existe é NOT_FOUND', async () => {
    await must(createFixed(db, fixedIn(), T0));
    const up = await must(updateFixed(db, 1, { title: 'Novo', typeId: 2, end: 1020 }, T0 + 50));
    expect(up).toMatchObject({ id: 1, title: 'Novo', typeId: 2, end: 1020, createdAt: T0, updatedAt: T0 + 50 });
    expect((await fails(updateFixed(db, 1, { typeId: 99 }, T0 + 60))).code).toBe('INVALID_RECORD');
    expect((await fails(updateFixed(db, 7, { title: 'x' }, T0))).code).toBe('NOT_FOUND');
    const clockBehind = await must(updateFixed(db, 1, { title: 'Atrasado' }, T0 - 1000));
    expect(clockBehind.updatedAt).toBe(T0);
  });

  it('remove; ao remover uma metade do par a outra fica avulsa na mesma transação (I-14); ID não é reutilizado', async () => {
    await must(createFixed(db, fixedIn({ days: [6], start: 1320, end: 360 }), T0));
    await must(removeFixed(db, 1, T0 + 5));
    expect(await must(listFixed(db))).toMatchObject([{ id: 2, pairId: null, updatedAt: T0 + 5 }]);
    await must(removeFixed(db, 2, T0 + 6));
    expect((await fails(removeFixed(db, 2, T0))).code).toBe('NOT_FOUND');
    const [next] = await must(createFixed(db, fixedIn(), T0));
    expect(next!.id).toBe(3);
    expect(await must(getFixed(db, 1))).toBeNull();
  });
});

describe('repositório de atividades', () => {
  it('RN-02a: cria e lê a atividade idêntica, e o registro passa pelo decodificador', async () => {
    const created = await must(createActivity(db, activityIn(), T0));
    expect(created).toEqual({ ...activityIn(), id: 1, createdAt: T0, updatedAt: T0 });
    const read = await must(getActivity(db, 1));
    expect(read).toEqual(created);
    const decoded = decodeActivity(read);
    expect(decoded.ok && decoded.value).toEqual(created);
    expect(await must(listActivities(db))).toEqual([created]);
  });

  it('RN-73a: a 41ª atividade é recusada com LIMIT_REACHED e nada é gravado', async () => {
    for (let i = 0; i < LIMITS.activitiesMax; i += 1) await must(createActivity(db, activityIn({ title: `A${i}` }), T0));
    expect(await fails(createActivity(db, activityIn({ title: 'A41' }), T0))).toMatchObject({ code: 'LIMIT_REACHED', details: { count: 40, max: 40 } });
    expect((await must(listActivities(db))).length).toBe(40);
  });

  it('I-02: typeId inexistente é recusado com DANGLING_REF', async () => {
    expect(await fails(createActivity(db, activityIn({ typeId: 99 }), T0))).toMatchObject({ issues: [{ code: 'DANGLING_REF', path: 'typeId' }] });
  });

  it('I-13: windowStrict sem janela e duração fora da grade são recusados', async () => {
    expect((await fails(createActivity(db, activityIn({ window: null, windowStrict: true }), T0))).code).toBe('INVALID_RECORD');
    expect((await fails(createActivity(db, activityIn({ sessionMinutes: 50 }), T0))).code).toBe('INVALID_RECORD');
  });

  it('atualiza e remove; ID removido não é reutilizado', async () => {
    await must(createActivity(db, activityIn(), T0));
    const up = await must(updateActivity(db, 1, { sessions: 5, priority: 'alta' }, T0 + 9));
    expect(up).toMatchObject({ sessions: 5, priority: 'alta', createdAt: T0, updatedAt: T0 + 9 });
    expect((await fails(updateActivity(db, 8, { sessions: 2 }, T0))).code).toBe('NOT_FOUND');
    await must(removeActivity(db, 1));
    expect((await fails(removeActivity(db, 1))).code).toBe('NOT_FOUND');
    expect((await must(createActivity(db, activityIn(), T0))).id).toBe(2);
  });

  it('fixos e atividades têm contadores independentes', async () => {
    await must(createFixed(db, fixedIn(), T0));
    expect((await must(createActivity(db, activityIn(), T0))).id).toBe(1);
    await must(runTransaction(db, [], 'readonly', async (tx) => tx.counters()));
  });
});
