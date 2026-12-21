// Motivos e "Não coube" (T-026; RF-09, RN-22, RN-23, RN-24). Função pura: sem `Date`, sem aleatório, nunca lança.
// Não muda `propose`: explica o resultado dele e valida cada sugestão refazendo `propose` com a MESMA semente.
// O texto vem só de códigos e números (`describe*`): nenhum título ou texto da pessoa entra nas mensagens.
import { err, ok, type Result } from '../result';
import { propose } from './propose';
import type {
  ExplainedSession,
  Explanation,
  NotFitItem,
  NotFitReason,
  ProposalActivity,
  ProposalError,
  ProposalInput,
  Proposal,
  ProposedSession,
  PlacementReason,
  Suggestion,
  UnplacedReason,
} from './types';

const MAX_SUGGESTIONS = 3;
const MAX_PER_ACTIVITY = 7;
const MIN_SESSION = 15;
const MAX_SESSION = 480;
const GRID = 15;

function reasonOf(act: ProposalActivity, s: ProposedSession): PlacementReason {
  if (s.outsideWindow) return { code: 'outside_window' };
  const inside = act.windows.filter((w) => s.start >= w.start && s.end <= w.end).sort((a, b) => a.start - b.start || a.end - b.end);
  const first = inside[0];
  if (first === undefined) return { code: 'free_choice' };
  return { code: 'window_met', windowStart: first.start, windowEnd: first.end };
}

function countBy(p: Proposal): Map<number, number> {
  const m = new Map<number, number>();
  for (const s of p.sessions) m.set(s.activityId, (m.get(s.activityId) ?? 0) + 1);
  return m;
}

/**
 * Uma alteração "resolve" quando a atividade passa a ter todas as sessões novas colocadas e nenhuma outra
 * atividade perde sessão colocada em relação à proposta de partida (a sugestão não pode tirar o lugar de outra).
 */
function resolves(input: ProposalInput, seed: number, id: number, patch: Partial<ProposalActivity>, baseline: Map<number, number>): boolean {
  const activities = input.activities.map((a) => (a.id === id ? { ...a, ...patch } : a));
  const r = propose({ ...input, activities }, seed);
  if (!r.ok) return false;
  const placed = countBy(r.value);
  const target = activities.find((a) => a.id === id);
  if (target === undefined || (placed.get(id) ?? 0) !== target.sessions || r.value.unplaced.some((u) => u.activityId === id)) return false;
  return input.activities.every((a) => a.id === id || (placed.get(a.id) ?? 0) >= (baseline.get(a.id) ?? 0));
}

/**
 * Maior valor `v` de `lo..hi` (passo `step`) para o qual `ok(v)` é verdadeiro. Busca binária (hipótese: se cabe com `v`,
 * cabe com menos; ver README): poucas simulações em vez de uma por valor. Todo valor devolvido foi verificado por `ok`.
 */
function largest(lo: number, hi: number, step: number, ok: (v: number) => boolean): number | null {
  if (hi < lo || !ok(lo)) return null;
  let a = 0;
  let b = Math.floor((hi - lo) / step);
  while (a < b) {
    const mid = Math.ceil((a + b) / 2);
    if (ok(lo + mid * step)) a = mid;
    else b = mid - 1;
  }
  return lo + a * step;
}

/** Ordem fixa (RN-22c): reduzir duração, ampliar janela, reduzir frequência. Em cada tipo, a menor mudança que resolve. */
function suggest(input: ProposalInput, seed: number, act: ProposalActivity, baseline: Map<number, number>): Suggestion[] {
  const out: Suggestion[] = [];
  // 1) duração: o maior valor da grade abaixo do atual (no máximo 8 h) até 15 min que resolve.
  if (Number.isFinite(act.minutes)) {
    const top = Math.min(MAX_SESSION, Math.ceil(act.minutes / GRID) * GRID - GRID);
    const m = largest(MIN_SESSION, top, GRID, (v) => resolves(input, seed, act.id, { minutes: v }, baseline));
    if (m !== null) out.push({ kind: 'reduce_minutes', minutes: m });
  }
  // 2) janela: só com janela definida; amplia para o dia ativo inteiro (mantém "só"; a sessão pode cair em qualquer horário do dia).
  const { activeStart, activeEnd } = input.week;
  const covers = act.windows.some((w) => w.start <= activeStart && w.end >= activeEnd);
  if (act.windows.length > 0 && !covers && resolves(input, seed, act.id, { windows: [{ start: activeStart, end: activeEnd }] }, baseline)) {
    out.push({ kind: 'widen_window', start: activeStart, end: activeEnd });
  }
  // 3) frequência: o maior número abaixo do atual (no máximo 7), de 1 a 7, que resolve.
  const n = largest(1, Math.min(act.sessions - 1, MAX_PER_ACTIVITY), 1, (v) => resolves(input, seed, act.id, { sessions: v }, baseline));
  if (n !== null) out.push({ kind: 'reduce_sessions', sessions: n });
  return out.slice(0, MAX_SUGGESTIONS);
}

/** Dias em que a atividade ainda pode ter sessão (dias ativos, sem os anteriores a `notBefore`; mesma conta de `propose`). */
function eligibleDays(week: ProposalInput['week']): number {
  const start0 = week.weekStartDay ?? 0;
  const posOf = (d: number): number => (d - start0 + 7) % 7;
  const nb = week.notBefore;
  let n = 0;
  for (const pos of new Set(week.activeDays.map(posOf))) {
    if (nb !== undefined && pos < posOf(nb.day)) continue;
    if (nb !== undefined && pos === posOf(nb.day) && Math.ceil(nb.minute / GRID) * GRID >= week.activeEnd) continue;
    n += 1;
  }
  return n;
}

/** `no_gap` vira `no_day` quando todos os dias disponíveis já têm sessão da própria atividade (RN-11). */
function notFitReason(base: UnplacedReason | undefined, placed: number, days: number): NotFitReason {
  const r = base ?? 'no_gap';
  return r === 'no_gap' && placed >= days ? 'no_day' : r;
}

/** `suggestions: false` pula as simulações (só motivos e parcial): para selos e contagens; a tela "Não coube" usa o padrão (true). */
export interface ExplainOptions {
  readonly suggestions?: boolean;
}

/**
 * Propõe (`propose`) e explica: motivo de uma linha por sessão colocada (RN-24) e, por atividade que não coube
 * inteira, `placed` de `requested`, motivo e até 3 sugestões que de fato resolvem (RN-22). Nada é removido nem
 * descartado: toda atividade pedida está em `sessions` ou em `notFit` e `placed + não colocadas = requested`.
 * `notFit` sai em ordem crescente de ID. Entrada inválida = `INVALID_INPUT`.
 */
export function explainProposal(input: ProposalInput, seed: number, options?: ExplainOptions): Result<Explanation, ProposalError> {
  const base = propose(input, seed);
  if (!base.ok) return err('INVALID_INPUT');
  const byId = new Map(input.activities.map((a) => [a.id, a] as const));
  const sessions: ExplainedSession[] = base.value.sessions.map((s) => {
    const act = byId.get(s.activityId);
    return { ...s, reason: act === undefined ? { code: 'free_choice' } : reasonOf(act, s) };
  });
  const placed = countBy(base.value);
  const firstReason = new Map<number, UnplacedReason>();
  for (const u of base.value.unplaced) if (!firstReason.has(u.activityId)) firstReason.set(u.activityId, u.reason);
  const notFit: NotFitItem[] = [];
  const days = eligibleDays(input.week);
  for (const act of [...input.activities].sort((a, b) => a.id - b.id)) {
    const done = placed.get(act.id) ?? 0;
    if (done >= act.sessions) continue;
    notFit.push({
      activityId: act.id,
      requested: act.sessions,
      placed: done,
      reason: notFitReason(firstReason.get(act.id), done, days),
      suggestions: options?.suggestions === false ? [] : suggest(input, seed, act, placed),
    });
  }
  return ok({ sessions, notFit });
}

// ---- Textos (pt-BR, curtos, fixos). Só entram códigos e números; um número inválido vira "?" e nunca lança. ----

function num(n: unknown): string {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? String(n) : '?';
}

function clock(n: unknown): string {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0 || n > 1440) return '--:--';
  const p = (v: number): string => String(v).padStart(2, '0');
  return `${p(Math.floor(n / 60))}:${p(n % 60)}`;
}

function duration(n: unknown): string {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) return '? min';
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m}`;
}

/** Frase de uma linha do motivo da sessão (RN-24). */
export function describeReason(reason: PlacementReason): string {
  switch (reason.code) {
    case 'window_met':
      return `Janela atendida: ${clock(reason.windowStart)} às ${clock(reason.windowEnd)}.`;
    case 'outside_window':
      return 'Fora da preferência: sem espaço na janela.';
    case 'free_choice':
      return 'Sem janela definida: melhor horário livre.';
    default:
      return 'Horário escolhido pela proposta.';
  }
}

/** Motivo de não caber (RN-13, RN-22). */
export function describeNotFitReason(reason: NotFitReason): string {
  switch (reason) {
    case 'no_gap':
      return 'Os dias disponíveis não têm uma lacuna livre do tamanho da sessão.';
    case 'no_day':
      return 'Há mais sessões do que dias disponíveis (no máximo 1 sessão por dia).';
    case 'strict_window':
      return 'Há lacuna, mas nenhuma dentro da janela escolhida.';
    case 'limit':
      return 'Passa de um limite do app: até 8 h por sessão, 7 sessões por atividade e 100 sessões na semana.';
    default:
      return 'Não coube.';
  }
}

/** "2 de 3 couberam." / "0 de 1 coube." (RN-22). */
export function describePartial(placed: number, requested: number): string {
  return `${num(placed)} de ${num(requested)} ${requested === 1 ? 'coube' : 'couberam'}.`;
}

export function describeSuggestion(s: Suggestion): string {
  switch (s.kind) {
    case 'reduce_minutes':
      return `Reduzir a duração para ${duration(s.minutes)}.`;
    case 'widen_window':
      return `Ampliar a janela para o dia todo (${clock(s.start)} às ${clock(s.end)}).`;
    case 'reduce_sessions':
      return s.sessions === 1 ? 'Reduzir para 1 vez por semana.' : `Reduzir para ${num(s.sessions)} vezes por semana.`;
    default:
      return 'Ajustar o pedido.';
  }
}
