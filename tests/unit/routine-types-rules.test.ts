import { describe, expect, it } from 'vitest';
import { INITIAL_TYPE_PRESETS, isColorId, isIconId } from '../../src/domain/model/type-catalog';
import {
  buildInitialTypes,
  checkTypeName,
  checkTypeRemoval,
  checkTypeWindows,
  createRoutineType,
  reassignType,
  updateRoutineType,
} from '../../src/domain/rules/routine-types';
import { aFixed, anActivity, aType, T0 } from './data-fixtures';

const initial = buildInitialTypes([1, 2, 3, 4, 5], T0);
const byName = (n: string) => initial.find((t) => t.name === n)!;

describe('tipos iniciais (RN-40a, D-19, D-34)', () => {
  it('RN-40a: cinco tipos com cor e ícone do catálogo e exatamente um padrão "Outros"', () => {
    expect(initial.map((t) => t.name)).toEqual(['Trabalho', 'Estudos', 'Treino', 'Pessoal', 'Outros']);
    initial.forEach((t, i) => {
      expect(t.colorId).toBe(INITIAL_TYPE_PRESETS[i]!.colorId);
      expect(t.iconId).toBe(INITIAL_TYPE_PRESETS[i]!.iconId);
      expect(isColorId(t.colorId) && isIconId(t.iconId)).toBe(true);
    });
    expect(initial.filter((t) => t.isDefault).map((t) => t.name)).toEqual(['Outros']);
  });

  it('RN-12a: janelas padrão por tipo (Treino, Estudos, Pessoal, Trabalho sem janela, Outros)', () => {
    expect(byName('Treino').windows).toEqual([{ start: 360, end: 540 }, { start: 1020, end: 1260 }]);
    expect(byName('Estudos').windows).toEqual([{ start: 480, end: 720 }, { start: 1140, end: 1320 }]);
    expect(byName('Pessoal').windows).toEqual([{ start: 720, end: 1320 }]);
    expect(byName('Trabalho').windows).toEqual([]);
    expect(byName('Outros').windows).toEqual([{ start: 360, end: 1320 }]);
  });

  it('exige um ID por tipo inicial', () => {
    expect(() => buildInitialTypes([1, 2], T0)).toThrow(RangeError);
  });
});

describe('criar tipo (RN-41, D-48)', () => {
  const input = { name: 'Idiomas', colorId: 'blue', iconId: 'book-open' } as const;

  it('RN-41: cria tipo da pessoa, sem janela e sem marca de padrão', () => {
    const r = createRoutineType(initial, input, 6, T0 + 5);
    expect(r).toEqual({ ok: true, value: { id: 6, name: 'Idiomas', colorId: 'blue', iconId: 'book-open', isDefault: false, windows: [], createdAt: T0 + 5, updatedAt: T0 + 5 } });
  });

  it('RN-41: o 11º tipo é recusado com LIMIT_REACHED e o 10º passa', () => {
    const nine = Array.from({ length: 9 }, (_, i) => aType({ id: i + 1, name: `T${i}`, isDefault: i === 0 }));
    expect(createRoutineType(nine, input, 10, T0).ok).toBe(true);
    const ten = [...nine, aType({ id: 10, name: 'T9' })];
    expect(createRoutineType(ten, input, 11, T0)).toEqual({ ok: false, error: { code: 'LIMIT_REACHED', store: 'types', details: { count: 10, max: 10 } } });
  });

  it('RN-41: nome repetido sem diferenciar maiúsculas dá DUPLICATE_NAME', () => {
    for (const name of ['treino', 'TREINO', 'Treino']) {
      expect(checkTypeName(name, initial)).toEqual({ ok: false, error: { code: 'DUPLICATE_NAME', store: 'types' } });
    }
  });

  it('D-48: nome de 30 caracteres passa e de 31 não; vazio, com espaço nas pontas ou controle também não', () => {
    expect(checkTypeName('a'.repeat(30), []).ok).toBe(true);
    expect(checkTypeName('a'.repeat(31), [])).toMatchObject({ ok: false, error: { code: 'INVALID_RECORD', issues: [{ code: 'OUT_OF_RANGE', path: 'name' }] } });
    expect(checkTypeName('', [])).toMatchObject({ ok: false, error: { issues: [{ code: 'OUT_OF_RANGE' }] } });
    expect(checkTypeName(' x', [])).toMatchObject({ ok: false, error: { issues: [{ code: 'TEXT_NOT_NORMALIZED' }] } });
    expect(checkTypeName('a\nb', [])).toMatchObject({ ok: false, error: { issues: [{ code: 'CONTROL_CHARS' }] } });
  });

  it('D-48: conta pontos de código, não unidades UTF-16', () => {
    expect(checkTypeName('😀'.repeat(30), []).ok).toBe(true);
    expect(checkTypeName('😀'.repeat(31), []).ok).toBe(false);
  });

  it('RN-41: cor ou ícone fora do catálogo é recusado', () => {
    const r = createRoutineType(initial, { name: 'X', colorId: 'pink' as never, iconId: 'rocket' as never }, 6, T0);
    expect(r).toMatchObject({ ok: false, error: { issues: [{ code: 'INVALID_ENUM', path: 'colorId' }, { code: 'INVALID_ENUM', path: 'iconId' }] } });
  });
});

describe('janelas editáveis (RN-12a)', () => {
  it('RN-12a: aceita 0 a 4 janelas na grade, em ordem, encostando sem sobrepor', () => {
    expect(checkTypeWindows([]).ok).toBe(true);
    expect(checkTypeWindows([{ start: 0, end: 60 }, { start: 60, end: 120 }, { start: 600, end: 720 }, { start: 1380, end: 1440 }]).ok).toBe(true);
  });

  it.each([
    ['fora da grade', [{ start: 7, end: 60 }], 'NOT_IN_GRID'],
    ['início depois do fim', [{ start: 120, end: 60 }], 'BAD_WINDOWS'],
    ['início igual ao fim', [{ start: 60, end: 60 }], 'BAD_WINDOWS'],
    ['sobrepostas', [{ start: 60, end: 180 }, { start: 120, end: 240 }], 'BAD_WINDOWS'],
    ['fora de ordem', [{ start: 600, end: 720 }, { start: 60, end: 120 }], 'BAD_WINDOWS'],
    ['fim depois de 24:00', [{ start: 60, end: 1500 }], 'OUT_OF_RANGE'],
    ['cinco janelas', [0, 1, 2, 3, 4].map((i) => ({ start: i * 120, end: i * 120 + 60 })), 'OUT_OF_RANGE'],
  ] as const)('RN-12a: recusa janela %s', (_n, windows, code) => {
    const r = checkTypeWindows(windows);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.issues?.[0]?.code).toBe(code);
  });
});

describe('editar tipo (RN-41, RN-12a)', () => {
  it('RN-41: renomeia, recolore e troca o ícone, e só então mexe em updatedAt', () => {
    const r = updateRoutineType(initial, 3, { name: 'Academia', colorId: 'orange', iconId: 'user' }, T0 + 9);
    expect(r).toMatchObject({ ok: true, value: { id: 3, name: 'Academia', colorId: 'orange', iconId: 'user', createdAt: T0, updatedAt: T0 + 9 } });
  });

  it('RN-41: patch sem mudança devolve o mesmo registro, sem tocar em updatedAt', () => {
    const same = updateRoutineType(initial, 3, { name: 'Treino', windows: byName('Treino').windows.map((w) => ({ ...w })) }, T0 + 9);
    expect(same).toEqual({ ok: true, value: byName('Treino') });
    if (same.ok) expect(same.value.updatedAt).toBe(T0);
  });

  it('RN-41: renomear para o próprio nome em outra caixa vale; para o nome de outro tipo não', () => {
    expect(updateRoutineType(initial, 3, { name: 'TREINO' }, T0 + 1).ok).toBe(true);
    expect(updateRoutineType(initial, 3, { name: 'estudos' }, T0 + 1)).toMatchObject({ ok: false, error: { code: 'DUPLICATE_NAME' } });
  });

  it('RN-12a: edita as janelas; janela inválida é recusada e o tipo inexistente dá NOT_FOUND', () => {
    expect(updateRoutineType(initial, 1, { windows: [{ start: 540, end: 720 }] }, T0 + 1)).toMatchObject({ ok: true, value: { windows: [{ start: 540, end: 720 }] } });
    expect(updateRoutineType(initial, 1, { windows: [{ start: 720, end: 540 }] }, T0 + 1).ok).toBe(false);
    expect(updateRoutineType(initial, 99, { name: 'X' }, T0)).toMatchObject({ ok: false, error: { code: 'NOT_FOUND', key: 99 } });
  });

  it('RN-41: "Outros" pode ser renomeado e continua sendo o padrão', () => {
    const r = updateRoutineType(initial, 5, { name: 'Diversos' }, T0 + 1);
    expect(r).toMatchObject({ ok: true, value: { name: 'Diversos', isDefault: true } });
  });
});

describe('remover tipo (RN-42a, D-49)', () => {
  it('RN-42a: "Outros" não pode ser removido', () => {
    expect(checkTypeRemoval(initial, 5, 1, true)).toMatchObject({ ok: false, error: { code: 'DEFAULT_TYPE_PROTECTED' } });
  });

  it('RN-42a: em uso exige destino; sem uso, o destino é opcional', () => {
    expect(checkTypeRemoval(initial, 3, undefined, true)).toMatchObject({ ok: false, error: { code: 'DESTINATION_REQUIRED' } });
    expect(checkTypeRemoval(initial, 3, undefined, false)).toMatchObject({ ok: true, value: { destination: null } });
    expect(checkTypeRemoval(initial, 3, 5, true)).toMatchObject({ ok: true, value: { removed: { id: 3 }, destination: { id: 5 } } });
  });

  it('RN-42a: destino igual ao removido ou inexistente é inválido; tipo inexistente dá NOT_FOUND', () => {
    expect(checkTypeRemoval(initial, 3, 3, true)).toMatchObject({ ok: false, error: { code: 'DESTINATION_INVALID' } });
    expect(checkTypeRemoval(initial, 3, 99, false)).toMatchObject({ ok: false, error: { code: 'DESTINATION_INVALID' } });
    expect(checkTypeRemoval(initial, 99, 1, false)).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });

  it('RN-42a: reatribui só os itens do tipo removido e deixa os outros idênticos', () => {
    const fixed = [aFixed({ id: 1, typeId: 3 }), aFixed({ id: 2, typeId: 1 })];
    const out = reassignType(fixed, 3, 5, T0 + 7);
    expect(out[0]).toEqual({ ...fixed[0]!, typeId: 5, updatedAt: T0 + 7 });
    expect(out[1]).toBe(fixed[1]);
    const acts = [anActivity({ id: 1, typeId: 3 })];
    expect(reassignType(acts, 3, 5, T0 + 7)[0]).toMatchObject({ typeId: 5, updatedAt: T0 + 7 });
  });
});
