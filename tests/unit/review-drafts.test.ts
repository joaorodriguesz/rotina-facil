// T-033: montagem dos cartões, validação e confirmação da revisão (RF-05, RF-06). Frases fictícias.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  blankDraft, buildReview, cleanTitle, confirmDrafts, confirmEntry, discardEntry, phraseUnderstood, draftErrors, editDraft, loadReviewContext, needsAcceptance, overlapWarnings, refreshReview,
  splitMismatch, toReviewedItem,
  type Draft, type Review, type ReviewContext,
} from '../../src/app/review';
import { EMPTY_ENTRY, getEntry, setEntry } from '../../src/app/entry';
import { openDb, runTransaction, type DataDb } from '../../src/persistence/db';
import { createFixed, getUsage, loadItemsState, loadTypesState, removeType, seedInitialTypes, updateType } from '../../src/persistence/repositories';
import { createFakeClock } from '../../src/platform/clock';
import { T0 } from './data-fixtures';

const clock = createFakeClock(T0);
let db: DataDb;

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}
const context = (): Promise<ReviewContext> => must(loadReviewContext(db));
const review = async (text: string, answers = {}): Promise<Review> => buildReview(text, answers, await context(), clock);
const typeName = (r: Review, d: Draft) => r.context.types.find((t) => t.id === d.typeId)?.name;
const count = (store: 'types' | 'fixed' | 'activities') => must(runTransaction(db, [store], 'readonly', (tx) => tx.count(store)));

beforeEach(async () => {
  db = await must(openDb(new IDBFactory()));
});

describe('montagem dos cartões', () => {
  it('RN-32a: montar a revisão não grava nada, nem os tipos iniciais', async () => {
    const r = await review('trabalho seg a sex 9h às 18h; preciso ver a minha mãe');
    expect(r.context.stored).toBe(false);
    expect([r.drafts.length, r.unparsed.map((u) => u.excerpt)]).toEqual([1, ['preciso ver a minha mãe']]);
    expect([await count('types'), await count('fixed'), await count('activities')]).toEqual([0, 0, 0]);
  });

  it('RN-40a: tipo por palavra-chave ou "Outros", sempre marcado como deduzido (D-74)', async () => {
    const r = await review('academia 1h 3 vezes por semana; ler 30 min 2 vezes por semana');
    expect(r.drafts.map((d) => typeName(r, d))).toEqual(['Treino', 'Outros']);
    for (const d of r.drafts) expect(d.notes.some((n) => n.code === 'type-deduced')).toBe(true);
  });

  it('usa o tipo gravado, não a prévia: tipo renomeado deixa de casar', async () => {
    const state = await must(seedInitialTypes(db, T0));
    await must(updateType(db, state.types.find((t) => t.name === 'Treino')!.id, { name: 'Esporte' }, T0));
    const r = await review('academia 1h 3 vezes por semana');
    expect(r.context.stored).toBe(true);
    expect(typeName(r, r.drafts[0]!)).toBe('Outros');
  });

  it('RN-02a: avisos de arredondamento somem quando a pessoa edita o campo', async () => {
    const r = await review('faculdade terça e quinta 19h07 às 22h');
    const d = r.drafts[0]!;
    expect(d.notes).toContainEqual({ field: 'start', code: 'rounded', from: 1147, to: 1140 });
    expect(d.excerpt).toBe('faculdade terça e quinta 19h07 às 22h');
    expect(editDraft(d, { start: 1155 }).notes.some((n) => n.field === 'start')).toBe(false);
    expect(editDraft(d, { title: 'x' }).notes).toEqual(d.notes);
  });

  it('total semanal com divisão desigual é avisado (RN-14a)', async () => {
    const r = await review('estudar 105 min por semana');
    expect(r.drafts[0]!.notes).toContainEqual({ field: 'minutes', code: 'split', parts: [60, 45], requested: 105 });
  });

  it('RN-14a: total diferente do pedido exige aceite; valor exato dispensa e mudar pede de novo (D-80)', async () => {
    const d = (await review('estudar 105 min por semana')).drafts[0]!;
    expect(splitMismatch(d)).toEqual({ requested: 105, sessions: 2, minutes: 60, total: 120 });
    expect(needsAcceptance(d)).toBe(true);
    const accepted = editDraft(d, { splitAccepted: true });
    expect(needsAcceptance(accepted)).toBe(false);
    expect(needsAcceptance(editDraft(accepted, { minutes: 75 }))).toBe(true);
    const exact = editDraft(accepted, { sessions: 1, minutes: 105 });
    expect([splitMismatch(exact), needsAcceptance(exact)]).toEqual([null, false]);
  });

  it('RN-14a: o pedido mostrado é o que a pessoa disse, antes da grade', async () => {
    const d = (await review('estudar 100 min por semana')).drafts[0]!;
    expect(splitMismatch(d)).toMatchObject({ requested: 100, total: 120 });
  });

  it('usa as respostas às perguntas', async () => {
    const r = await review('academia às 6', { '0:days': '0,2', '0:start': 1080, '0:duration': 60 });
    expect(r.drafts[0]).toMatchObject({ kind: 'fixed', days: [0, 2], start: 1080, end: 1140 });
    expect(draftErrors(r.drafts[0]!)).toEqual([]);
  });
});

describe('validação', () => {
  it('cadastro manual em branco não supõe nada além de "Outros" e prioridade média', async () => {
    const { types } = await context();
    expect(draftErrors(blankDraft(0, 'fixed', '', types))).toEqual(['title-empty', 'days-empty', 'start-empty', 'end-empty']);
    expect(draftErrors(blankDraft(1, 'activity', '', types))).toEqual(['title-empty', 'minutes-empty', 'sessions-empty']);
  });

  it('RN-66a: fim antes do início só vale atravessando a meia-noite', async () => {
    const { types } = await context();
    const d = editDraft(blankDraft(0, 'fixed', '', types), { title: 'Plantão', days: [4], start: 1320, end: 360 });
    expect(draftErrors(d)).toEqual([]);
    expect(draftErrors(editDraft(d, { start: 600, end: 540 }))).toEqual(['end-not-after-start']);
    expect(draftErrors(editDraft(d, { start: 600, end: 600 }))).toEqual(['end-not-after-start']);
  });

  it('título: limite de 80, controle recusado e espaços arrumados', async () => {
    const { types } = await context();
    const d = editDraft(blankDraft(0, 'activity', '', types), { minutes: 30, sessions: 1 });
    expect(draftErrors(editDraft(d, { title: 'a'.repeat(81) }))).toEqual(['title-too-long']);
    expect(draftErrors(editDraft(d, { title: 'a\u202Eb' }))).toEqual(['title-chars']);
    expect(cleanTitle('  Ler\t um   pouco ')).toBe('Ler um pouco');
    expect(toReviewedItem(editDraft(d, { title: ' Ler ', period: 'noite', strict: true }))).toMatchObject({
      title: 'Ler', window: { start: 1080, end: 1320 }, windowStrict: true,
    });
    expect(toReviewedItem(editDraft(d, { title: 'Ler', strict: true }))).toMatchObject({ window: null, windowStrict: false });
  });

  it('nome só com caracteres invisíveis é recusado', async () => {
    const { types } = await context();
    const d = editDraft(blankDraft(0, 'activity', '', types), { minutes: 30, sessions: 1 });
    for (const title of ['\u200B', '\u3164', '\u200B\u3164', '\u200D', '\u2060', '\u00AD', '\u2800', '\u115F \uFFA0']) {
      expect(draftErrors(editDraft(d, { title })), JSON.stringify(title)).toEqual(['title-empty']);
    }
    expect(draftErrors(editDraft(d, { title: 'a\u200B' }))).toEqual([]);
  });

  it('RN-05a: avisa fixo sobreposto e duplicado, entre rascunhos e contra o gravado', async () => {
    const r = await review('trabalho seg 9 às 18; reunião seg das 14h às 15h; trabalho terça 9 às 18');
    expect([...overlapWarnings(r.drafts, [])]).toEqual([[0, 'conflict'], [1, 'conflict']]);
    const state = await must(seedInitialTypes(db, T0));
    const work = state.types.find((t) => t.name === 'Trabalho')!.id;
    await must(createFixed(db, { title: 'Trabalho', typeId: work, days: [1], start: 540, end: 1080 }, T0));
    const again = await review('trabalho terça 9 às 18');
    expect(overlapWarnings(again.drafts, again.context.fixed).get(0)).toBe('duplicate');
  });
});

describe('confirmar', () => {
  it('RN-75a: grava os tipos iniciais e todos os itens; o tipo é o da prévia', async () => {
    const r = await review('trabalho seg a sex 9h às 18h; academia 1h 3 vezes por semana');
    expect(await confirmDrafts(db, r.context, r.drafts, clock)).toEqual({ ok: true, value: 2 });
    const items = await must(loadItemsState(db));
    const types = (await must(loadTypesState(db))).types;
    const name = (id: number) => types.find((t) => t.id === id)?.name;
    expect([...items.fixed, ...items.activities].map((i) => [i.title, name(i.typeId)])).toEqual([['trabalho', 'Trabalho'], ['academia', 'Treino']]);
  });

  it('RN-73a e RN-75a: acima do limite nada é gravado', async () => {
    const text = Array.from({ length: 41 }, () => 'ler 30 min 1 vez por semana').join('\n');
    const r = await review(text);
    const out = await confirmDrafts(db, r.context, r.drafts, clock);
    expect(out.ok === false && [out.error.code, out.error.store]).toEqual(['LIMIT_REACHED', 'activities']);
    expect(await count('activities')).toBe(0);
  });
});

describe('tipos mudam com a revisão aberta (T-036)', () => {
  it('tipo removido vai para "Outros" como deduzido, mantendo as edições; "Confirmar" não grava sem a pessoa ver', async () => {
    const read = await review('academia 1h 3 vezes por semana');
    const edited = { ...read, drafts: [editDraft(read.drafts[0]!, { sessions: 2, typeId: 3 })] };
    await must(seedInitialTypes(db, T0));
    await must(removeType(db, 3, undefined, T0));
    const fresh = refreshReview(edited, await context());
    expect(fresh.typeRemoved).toBe(true);
    expect(fresh.review.drafts[0]).toMatchObject({ typeId: 5, sessions: 2 });
    expect(fresh.review.drafts[0]!.notes).toContainEqual({ field: 'type', code: 'type-deduced' });

    setEntry({ ...EMPTY_ENTRY, step: 'review', review: edited });
    expect(await confirmEntry(db, edited, 0, clock)).toEqual({ ok: false, error: { code: 'NOT_FOUND', store: 'types' } });
    expect(await count('activities')).toBe(0);
    expect(getEntry().review!.drafts[0]!.typeId).toBe(5);
    expect(await confirmEntry(db, getEntry().review!, 0, clock)).toEqual({ ok: true, value: 1 });
    setEntry(EMPTY_ENTRY);
  });

  it('primeiro uso: renomear o tipo e dar o nome antigo a outro não troca o tipo do rascunho', async () => {
    const read = await review('academia 1h 3 vezes por semana');
    await must(seedInitialTypes(db, T0));
    await must(updateType(db, 3, { name: 'Esporte' }, T0));
    await must(updateType(db, 4, { name: 'Treino' }, T0));
    expect(await confirmEntry(db, read, 0, clock)).toEqual({ ok: true, value: 1 });
    expect((await must(loadItemsState(db))).activities[0]!.typeId).toBe(3);
  });
});

describe('marcador entendida / não entendida (RF-23, D-36)', () => {
  const usage = () => must(getUsage(db));

  it('RN-35c: entendida só com até 1 pergunta, sem "Não entendi" e sem editar ou descartar item', async () => {
    const r = await review('academia 1h 3 vezes por semana; ler 30 min 2 vezes por semana');
    const [first, second] = r.drafts as [Draft, Draft];
    expect([phraseUnderstood(r, 0), phraseUnderstood(r, 1), phraseUnderstood(r, 2)]).toEqual([true, true, false]);
    expect(phraseUnderstood({ ...r, drafts: [editDraft(first, { minutes: 75 }), second] }, 0)).toBe(false);
    // editar e voltar ao valor lido não é edição
    expect(phraseUnderstood({ ...r, drafts: [editDraft(editDraft(first, { minutes: 75 }), { minutes: 60 }), second] }, 0)).toBe(true);
    expect(phraseUnderstood({ ...r, drafts: [first] }, 0)).toBe(false);
    const partial = await review('academia 1h 3 vezes por semana; preciso ver a minha mãe');
    expect(phraseUnderstood({ ...partial, unparsed: [] }, 0)).toBe(false);
  });

  it('RN-35c: aceitar a divisão do total não é editar', async () => {
    const r = await review('estudar 105 min por semana');
    expect(phraseUnderstood({ ...r, drafts: [editDraft(r.drafts[0]!, { splitAccepted: true })] }, 0)).toBe(true);
  });

  it('confirmar conta uma vez; gravação recusada não conta', async () => {
    const r = await review('academia 1h 3 vezes por semana');
    expect(await confirmEntry(db, r, 0, clock)).toEqual({ ok: true, value: 1 });
    await expect.poll(usage).toEqual({ phrasesTotal: 1, phrasesUnderstood: 1 });
    const broken = { ...r, drafts: [editDraft(r.drafts[0]!, { typeId: 999 })] };
    const stored = { ...broken, context: await context() };
    expect((await confirmEntry(db, stored, 0, clock)).ok).toBe(false);
    expect(await usage()).toEqual({ phrasesTotal: 1, phrasesUnderstood: 1 });
  });

  it('contador que falha não impede a confirmação', async () => {
    const r = await review('academia 1h 3 vezes por semana');
    await new Promise<void>((resolve) => {
      const tx = db.idb.transaction('kv', 'readwrite');
      tx.objectStore('kv').put({ phrasesTotal: 'x' }, 'usage');
      tx.oncomplete = () => resolve();
    });
    expect(await confirmEntry(db, r, 0, clock)).toEqual({ ok: true, value: 1 });
    expect(await count('activities')).toBe(1);
  });

  it('descartar conta como não entendida, uma vez só; fora da revisão não conta', async () => {
    const open = async () => ({ ok: true as const, value: db });
    setEntry({ ...EMPTY_ENTRY, text: 'x', step: 'review' });
    await Promise.all([discardEntry(open), discardEntry(open)]);
    expect(getEntry()).toEqual(EMPTY_ENTRY);
    await discardEntry(open);
    expect(await usage()).toEqual({ phrasesTotal: 1, phrasesUnderstood: 0 });
    setEntry({ ...EMPTY_ENTRY, step: 'review' });
    await expect(discardEntry(() => Promise.reject(new Error('sem banco')))).resolves.toBeUndefined();
  });
});
