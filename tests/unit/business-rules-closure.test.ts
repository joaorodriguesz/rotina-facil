// T-088 (G6, D-56): as RN que ainda só tinham teste de alíneas (sufixo "a") ganham aqui o teste que junta a regra,
// pelas camadas que o app usa. O que cada teste NÃO cobre está em docs/quality/GATES_REPORT.md. Dados fictícios.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportData } from '../../src/app/exchange';
import { overlapWarnings, buildReview, confirmDrafts, editDraft, loadReviewContext, draftErrors } from '../../src/app/review';
import { addItem, removeItem } from '../../src/app/subroutine';
import { saveTask } from '../../src/app/tasks';
import { offerUpdate, requestUpdate } from '../../src/app/update';
import { applyAdjust } from '../../src/app/week-adjust';
import { buildWeek, loadNotFit } from '../../src/app/week-build';
import { loadWeekView } from '../../src/app/week-view';
import { propose, type ProposalActivity, type ProposalInput } from '../../src/domain';
import { ok } from '../../src/domain/result';
import { createRulesInterpreter } from '../../src/interpreter';
import { openDb, type DataDb } from '../../src/persistence/db';
import {
  createActivity,
  createFixed,
  createType,
  getUsage,
  getWeek,
  listActivities,
  listFixed,
  seedInitialTypes,
  updateSettings,
} from '../../src/persistence/repositories';
import { createFakeClock, type FakeClock } from '../../src/platform/clock';
import { watchRegistration } from '../../src/pwa/register';

const h = (hh: number, mm = 0): number => hh * 60 + mm;
const MONDAY = '2026-12-21';

let db: DataDb;
let clock: FakeClock;
const open = async () => ok(db);

async function must<T>(p: Promise<{ ok: true; value: T } | { ok: false; error: unknown }>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(`falhou: ${JSON.stringify(r.error)}`);
  return r.value;
}
const fixed = (title: string, start: number, end: number, days: (0 | 1 | 2 | 3 | 4 | 5 | 6)[] = [0], typeId = 1) =>
  must(createFixed(db, { title, typeId, days, start, end }, clock.nowSeconds()));
const activity = (title: string, over: Partial<{ typeId: number; sessions: number; sessionMinutes: number; window: { start: number; end: number } | null }> = {}) =>
  must(
    createActivity(
      db,
      { title, typeId: 5, sessions: 1, sessionMinutes: 60, priority: 'media', window: null, windowStrict: false, ...over },
      clock.nowSeconds(),
    ),
  );
const view = () => must(loadWeekView(MONDAY, clock, open));
const stored = async () => (await must(getWeek(db, MONDAY)))!;
const sessionsBlocks = async () => (await view()).blocks.filter((b) => b.kind === 'session');
const move = (sessionId: number, day: 0 | 1 | 2, start: number) =>
  applyAdjust(MONDAY, { kind: 'move', sessionId, day, start }, ['overlap_session', 'outside_active_day'], clock, open);

const review = async (text: string) => buildReview(text, {}, await must(loadReviewContext(db)), clock);
const interpret = async (text: string) => {
  const context = await must(loadReviewContext(db));
  return createRulesInterpreter().interpret({
    text,
    context: { today: MONDAY, weekStart: 0, types: context.types, activeDay: { start: h(6), end: h(22) } },
  });
};

beforeEach(async () => {
  db = await must(openDb(new IDBFactory()));
  clock = createFakeClock(Date.parse(`${MONDAY}T00:00:00Z`) / 1000);
  await must(seedInitialTypes(db, clock.nowSeconds()));
});
afterEach(() => vi.unstubAllGlobals());

describe('fechamento da rastreabilidade: fixos, sessões e intervalo', () => {
  it('RN-05: sessão nunca sobre fixo; sessão sobre sessão só à mão e com confirmação, marcada "conflito" até resolver; fixo sobre fixo grava e marca; idêntico do mesmo tipo é duplicado', async () => {
    await fixed('Trabalho', h(9), h(18));
    await fixed('Médico', h(17), h(19), [0], 4);
    expect((await view()).blocks.map((b) => b.marks)).toEqual([['conflict'], ['conflict']]);
    const context = await must(loadReviewContext(db));
    const same = await buildReview('trabalho segunda das 9h às 18h', {}, context, clock);
    expect([...overlapWarnings(same.drafts, context.fixed).values()]).toEqual(['duplicate']);

    await activity('Ler', { sessions: 1 });
    await activity('Correr', { sessions: 1 });
    expect(await buildWeek(MONDAY, clock, open)).toBe('built');
    const [first, second] = (await stored()).sessions;
    expect(await move(first!.id, 0, h(10))).toEqual({ status: 'error', code: 'SESSION_OVER_FIXED' });
    const ask = await applyAdjust(MONDAY, { kind: 'move', sessionId: first!.id, day: second!.day, start: second!.start }, [], clock, open);
    expect(ask).toEqual({ status: 'confirm', confirm: ['overlap_session'] });
    expect((await move(first!.id, second!.day as 0, second!.start)).status).toBe('saved');
    expect((await sessionsBlocks()).map((b) => b.marks.includes('conflict'))).toEqual([true, true]);
    await move(first!.id, 2, h(8));
    expect((await sessionsBlocks()).map((b) => b.marks.includes('conflict'))).toEqual([false, false]);
  });

  it('RN-07: intervalo de 0, 15 ou 30 min vale para a proposta, no ajuste à mão só avisa e não se aplica às tarefas do dia', async () => {
    expect((await updateSettings(db, { minGap: 20 as never })).ok).toBe(false);
    await must(updateSettings(db, { minGap: 30 }));
    await fixed('Trabalho', h(6), h(18), [0, 1, 2, 3, 4, 5, 6]);
    await activity('Ler');
    await buildWeek(MONDAY, clock, open);
    const [session] = (await stored()).sessions;
    expect(session!.start).toBe(h(18, 30));
    expect((await move(session!.id, 0, h(18))).status).toBe('saved');
    expect((await stored()).sessions[0]!.start).toBe(h(18));
    expect(await saveTask(null, { title: 'Banco', date: MONDAY, start: h(18), minutes: 30 }, { clock, open })).toMatchObject({ ok: true });
  });
});

describe('fechamento da rastreabilidade: atividades e proposta', () => {
  const week = { activeDays: [0, 1, 2, 3, 4, 5, 6] as const, activeStart: h(6), activeEnd: h(22), minGap: 0 };
  const act = (id: number, over: Partial<ProposalActivity> = {}): ProposalActivity => ({ id, sessions: 1, minutes: 60, priority: 'media', windows: [], strict: false, ...over });
  const run = (input: ProposalInput) => {
    const r = propose(input, 0);
    if (!r.ok) throw new Error('entrada recusada');
    return r.value;
  };

  it('RN-10: sessão de 15 min a 8 h em múltiplos de 15; abaixo sobe com aviso, acima pergunta; a declarada não sofre o teto de 90 min', async () => {
    const [short, long, over] = [await interpret('ler 5 minutos, 2 vezes por semana'), await interpret('estudar 2h, 1 vez por semana'), await interpret('estudar 9h, 1 vez por semana')];
    expect(short.items[0]).toMatchObject({ fields: { minutes: { value: 15 } } });
    expect(long.items[0]).toMatchObject({ fields: { minutes: { value: 120 }, sessions: { value: 1 } } });
    expect(over.questions.map((q) => q.field)).toContain('minutes');
    expect(run({ week, fixed: [], activities: [act(1, { minutes: 480 })] }).sessions).toHaveLength(1);
    expect(run({ week, fixed: [], activities: [act(1, { minutes: 495 })] }).unplaced[0]!.reason).toBe('limit');
  });

  it('RN-11: toda atividade tem de 1 a 7 sessões por semana (ou um total) e no máximo uma por dia', async () => {
    const out = run({ week, fixed: [], activities: [act(1, { sessions: 7, minutes: 15 })] });
    expect(new Set(out.sessions.map((s) => s.day)).size).toBe(7);
    expect((await interpret('estudar 2h por semana')).items[0]).toMatchObject({ fields: { sessions: { value: 2 } } });
    expect((await interpret('ler 30 min 8 vezes por semana')).questions.map((q) => q.field)).toContain('sessions');
    const draft = (await review('ler 30 min 2 vezes por semana')).drafts[0]!;
    const context = await must(loadReviewContext(db));
    for (const sessions of [0, 8]) expect((await confirmDrafts(db, context, [editDraft(draft, { sessions })], clock)).ok).toBe(false);
    expect(await must(listActivities(db))).toEqual([]);
  });

  // "depois do trabalho" (parte da entrada por texto, adiada por D-81) não está implementado: ver o relatório.
  it('RN-12: sem janela própria vale a do tipo; a janela dita pela pessoa prevalece e é sempre preferência', async () => {
    await activity('Estudar', { typeId: 2 });
    await activity('Revisar', { typeId: 2, window: { start: h(12), end: h(18) } });
    await buildWeek(MONDAY, clock, open);
    const starts = new Map((await stored()).sessions.map((s) => [s.activityId, s.start]));
    expect([starts.get(1), starts.get(2)]).toEqual([h(8), h(12)]);
    const full = run({ week: { ...week, activeDays: [0] }, fixed: [{ id: 1, days: [0], start: h(6), end: h(12) }], activities: [act(1, { windows: [{ start: h(6), end: h(12) }] })] });
    expect(full.sessions[0]!.outsideWindow).toBe(true);
  });

  it('RN-14: o total semanal vira o menor número de sessões de até 90 min, em dias diferentes, editáveis até 8 h; acima de 10 h 30 pergunta', async () => {
    const r = await review('estudar 3h45 por semana');
    expect(r.drafts[0]).toMatchObject({ sessions: 3, minutes: 75 });
    expect(draftErrors(editDraft(r.drafts[0]!, { minutes: 480 }))).toEqual([]);
    const out = run({ week, fixed: [], activities: [act(1, { sessions: 3, minutes: 75 })] });
    expect(new Set(out.sessions.map((s) => s.day)).size).toBe(3);
    expect((await interpret('estudar 10h45 por semana')).questions.length).toBeGreaterThan(0);
  });

  it('RN-20: fixos primeiro, depois travadas, depois alta, média e baixa', () => {
    const narrow = { ...week, activeDays: [0] as const, activeStart: h(9), activeEnd: h(12) };
    const out = run({
      week: narrow,
      fixed: [{ id: 1, days: [0], start: h(9), end: h(10) }],
      locked: [{ activityId: 1, day: 0, start: h(10), end: h(11) }],
      activities: [act(1, { priority: 'baixa' }), act(2, { priority: 'media' }), act(3, { priority: 'alta' })],
    });
    expect(out.sessions.map((s) => [s.activityId, s.start])).toEqual([[1, h(10)], [3, h(11)]]);
    expect(out.unplaced.map((u) => u.activityId)).toEqual([2]);
  });

  it('RN-22: o que não cabe vai a "Não coube" com motivo e até 3 saídas; fixos ficam e nada é sobreposto', async () => {
    await fixed('Trabalho', h(6), h(22), [2, 3, 4, 5, 6]);
    await activity('Treino', { sessions: 3 });
    await buildWeek(MONDAY, clock, open);
    expect((await stored()).sessions.map((s) => s.day)).toEqual([0, 1]);
    expect(await must(listFixed(db))).toHaveLength(1);
    const result = await must(loadNotFit(MONDAY, true, clock, open));
    expect(result).toMatchObject({
      items: [{ partial: '2 de 3 couberam.', reason: expect.any(String), suggestions: [{ kind: 'reduce_sessions' }] }],
    });
  });

  it('RN-24: cada sessão mostra um motivo curto: janela atendida, fora da preferência ou ajuste manual', async () => {
    await fixed('Trabalho', h(6), h(18), [0, 1, 2, 3, 4, 5, 6]);
    await activity('Jantar', { window: { start: h(18), end: h(22) } });
    await activity('Corrida', { window: { start: h(6), end: h(9) } });
    await buildWeek(MONDAY, clock, open);
    expect((await sessionsBlocks()).map((b) => b.reason!.text)).toEqual(
      expect.arrayContaining(['Janela atendida: 18:00 às 22:00.', expect.stringContaining('Fora da preferência')]),
    );
    await move((await stored()).sessions[0]!.id, 1, h(20));
    expect((await sessionsBlocks()).some((b) => b.reason!.manual)).toBe(true);
  });

  it('RN-25: ajuste à mão trava a sessão, "Montar semana" e "Propor de novo" só mexem nas outras e nada é recalculado sozinho', async () => {
    await activity('Ler');
    await activity('Correr');
    await buildWeek(MONDAY, clock, open);
    const [first, second] = (await stored()).sessions;
    await move(first!.id, 2, h(15));
    const after = (await stored()).sessions;
    expect(after.find((s) => s.id === first!.id)).toMatchObject({ day: 2, start: h(15), locked: true });
    expect(after.find((s) => s.id === second!.id)).toEqual(second);
    await buildWeek(MONDAY, clock, open);
    await applyAdjust(MONDAY, { kind: 'repropose' }, [], clock, open);
    expect((await stored()).sessions.find((s) => s.id === first!.id)).toMatchObject({ day: 2, start: h(15), locked: true });
  });
});

// O interpretador e a revisão continuam no código, mas a entrada por texto está fora da interface (D-81).
describe('fechamento da rastreabilidade: interpretador e revisão', () => {
  it('RN-30: interpretador local por regras, sem rede, que normaliza acentos, maiúsculas e abreviações', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    for (const text of ['inglês terça e quinta das 19h às 20h', 'INGLÊS TERCA E QUINTA DAS 19H AS 20H', 'inglês ter. e qui. das 19h às 20h']) {
      expect((await interpret(text)).items[0]).toMatchObject({ kind: 'fixed', fields: { days: { value: [1, 3] }, start: { value: h(19) } } });
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('RN-31: o que falta ou é ambíguo vira pergunta com sugestões; horário e duração nunca são supostos', async () => {
    const r = await interpret('inglês sábado 10h');
    expect(r.items[0]!.missing).toEqual(['start', 'end']);
    expect(r.questions.find((q) => q.field === 'start')).toMatchObject({ candidates: [h(10), h(22)] });
    expect((await interpret('academia 3 vezes por semana')).questions.map((q) => q.field)).toContain('minutes');
  });

  it('RN-32: nada é gravado antes de confirmar e o que não foi entendido é mostrado à parte', async () => {
    const r = await review('academia 1h 3 vezes por semana; preciso ver a minha mãe');
    expect(r.unparsed.map((u) => u.excerpt)).toEqual(['preciso ver a minha mãe']);
    expect([await must(listFixed(db)), await must(listActivities(db))]).toEqual([[], []]);
    expect(await must(getUsage(db))).toEqual({ phrasesTotal: 0, phrasesUnderstood: 0 });
    await confirmDrafts(db, r.context, r.drafts, clock);
    expect(await must(listActivities(db))).toHaveLength(1);
  });

  it('RN-40: cinco tipos iniciais, todo item com um tipo, por palavra-chave ou "Outros", e a pessoa pode trocar', async () => {
    const r = await review('corrida 30 min 2 vezes por semana; ler 30 min 2 vezes por semana');
    const names = new Map(r.context.types.map((t) => [t.id, t.name]));
    expect([...names.values()]).toEqual(['Trabalho', 'Estudos', 'Treino', 'Pessoal', 'Outros']);
    expect(r.drafts.map((d) => names.get(d.typeId))).toEqual(['Treino', 'Outros']);
    expect(editDraft(r.drafts[1]!, { typeId: 4 }).typeId).toBe(4);
  });
});

// A exceção de voz da RN-70 não existe no app: a voz está adiada (D-81).
describe('fechamento da rastreabilidade: dados, atualização e subrotina', () => {
  it('RN-70: cadastrar, montar, anotar tarefa e exportar não faz nenhum pedido de rede', async () => {
    const spies = { fetch: vi.fn(), sendBeacon: vi.fn(), XMLHttpRequest: vi.fn(), WebSocket: vi.fn(), EventSource: vi.fn() };
    for (const [name, spy] of Object.entries(spies)) if (name !== 'sendBeacon') vi.stubGlobal(name, spy);
    vi.stubGlobal('navigator', { sendBeacon: spies.sendBeacon });
    await fixed('Trabalho', h(9), h(18));
    await activity('Ler');
    await buildWeek(MONDAY, clock, open);
    await saveTask(null, { title: 'Banco', date: MONDAY, start: null, minutes: null }, { clock, open });
    expect((await exportData({ clock, open })).ok).toBe(true);
    for (const spy of Object.values(spies)) expect(spy).not.toHaveBeenCalled();
  });

  it('RN-74: a versão nova fica esperando e só é ativada pelo toque em "Atualizar"', async () => {
    const postMessage = vi.fn();
    const worker = { state: 'installed', postMessage, addEventListener: () => undefined };
    const registration = { waiting: worker, installing: null, active: {}, addEventListener: () => undefined };
    watchRegistration(
      { addEventListener: () => undefined } as unknown as ServiceWorkerContainer,
      registration as unknown as ServiceWorkerRegistration,
      { waiting: offerUpdate, switched: () => undefined },
      true,
    );
    expect(postMessage).not.toHaveBeenCalled();
    await requestUpdate();
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });

  it('RN-77: todo tipo, inclusive um criado, tem lista de 1 a 80 caracteres por item e 30 itens; remover abre espaço', async () => {
    const created = await must(createType(db, { name: 'Idiomas', colorId: 'slate', iconId: 'shapes' }, clock.nowSeconds()));
    const typeId = created.types.at(-1)!.id;
    const options = { clock, open };
    expect(await addItem(typeId, 'a'.repeat(81), options)).toMatchObject({ ok: false, problem: 'text-too-long' });
    for (let i = 1; i <= 30; i++) expect((await addItem(typeId, `item ${i}`, options)).ok).toBe(true);
    expect((await addItem(typeId, 'mais um', options)).ok).toBe(false);
    expect((await addItem(1, 'outro tipo', options)).ok).toBe(true);
    expect((await removeItem(1, options)).ok).toBe(true);
    expect((await addItem(typeId, 'mais um', options)).ok).toBe(true);
  });
});
