// T-055: validador de importação por lista de permissão (RN-71, RN-72, RN-62, SEC-07..11, SEC-14, D-48).
// As fixtures hostis por categoria são da T-056; aqui fica um caso por regra.
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createTaskUseCase, removeTaskUseCase, setTaskDoneUseCase } from '../../src/app/usecases/task-use-cases';
import { LIMITS } from '../../src/domain/limits';
import { nextPosition } from '../../src/domain/rules/tasks';
import { textProblem } from '../../src/domain/text';
import { IMPORT_WARNING_CODES } from '../../src/domain/model/import-error';
import type { AppState } from '../../src/domain/model/types';
import { openDb } from '../../src/persistence/db';
import type { DataDb } from '../../src/persistence/db';
import { canonicalize, readAll, replaceAll, validate, validateBackupText } from '../../src/persistence/exchange';
import { seedInitialTypes } from '../../src/persistence/repositories';
import { createFakeClock } from '../../src/platform/clock';
import { T0, aFixed, aTask, aType, anActivity, anItem } from './data-fixtures';
import { HEADER, v1State } from './export-fixtures';

const fixture = (name: string): string => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const V1 = fixture('export-v1.json');

async function open(): Promise<DataDb> {
  const r = await openDb(new IDBFactory());
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
}

function accepted(text: string): { state: AppState; warnings: Record<string, number> } {
  const r = validateBackupText(text);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return { state: r.value.backup.state, warnings: r.value.warnings };
}

const rejected = (text: string): string[] => {
  const r = validateBackupText(text);
  return r.ok ? [] : r.error.map((e) => `${e.code}@${e.path}`);
};

const fileOf = (patch: Partial<AppState>): string => canonicalize({ ...v1State(), ...patch }, HEADER);

/** v1 com o JSON alterado à mão. */
function edited(edit: (file: any) => void): string {
  const file = JSON.parse(V1);
  edit(file);
  return JSON.stringify(file);
}

describe.each(['export-v1.json', 'export-max.json'])('%s', (name) => {
  it('passa e volta byte a byte, direto e depois de gravar no banco', async () => {
    const text = fixture(name);
    const { state } = accepted(text);
    expect(canonicalize(state, HEADER) === text).toBe(true);
    const db = await open();
    expect((await replaceAll(db, state, null)).ok).toBe(true);
    const read = await readAll(db);
    expect(read.ok && canonicalize(read.value, HEADER) === text).toBe(true);
  }, 60_000);
});

describe('versão, migração e esquema', () => {
  it('confere formato e versão antes de qualquer outro campo', () => {
    expect(rejected(edited((f) => { f.format = 'outro'; f.extra = 1; }))).toEqual(['BAD_FORMAT@format']);
    for (const version of [0, 2, 1.5, '1', undefined]) {
      expect(rejected(edited((f) => { f.schemaVersion = version; f.data = null; }))).toEqual(['UNSUPPORTED_VERSION@schemaVersion']);
    }
  });

  it('limita o tamanho em bytes antes de interpretar', () => {
    expect(rejected(' '.repeat(LIMITS.importFileMaxBytes + 1))).toEqual(['FILE_TOO_LARGE@']);
    expect(rejected('é'.repeat(LIMITS.importFileMaxBytes / 2 + 1))).toEqual(['FILE_TOO_LARGE@']);
  });

  it('recusa o que não é JSON, inclusive com BOM', () => {
    for (const text of ['', '{', '\uFEFF' + V1]) expect(rejected(text)).toEqual(['NOT_JSON@']);
    expect(rejected('[]')).toEqual(['BAD_FORMAT@']);
  });

  it('recusa árvore funda demais e chave proibida em qualquer nível', () => {
    expect(rejected(edited((f) => { f.data.usage.phrasesTotal = [[[[[[[[1]]]]]]]]; }))).toEqual(['TOO_DEEP@']);
    expect(rejected('['.repeat(10_000) + ']'.repeat(10_000))).toEqual(['TOO_DEEP@']);
    for (const key of ['__proto__', 'constructor', 'prototype']) {
      expect(rejected(V1.replace('"phrasesTotal"', `"${key}":{},"phrasesTotal"`))).toEqual(['FORBIDDEN_KEY@']);
    }
  });
});

describe('limite de comprimento antes de normalizar (SEC-08)', () => {
  // Não está em NFC: se `normalize` rodasse antes do limite, o código seria TEXT_NOT_NORMALIZED. Sem medir tempo.
  const hostile = 'a' + '\u0301'.repeat(1000) + '\u0316'.repeat(1000);

  it('recusa pelo comprimento o título com marcas combinantes', () => {
    expect(rejected(edited((f) => { f.data.tasks[0].title = hostile; }))).toEqual(['OUT_OF_RANGE@data.tasks[0].title']);
  });

  it('não recusa o texto no máximo com 2 unidades UTF-16 por ponto de código', () => {
    expect(textProblem('\u{1F3CA}'.repeat(80), 1, 80)).toBeNull();
    expect(textProblem('\u{1F3CA}'.repeat(81), 1, 80)).toBe('OUT_OF_RANGE');
  });
});

describe('entrada direta e listas grandes', () => {
  it('validate também confere a árvore', () => {
    const raw: unknown = JSON.parse(V1.replace('"phrasesTotal"', '"__proto__":{},"phrasesTotal"'));
    expect(validate(raw)).toEqual({ ok: false, error: [{ code: 'FORBIDDEN_KEY', path: '' }] });
  });

  it('nextPosition não estoura a pilha', () => {
    const tasks = Array.from({ length: 300_000 }, (_, i) => aTask({ id: i + 1, position: i + 1 }));
    expect(nextPosition(tasks, tasks[0]!.date)).toBe(300_001);
  });
});

describe('lista de permissão e tudo-ou-nada', () => {
  it.each([
    ['campo desconhecido', edited((f) => { f.data.types[0].segredo = 1; }), 'UNKNOWN_KEY@data.types[0]'],
    ['campo faltante', edited((f) => { delete f.data.tasks[0].done; }), 'MISSING_KEY@data.tasks[0].done'],
    ['tipo errado', edited((f) => { f.data.fixed = {}; }), 'WRONG_TYPE@data.fixed'],
    ['enumeração', edited((f) => { f.data.types[0].colorId = 'red;background:url(x)'; }), 'INVALID_ENUM@data.types[0].colorId'],
    ['cabeçalho', edited((f) => { f.exportedAt = 'ontem'; }), 'INVALID_DATE@exportedAt'],
    ['contador incoerente', edited((f) => { f.data.meta.counters.session = 0; }), 'COUNTER_BEHIND@data.weeks[0].sessions[0].id'],
    ['tipo inexistente', edited((f) => { f.data.fixed[0].typeId = 99; }), 'DANGLING_REF@data.fixed[0].typeId'],
    ['atividade inexistente', edited((f) => { f.data.weeks[0].sessions[0].activityId = 99; }), 'DANGLING_REF@data.weeks[0].sessions[0].activityId'],
    ['lembrete sem tipo', edited((f) => { f.data.settings.reminders[0].typeId = 99; }), 'DANGLING_REF@data.settings.reminders[0].typeId'],
    ['id repetido', fileOf({ fixed: [aFixed(), aFixed()] }), 'DUPLICATE_ID@data.fixed[1].id'],
    ['nome repetido', fileOf({ types: [aType(), aType({ id: 2, name: 'trabalho', isDefault: true })] }), 'DUPLICATE_NAME@data.types[1].name'],
    ['sem tipo padrão', fileOf({ types: [aType(), aType({ id: 2, name: 'Outros' })] }), 'DEFAULT_TYPE_INVALID@data.types'],
    ['posição repetida', fileOf({ tasks: [aTask(), aTask({ id: 2 })] }), 'BAD_POSITION@data.tasks[1].position'],
    ['lacuna na subrotina', fileOf({ subroutineItems: [anItem({ position: 2 })] }), 'BAD_POSITION@data.subroutine.items[0].position'],
    ['par sozinho', fileOf({ fixed: [aFixed({ pairId: 1 })] }), 'BAD_PAIR@data.fixed'],
  ])('%s', (_name, text, expected) => {
    expect(rejected(text)).toContain(expected);
  });

  it('limita a quantidade, sem contar atividade arquivada nem tarefa concluída', () => {
    const many = <T>(n: number, build: (id: number) => T): T[] => Array.from({ length: n }, (_, i) => build(i + 1));
    const counters = { ...v1State().counters, fixed: 61, activity: 100, task: 6000 };
    expect(rejected(fileOf({ counters, fixed: many(LIMITS.fixedMax + 1, (id) => aFixed({ id })) }))).toEqual(['LIMIT_EXCEEDED@data.fixed']);
    expect(rejected(fileOf({ counters, activities: many(LIMITS.activitiesMax + 1, (id) => anActivity({ id })) })))
      .toEqual(['LIMIT_EXCEEDED@data.activities']);
    expect(rejected(fileOf({ counters, tasks: many(LIMITS.activeTasksMax + 1, (id) => aTask({ id, position: id })) })))
      .toEqual(['LIMIT_EXCEEDED@data.tasks']);
    const done = many(5001, (id) => aTask({ id, position: id, done: true, doneAt: T0 }));
    const archived = many(50, (id) => anActivity({ id, ...(id > 1 ? { archived: true as const } : {}) }));
    expect(accepted(fileOf({ counters, tasks: done, activities: archived })).state.tasks).toHaveLength(5001); // M4 da T-054
  });

  it('não ecoa valor nem nome de campo do arquivo e devolve no máximo 20 erros', () => {
    const marker = 'SEGREDO<script>';
    const r = validateBackupText(edited((f) => {
      f.data.types[0].name = marker.repeat(1000);
      f.data.types[0].colorId = marker;
      f.data.usage[marker] = marker;
      f.exportedAt = marker;
      f.data.tasks = Array.from({ length: 500 }, () => ({ [marker]: marker }));
    }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toHaveLength(20);
    expect(JSON.stringify(r.error)).not.toContain('SEGREDO');
  });

  it('não altera a entrada de outros objetos: protótipo global intacto', () => {
    rejected(V1.replace('"phrasesTotal"', '"__proto__":{"poluido":1},"phrasesTotal"'));
    expect(({} as Record<string, unknown>).poluido).toBeUndefined();
  });
});

describe('sobreposição nunca rejeita (RN-62)', () => {
  it('conta avisos no export-max', () => {
    const { warnings } = accepted(fixture('export-max.json'));
    for (const code of IMPORT_WARNING_CODES.filter((c) => c !== 'SAME_DAY_NOT_MANUAL')) expect(warnings[code]).toBeGreaterThan(0);
  });
});

describe('o que o app produz é aceito', () => {
  it('desfazer a remoção de tarefa não repete posição (M5 da T-054)', async () => {
    const db = await open();
    expect((await seedInitialTypes(db, T0)).ok).toBe(true);
    const deps = { db, clock: createFakeClock(T0) };
    const add = (title: string) => createTaskUseCase(deps, { title, date: '2026-12-21', start: null, minutes: null });
    await add('a').run([]);
    const second = (await add('b').run([])).find((t) => t.title === 'b')!;
    const remove = removeTaskUseCase(deps, second.id);
    const inverse = remove.inverse([]);
    await remove.run([]);
    await add('c').run([]);
    const back = await inverse.run([]);
    expect(back.map((t) => t.position).sort()).toEqual([1, 2, 3]);
    const state = await readAll(db);
    if (!state.ok) throw new Error(state.error.code);
    accepted(canonicalize(state.value, HEADER));
  });

  it.each(['remoção', 'conclusão'])('desfazer a %s no teto de ativas é recusado e nada muda', async (step) => {
    const db = await open();
    const tasks = Array.from({ length: LIMITS.activeTasksMax }, (_, i) => aTask({ id: i + 1, position: i + 1 }));
    const state = { ...v1State(), tasks, counters: { ...v1State().counters, task: tasks.length } };
    expect((await replaceAll(db, state, null)).ok).toBe(true);
    const deps = { db, clock: createFakeClock(T0) };
    const useCase = step === 'remoção' ? removeTaskUseCase(deps, 1) : setTaskDoneUseCase(deps, 1, true);
    const inverse = useCase.inverse([]);
    await useCase.run([]);
    await createTaskUseCase(deps, { title: 'nova', date: '2026-12-21', start: null, minutes: null }).run([]);
    const before = await readAll(db);
    await expect(inverse.run([])).rejects.toMatchObject({ code: 'LIMIT' });
    expect(await readAll(db)).toEqual(before);
  });
});
