// Tela Tipos, camada app (T-036; RF-12, RN-12, RN-41, RN-42, D-49): validação por campo, gravação e remoção com destino.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadTypes,
  newTypeDraft,
  removeType,
  saveType,
  typeDraft,
  typeDraftErrors,
  type TypeDraft,
  type Types,
} from '../../src/app/routine-types';
import { openDb, runTransaction, type DataDb } from '../../src/persistence/db';
import { createFakeClock } from '../../src/platform/clock';
import { aWeek, T0 } from './data-fixtures';

let db: DataDb;
const clock = createFakeClock(T0);
const open = async () => ({ ok: true as const, value: db });

async function load(): Promise<Types> {
  const r = await loadTypes(clock, open);
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
}

const draft = (values: Partial<TypeDraft>): TypeDraft => ({ ...newTypeDraft(), name: 'Idiomas', ...values });

beforeEach(async () => {
  const opened = await openDb(new IDBFactory());
  if (!opened.ok) throw new Error('abrir falhou');
  db = opened.value;
});

describe('tela Tipos: validação do formulário', () => {
  it('RN-41a: nome vazio, invisível, longo, com caractere proibido ou repetido; o próprio nome vale na edição', async () => {
    const { state } = await load();
    const name = (value: string, editing: number | null = null) => typeDraftErrors(draft({ name: value }), state.types, editing).name;
    for (const invisible of ['', '   ', '\u200B', '\u3164', '\u2800', '\u00AD\u2060']) expect(name(invisible)).toBe('name-empty');
    expect(name('a'.repeat(30))).toBeNull();
    expect(name('a'.repeat(31))).toBe('name-too-long');
    expect(name('a\u202Eb')).toBe('name-chars');
    expect(name('  treino ')).toBe('name-taken');
    for (const lookalike of ['Trei\u200Bno', 'Trei\u00ADno', 'Treino\u3164', 'Treino \u200B']) expect(name(lookalike)).toBe('name-taken');
    expect(name('Treino', 3)).toBeNull();
  });

  it('RN-12a: janela vazia, fim antes do início e sobreposição são apontadas na linha certa, em qualquer ordem', async () => {
    const windows = [
      { start: 1140, end: 1320 },
      { start: 600, end: 600 },
      { start: 480, end: null },
      { start: 1080, end: 1200 },
      { start: 1320, end: 1440 },
    ];
    expect(typeDraftErrors(draft({ windows }), [], null).windows).toEqual(['window-overlap', 'window-order', 'window-empty', null, null]);
  });
});

describe('tela Tipos: gravar e remover', () => {
  it('a primeira abertura grava os cinco iniciais; criar apara o nome e ordena as janelas; editar muda cor e ícone', async () => {
    const first = await load();
    expect(first.state.types).toHaveLength(5);
    expect(first.used.size).toBe(0);
    const windows = [
      { start: 1140, end: 1200 },
      { start: 420, end: 480 },
    ];
    expect((await saveType(first, null, draft({ name: '  Idiomas   novos ', windows }), clock, open)).ok).toBe(true);
    const second = await load();
    const created = second.state.types.at(-1)!;
    expect(created).toMatchObject({ name: 'Idiomas novos', colorId: 'slate', iconId: 'shapes', windows: [windows[1], windows[0]] });
    const edited = { ...typeDraft(created), colorId: 'green' as const, iconId: 'user' as const };
    expect((await saveType(second, created.id, edited, clock, open)).ok).toBe(true);
    expect((await load()).state.types.at(-1)).toMatchObject({ name: 'Idiomas novos', colorId: 'green', iconId: 'user' });
  });

  it('D-49a: tipo usado só na cópia de uma semana conta como em uso, exige destino e é reatribuído nela', async () => {
    await load();
    const week = aWeek({ sessions: [], suppressed: [] });
    const saved = await runTransaction(db, ['weeks'], 'readwrite', async (tx) => {
      const counted = await tx.advanceCounter('fixed', 1);
      if (!counted.ok) return counted;
      return tx.put('weeks', { ...week, fixedCopy: week.fixedCopy.map((c) => ({ ...c, typeId: 3 })) });
    });
    expect(saved.ok).toBe(true);
    const types = await load();
    expect([...types.used]).toEqual([3]);
    expect(await removeType(types, 3, null, clock, open)).toMatchObject({ ok: false, error: { code: 'DESTINATION_REQUIRED' } });
    expect((await removeType(types, 3, 4, clock, open)).ok).toBe(true);
    const after = await load();
    expect(after.state.types.map((t) => t.id)).toEqual([1, 2, 4, 5]);
    expect([...after.used]).toEqual([4]);
  });

  it('RN-42a: "Outros" não é removido nem com destino', async () => {
    const types = await load();
    expect(await removeType(types, 5, 1, clock, open)).toMatchObject({ ok: false, error: { code: 'DEFAULT_TYPE_PROTECTED' } });
  });
});
