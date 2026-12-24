// Revisão do que foi entendido (T-033; RF-05, RF-06, RN-02, RN-05, RN-32, RN-40, RN-66, RN-73, RN-75, D-74, SEC-14).
// Montagem dos cartões, validação e confirmação. Os rascunhos vivem só em memória: o único caminho de gravação é
// `confirmDrafts`, que usa o caso de uso atômico `confirmReview` (T-024). Mensagens saem como códigos (a UI traduz).
import { LIMITS, codePointLength } from '../domain/limits';
import type { DataError } from '../domain/model/data-error';
import type { FixedItem, Priority, RoutineType, Settings } from '../domain/model/types';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { findFixedOverlaps, type FixedLike, type FixedOverlapKind } from '../domain/rules/fixed-overlap';
import { splitOvernight } from '../domain/rules/overnight';
import { buildInitialTypes, INITIAL_TYPE_COUNT } from '../domain/rules/routine-types';
import { normalizeTyped, textProblem } from '../domain/text';
import { createRulesInterpreter } from '../interpreter';
import { hasVisibleChar } from '../interpreter/apply-answers';
import { OVERNIGHT_END_MAX, OVERNIGHT_START_MIN } from '../interpreter/read-fixed';
import type { Field, InterpretResult, Interpreter, ParsedItem, PeriodId, Span } from '../interpreter/types';
import { type DataDb } from '../persistence/db';
import { listActivities } from '../persistence/repositories/activities-repository';
import { listFixed } from '../persistence/repositories/fixed-repository';
import { openMigrated } from '../persistence/migration';
import { loadItemsState } from '../persistence/repositories/review-repository';
import { getSettings } from '../persistence/repositories/settings-repository';
import { recordPhrase } from '../persistence/repositories/usage-repository';
import { loadTypesState, seedInitialTypes } from '../persistence/repositories/types-repository';
import { systemClock, type Clock } from '../platform/clock';
import { recordStep, type StepKind } from './history';
import { EMPTY_ENTRY, excerptAt, getEntry, setEntry, type Answers } from './entry';
import { erasePending } from './erase';
import { fatalStartupError, setStartup, startupFailure, getStartup } from './startup';
import { claimWriterRole, STORAGE_HOOKS } from './storage-status';
import { createStore } from './store';
import { confirmReview, ReviewUseCaseError, type ReviewedItem } from './usecases/review-use-cases';

export interface ReviewContext {
  readonly types: readonly RoutineType[];
  /** false = o banco ainda não tem tipos: `types` é a prévia dos cinco iniciais, gravados só ao confirmar. */
  readonly stored: boolean;
  readonly fixed: readonly FixedItem[];
  readonly settings: Settings;
}

export const PRIORITIES: readonly Priority[] = ['alta', 'media', 'baixa'];
export type Period = Exclude<PeriodId, 'madrugada'>;
export const PERIODS: readonly Period[] = ['manha', 'tarde', 'noite'];
/** Faixas de RN-12. */
const PERIOD_WINDOWS: Readonly<Record<Period, { readonly start: number; readonly end: number }>> = {
  manha: { start: 360, end: 720 },
  tarde: { start: 720, end: 1080 },
  noite: { start: 1080, end: 1320 },
};

/** O período cujas faixas são exatamente a janela; `null` sem janela ou fora dos três. */
export const periodOf = (window: { readonly start: number; readonly end: number } | null): Period | null =>
  (window && PERIODS.find((p) => PERIOD_WINDOWS[p].start === window.start && PERIOD_WINDOWS[p].end === window.end)) ?? null;

export type NoteField = 'type' | 'days' | 'start' | 'end' | 'minutes' | 'priority';
export type DraftNote =
  | { readonly field: 'start' | 'end' | 'minutes'; readonly code: 'rounded'; readonly from: number; readonly to: number }
  | { readonly field: 'start' | 'end'; readonly code: 'deduced'; readonly value: number }
  | { readonly field: 'type'; readonly code: 'type-deduced' }
  | { readonly field: 'priority'; readonly code: 'default-priority' }
  | { readonly field: 'minutes'; readonly code: 'split'; readonly parts: readonly number[]; readonly requested: number };

interface DraftBase {
  readonly key: number;
  readonly title: string;
  readonly typeId: number;
  /** Trecho de origem (truncado, texto puro) ou vazio no cadastro manual sem trecho. */
  readonly excerpt: string;
  readonly notes: readonly DraftNote[];
}

export type FixedDraft = DraftBase & {
  readonly kind: 'fixed';
  readonly days: readonly number[];
  readonly start: number | null;
  readonly end: number | null;
};

export type ActivityDraft = DraftBase & {
  readonly kind: 'activity';
  readonly sessions: number | null;
  readonly minutes: number | null;
  readonly priority: Priority;
  readonly period: Period | null;
  readonly strict: boolean;
  /** A pessoa marcou que aceita gravar um total diferente do pedido (D-80). Volta a falso se mudar duração ou vezes. */
  readonly splitAccepted: boolean;
};

export type Draft = FixedDraft | ActivityDraft;

export interface NotUnderstood {
  readonly key: number;
  readonly excerpt: string;
}

export interface Review {
  readonly context: ReviewContext;
  readonly drafts: readonly Draft[];
  readonly unparsed: readonly NotUnderstood[];
  /** Próxima chave livre para o cadastro manual. */
  readonly nextKey: number;
  /** A leitura como saiu do interpretador, antes de qualquer edição: base do marcador de RN-35c. Só em memória. */
  readonly read: { readonly drafts: readonly Draft[]; readonly unparsed: number };
}

let opened: DataDb | null = null;
let opening: Promise<Result<DataDb, DataError>> | null = null;

/** Conexão do app, aberta na primeira vez que alguém precisa dela. Falha não fica guardada. */
export async function appDb(): Promise<Result<DataDb, DataError>> {
  // "apagar tudo" pendente ou em curso: o banco não é reaberto nem recriado (SEC-28)
  const { kind } = getStartup();
  if (kind === 'erase' || kind === 'elsewhere' || erasePending()) return err({ code: 'DB_UNAVAILABLE' });
  if (opened) return ok(opened);
  // falha de migração ou banco mais novo: só uma recarga ("Tentar de novo") repete a abertura
  const fatal = fatalStartupError();
  if (fatal) return err(fatal);
  // uma abertura por vez: duas migrações ao mesmo tempo disputariam a cópia de segurança
  opening ??= openAppDb().finally(() => (opening = null));
  return opening;
}

async function openAppDb(): Promise<Result<DataDb, DataError>> {
  await claimWriterRole(); // RN-75: a resposta vem antes da primeira gravação
  // Migra se preciso (cópia antes) e repete o descarte de cópia pendente (SEC-34).
  let migrating = false;
  const result = await openMigrated({
    canWrite: STORAGE_HOOKS.canWrite,
    takenAt: systemClock.nowSeconds(),
    hooks: STORAGE_HOOKS,
    onMigrating: () => (migrating = true),
    onBlocked: () => setStartup({ kind: 'blocked' }),
  });
  if (!result.ok) {
    setStartup(startupFailure(result.error, migrating), result.error);
    return result;
  }
  setStartup({ kind: 'ok' });
  opened = result.value.db;
  return ok(opened);
}

/** Só lê. Sem tipos gravados, usa a prévia dos iniciais (nada é gravado antes de "Confirmar"). */
export async function loadReviewContext(db: DataDb): Promise<Result<ReviewContext, DataError>> {
  const state = await loadTypesState(db);
  if (!state.ok) return state;
  const settings = await getSettings(db);
  if (!settings.ok) return settings;
  const stored = state.value.types.length > 0;
  const ids = Array.from({ length: INITIAL_TYPE_COUNT }, (_, i) => i + 1);
  return ok({
    types: stored ? state.value.types : buildInitialTypes(ids, 0),
    stored,
    fixed: state.value.fixed,
    settings: settings.value,
  });
}

const defaultType = (types: readonly RoutineType[]): number => (types.find((t) => t.isDefault) ?? types[0])?.id ?? 0;

/** Relê o texto com o contexto gravado (tipos, início da semana, dia ativo) e as mesmas respostas. */
export async function buildReview(
  text: string,
  answers: Answers,
  context: ReviewContext,
  clock: Clock = systemClock,
  interpreter: Interpreter = createRulesInterpreter(),
): Promise<Review> {
  const result = await interpreter.interpret({
    text,
    answers,
    context: {
      today: clock.localNow().date,
      weekStart: context.settings.weekStartDay,
      types: context.types.map(({ id, name }) => ({ id, name })),
      activeDay: { start: context.settings.activeStart, end: context.settings.activeEnd },
    },
  });
  return reviewFrom(text, result, context);
}

const anyField = (item: ParsedItem): Field<unknown> | undefined => Object.values(item.fields as Record<string, Field<unknown>>)[0];

export function reviewFrom(text: string, result: InterpretResult, context: ReviewContext): Review {
  const drafts: Draft[] = [];
  result.items.forEach((item, index) => {
    if (item.kind === 'task') return; // o interpretador não produz tarefa (RF-15)
    const span: Span | undefined = anyField(item)?.span ?? result.questions.find((q) => q.itemIndex === index)?.span;
    drafts.push(draftFrom(item, index, span ? excerptAt(text, span) : '', context.types));
  });
  const unparsed = result.unparsed.map((u, i) => ({ key: result.items.length + i, excerpt: excerptAt(text, u.span) }));
  const read = { drafts, unparsed: unparsed.length };
  return { context, drafts, unparsed, nextKey: result.items.length + result.unparsed.length, read };
}

function roundedNote(field: 'start' | 'end' | 'minutes', f: Field<unknown> | undefined, to: number): DraftNote[] {
  return f?.origin === 'rounded' && f.adjustedFrom !== undefined ? [{ field, code: 'rounded', from: f.adjustedFrom, to }] : [];
}

function draftFrom(item: Exclude<ParsedItem, { kind: 'task' }>, key: number, excerpt: string, types: readonly RoutineType[]): Draft {
  const { fields } = item;
  const known = types.some((t) => t.id === fields.typeId?.value);
  const notes: DraftNote[] = !known || fields.typeId?.origin === 'deduced' ? [{ field: 'type', code: 'type-deduced' }] : [];
  const base = {
    key,
    excerpt,
    title: fields.title?.value ?? '',
    typeId: known ? fields.typeId!.value : defaultType(types),
  };
  if (item.kind === 'fixed') {
    for (const name of ['start', 'end'] as const) {
      const f = item.fields[name];
      if (!f) continue;
      notes.push(...roundedNote(name, f, f.value));
      if (f.origin === 'deduced') notes.push({ field: name, code: 'deduced', value: f.value });
    }
    return {
      ...base,
      notes,
      kind: 'fixed',
      days: item.fields.days?.value ?? [],
      start: item.fields.start?.value ?? null,
      end: item.fields.end?.value ?? null,
    };
  }
  const { minutes, split, priority, window, sessions } = item.fields;
  if (minutes) notes.push(...roundedNote('minutes', minutes, minutes.value));
  if (split && split.origin === 'rounded' && split.adjustedFrom !== undefined) {
    notes.push({ field: 'minutes', code: 'rounded', from: split.adjustedFrom, to: split.value.reduce((a, b) => a + b, 0) });
  }
  // o cadastro guarda uma duração só: divisão desigual (60 + 45) precisa ser dita à pessoa (RN-14)
  if (split && new Set(split.value).size > 1) {
    const requested = split.adjustedFrom ?? split.value.reduce((a, b) => a + b, 0);
    notes.push({ field: 'minutes', code: 'split', parts: split.value, requested });
  }
  if (priority?.note === 'default-priority') notes.push({ field: 'priority', code: 'default-priority' });
  const period = window && window.value.period !== 'madrugada' ? window.value.period : null;
  return {
    ...base,
    notes,
    kind: 'activity',
    sessions: sessions?.value ?? null,
    minutes: minutes?.value ?? null,
    priority: priority?.value ?? 'media',
    period,
    strict: period !== null && window?.value.strict === true,
    splitAccepted: false,
  };
}

/** Cadastro manual mínimo (RF-06): nada é suposto além do tipo "Outros" e da prioridade média. */
export function blankDraft(key: number, kind: Draft['kind'], excerpt: string, types: readonly RoutineType[]): Draft {
  const base = { key, excerpt, title: '', typeId: defaultType(types), notes: [] };
  return kind === 'fixed'
    ? { ...base, kind, days: [], start: null, end: null }
    : { ...base, kind, sessions: null, minutes: null, priority: 'media', period: null, strict: false, splitAccepted: false };
}

export type DraftPatch = Partial<Omit<FixedDraft, 'key' | 'kind' | 'notes' | 'excerpt'>> &
  Partial<Omit<ActivityDraft, 'key' | 'kind' | 'notes' | 'excerpt'>>;

/** Aplica a edição e tira os avisos dos campos que a pessoa mudou (o da divisão fica: ele se recalcula). */
export function editDraft(draft: Draft, patch: DraftPatch): Draft {
  const changed = new Set(Object.keys(patch).map((k) => (k === 'typeId' ? 'type' : k)));
  const notes = draft.notes.filter((n) => n.code === 'split' || !changed.has(n.field));
  const reaccept = changed.has('minutes') || changed.has('sessions') ? { splitAccepted: false } : {};
  return { ...draft, ...patch, ...reaccept, notes } as Draft;
}

export interface SplitMismatch {
  readonly requested: number;
  readonly sessions: number;
  readonly minutes: number;
  readonly total: number;
}

/** Total que será gravado quando ele difere do total T da divisão (RN-14); null quando bate ou não há divisão desigual. */
export function splitMismatch(draft: Draft): SplitMismatch | null {
  if (draft.kind !== 'activity' || draft.sessions === null || draft.minutes === null) return null;
  const { sessions, minutes } = draft;
  for (const note of draft.notes) {
    if (note.code !== 'split') continue;
    const total = sessions * minutes;
    return total === note.parts.reduce((a, b) => a + b, 0) ? null : { requested: note.requested, sessions, minutes, total };
  }
  return null;
}

export const needsAcceptance = (draft: Draft): boolean =>
  draft.kind === 'activity' && !draft.splitAccepted && splitMismatch(draft) !== null;

export const cleanTitle = (title: string): string => normalizeTyped(title);

export type DraftError =
  | 'title-empty'
  | 'title-too-long'
  | 'title-chars'
  | 'days-empty'
  | 'start-empty'
  | 'start-grid'
  | 'end-empty'
  | 'end-grid'
  | 'end-not-after-start'
  | 'minutes-empty'
  | 'minutes-range'
  | 'sessions-empty';

/** `end` menor que `start` só atravessa a meia-noite nos limites da RN-66 (os mesmos do interpretador). */
export function crossesMidnight(start: number, end: number): boolean {
  return end < start && start >= OVERNIGHT_START_MIN && end <= OVERNIGHT_END_MAX;
}

export function draftErrors(draft: Draft): readonly DraftError[] {
  const errors: DraftError[] = [];
  const title = cleanTitle(draft.title);
  if (!hasVisibleChar(title)) errors.push('title-empty');
  else if (codePointLength(title) > LIMITS.itemTitleMax) errors.push('title-too-long');
  else if (textProblem(title, 1, LIMITS.itemTitleMax) !== null) errors.push('title-chars');
  if (draft.kind === 'fixed') {
    const { start, end } = draft;
    if (draft.days.length === 0) errors.push('days-empty');
    if (start === null) errors.push('start-empty');
    if (end === null) errors.push('end-empty');
    // RN-02: o seletor de hora deixa digitar fora da grade; aqui é recusado, sem arredondar
    if (start !== null && start % 15 !== 0) errors.push('start-grid');
    if (end !== null && end % 15 !== 0) errors.push('end-grid');
    if (start !== null && end !== null && end <= start && !crossesMidnight(start, end)) errors.push('end-not-after-start');
  } else {
    const { minutes } = draft;
    if (minutes === null) errors.push('minutes-empty');
    else if (minutes < 15 || minutes > 480 || minutes % 15 !== 0) errors.push('minutes-range');
    if (draft.sessions === null) errors.push('sessions-empty');
  }
  return errors;
}

/** Só chame com `draftErrors` vazio. */
export function toReviewedItem(draft: Draft): ReviewedItem {
  const title = cleanTitle(draft.title);
  const { typeId } = draft;
  if (draft.kind === 'fixed') {
    return { kind: 'fixed', title, typeId, days: [...draft.days].sort((a, b) => a - b), start: draft.start!, end: draft.end! };
  }
  const window = draft.period === null ? null : { ...PERIOD_WINDOWS[draft.period] };
  return {
    kind: 'activity',
    title,
    typeId,
    sessions: draft.sessions!,
    sessionMinutes: draft.minutes!,
    priority: draft.priority,
    window,
    windowStrict: window !== null && draft.strict,
  };
}

/** Blocos de um dia de um rascunho fixo válido (o noturno vira dois, RN-66). */
function blocksOf(draft: FixedDraft, firstId: number): FixedLike[] {
  if (draft.start === null || draft.end === null) return [];
  const split = splitOvernight(draft.days, draft.start, draft.end);
  if (!split.ok) return [];
  const blocks = split.value.kind === 'single' ? [split.value.block] : [split.value.first, split.value.second];
  return blocks.map((b, i) => ({ id: firstId + i, typeId: draft.typeId, ...b }));
}

/** Avisos de RN-05c/d por rascunho fixo, contra o que já está gravado e contra os outros rascunhos. */
export function overlapWarnings(drafts: readonly Draft[], stored: readonly FixedItem[]): ReadonlyMap<number, FixedOverlapKind> {
  // ids dos rascunhos acima de qualquer id gravado; cada rascunho reserva dois (par noturno)
  const BASE = 2 ** 32;
  const all: FixedLike[] = [...stored];
  for (const d of drafts) if (d.kind === 'fixed') all.push(...blocksOf(d, BASE + d.key * 2));
  const out = new Map<number, FixedOverlapKind>();
  for (const w of findFixedOverlaps(all)) {
    for (const id of [w.firstId, w.secondId]) {
      if (id < BASE) continue;
      const key = Math.floor((id - BASE) / 2);
      if (out.get(key) !== 'duplicate') out.set(key, w.kind);
    }
  }
  return out;
}

/**
 * "Confirmar": grava tudo ou nada com `confirmReview`. Na primeira vez, antes grava os tipos iniciais (I-12) e acha cada
 * tipo pelo nome da prévia. Se a confirmação falhar, só os tipos iniciais ficam.
 */
export async function confirmDrafts(
  db: DataDb,
  context: ReviewContext,
  drafts: readonly Draft[],
  clock: Clock = systemClock,
  kind: StepKind = 'itemsAdded',
): Promise<Result<number, DataError>> {
  let items = drafts.map(toReviewedItem);
  if (!context.stored) {
    const seeded = await seedInitialTypes(db, clock.nowSeconds());
    if (!seeded.ok) return seeded;
    const idByName = new Map(seeded.value.types.map((t) => [t.name, t.id]));
    const nameById = new Map(context.types.map((t) => [t.id, t.name]));
    items = items.map((item) => ({ ...item, typeId: idByName.get(nameById.get(item.typeId) ?? '') ?? item.typeId }));
  }
  try {
    const fixed = await listFixed(db);
    if (!fixed.ok) return fixed;
    const activities = await listActivities(db);
    if (!activities.ok) return activities;
    const store = createStore({ fixed: fixed.value, activities: activities.value });
    const { inverse } = await store.execute(confirmReview({ db, clock }, items));
    const after = JSON.stringify(store.getState());
    recordStep(kind, async () => {
      // o inverso devolve o cadastro inteiro: só age se nada mudou desde o passo
      const current = await loadItemsState(db);
      if (!current.ok) return 'DATA_ERROR';
      if (JSON.stringify(current.value) !== after) return 'UNDO_CONFLICT';
      return store.execute(inverse).then(
        () => 'undone' as const,
        () => 'NO_CHANGE' as const,
      );
    });
  } catch (e) {
    if (e instanceof ReviewUseCaseError) return err(e.error);
    throw e;
  }
  return ok(items.length);
}

/**
 * Os tipos podem mudar com a revisão aberta (T-036): troca o contexto pelo relido e manda para "Outros", como deduzido,
 * o rascunho cujo tipo foi removido; as outras edições ficam. O ID vale mesmo sobre a prévia (os iniciais nascem com ele).
 */
export function refreshReview(review: Review, context: ReviewContext): { readonly review: Review; readonly typeRemoved: boolean } {
  const known = new Set(context.types.map((t) => t.id));
  let typeRemoved = false;
  const drafts = review.drafts.map((draft): Draft => {
    if (known.has(draft.typeId)) return draft;
    typeRemoved = true;
    const notes: readonly DraftNote[] = [{ field: 'type', code: 'type-deduced' }, ...draft.notes.filter((n) => n.field !== 'type')];
    return { ...draft, typeId: defaultType(context.types), notes };
  });
  return { review: { ...review, context, drafts }, typeRemoved };
}

/** Valores do rascunho, sem os avisos e sem o aceite da divisão (aceitar não é editar). */
const draftValues = (d: Draft): string => JSON.stringify({ ...d, title: cleanTitle(d.title), notes: null, splitAccepted: null });

/**
 * "Entendida" (RN-35c, D-36), decidida sem perguntar à pessoa, uma frase = uma entrada: no máximo 1 pergunta, nenhum
 * trecho "Não entendi" e todos os itens confirmados como foram lidos (editar ou descartar um item = não entendida).
 */
export function phraseUnderstood(review: Review, questionsAsked: number): boolean {
  const { drafts, read } = review;
  if (questionsAsked > 1 || read.unparsed > 0 || drafts.length !== read.drafts.length) return false;
  const original = new Map(read.drafts.map((d) => [d.key, draftValues(d)]));
  return drafts.every((d) => original.get(d.key) === draftValues(d));
}

/** Contador local (RF-23; RN-70, SEC-30). Melhor esforço: a falha não chega a quem chama e nada é consertado. */
async function markPhrase(open: typeof appDb, understood: boolean): Promise<void> {
  try {
    const db = await open();
    if (db.ok) await recordPhrase(db.value, understood);
  } catch {
    // o contador nunca atrapalha a pessoa
  }
}

/**
 * "Confirmar" com o marcador: conta só depois de gravar, sem esperar pelo contador. Relê o contexto antes; se um tipo usado
 * sumiu (outra aba), não grava: a revisão volta ajustada para a pessoa conferir e confirmar de novo.
 */
export async function confirmEntry(
  db: DataDb,
  review: Review,
  questionsAsked: number,
  clock: Clock = systemClock,
): Promise<Result<number, DataError>> {
  const context = await loadReviewContext(db);
  if (!context.ok) return context;
  const fresh = refreshReview(review, context.value);
  if (fresh.typeRemoved) {
    if (getEntry().step === 'review') setEntry({ ...getEntry(), review: fresh.review });
    return err({ code: 'NOT_FOUND', store: 'types' });
  }
  const saved = await confirmDrafts(db, context.value, review.drafts, clock);
  if (saved.ok) void markPhrase(async () => ok(db), phraseUnderstood(review, questionsAsked));
  return saved;
}

/** "Descartar tudo": conta como não entendida. Só a primeira chamada vale (a entrada deixa de estar em revisão). */
export function discardEntry(open: typeof appDb = appDb): Promise<void> {
  const { step, saving } = getEntry();
  if (step !== 'review' || saving) return Promise.resolve();
  setEntry(EMPTY_ENTRY);
  return markPhrase(open, false);
}
