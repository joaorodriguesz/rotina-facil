// "Propor de novo" por semente (T-027; RF-11, RN-25, RN-27, D-25). Função pura: sem `Date`, aleatório nem rede; nunca lança.
// Sessões travadas (`input.locked`) são bloqueio imóvel (RN-25): `propose` as mantém e recalcula só o resto.
// Tenta as sementes s+1..s+10 (RN-27) e devolve a primeira cuja disposição é DIFERENTE da atual; se nenhuma for,
// sinaliza `onlyArrangement` ("esta é a única disposição possível") e não altera nada.
import type { Result } from '../result';
import type { Proposal, ProposalError, ProposalInput, ProposedSession } from './types';
import { propose } from './propose';

/** Máximo de sementes tentadas depois da atual (RN-27: "até 10 vezes"). */
export const MAX_RESEED_ATTEMPTS = 10;
/** Maior semente gravável (DATA_MODEL: `weeks.seed` 0..2.147.483.647). */
export const MAX_SEED = 2147483647;

export type ReproposeOutcome =
  | { readonly kind: 'changed'; readonly seed: number; readonly proposal: Proposal; readonly skippedWorse: boolean }
  | { readonly kind: 'onlyArrangement'; readonly skippedWorse: boolean };
// `skippedWorse`: true se alguma candidata foi pulada por deixar MAIS atividades sem lugar do que hoje. A UI pode usá-lo para
// o aviso honesto ("única disposição possível sem deixar atividades de fora"); não muda o comportamento.

/** Chave de uma sessão para comparar disposições: atividade, dia e horário (o índice não conta; "diferente" = outro dia ou horário). */
function key(s: ProposedSession): string {
  return `${s.activityId}:${s.day}:${s.start}:${s.end}`;
}

function sameArrangement(a: readonly ProposedSession[], b: readonly ProposedSession[]): boolean {
  if (a.length !== b.length) return false;
  const counts = new Map<string, number>();
  for (const s of a) counts.set(key(s), (counts.get(key(s)) ?? 0) + 1);
  for (const s of b) {
    const left = counts.get(key(s)) ?? 0;
    if (left === 0) return false;
    counts.set(key(s), left - 1);
  }
  return true;
}

function isCurrentShape(v: unknown): v is readonly ProposedSession[] {
  return (
    Array.isArray(v) &&
    v.every(
      (s: unknown) =>
        typeof s === 'object' &&
        s !== null &&
        Number.isInteger((s as ProposedSession).activityId) &&
        Number.isInteger((s as ProposedSession).day) &&
        Number.isInteger((s as ProposedSession).start) &&
        Number.isInteger((s as ProposedSession).end),
    )
  );
}

/**
 * Procura outra disposição para a semana. `current` é a disposição atual (inclui as travadas); `seed` é a semente atual.
 * Aceita uma candidata só se (1) difere da atual em ao menos uma sessão (outro dia ou horário) e (2) não deixa mais atividades
 * sem lugar do que hoje (conservador: "propor de novo" nunca troca uma disposição completa por uma que perde sessões).
 * Entrada inválida (inclusive travada de atividade desconhecida) = `INVALID_INPUT`.
 */
export function reproposeWeek(
  input: ProposalInput,
  current: readonly ProposedSession[],
  seed: number,
): Result<ReproposeOutcome, ProposalError> {
  if (!isCurrentShape(current) || !Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) {
    return { ok: false, error: 'INVALID_INPUT' };
  }
  const base = propose(input, seed);
  if (!base.ok) return base;
  const baseline = base.value.unplaced.length;
  let skippedWorse = false;
  for (let k = 1; k <= MAX_RESEED_ATTEMPTS; k += 1) {
    const next = seed + k;
    if (next > MAX_SEED) break;
    const r = propose(input, next);
    if (!r.ok) return r;
    if (r.value.unplaced.length > baseline) {
      skippedWorse = true;
      continue;
    }
    if (!sameArrangement(r.value.sessions, current)) return { ok: true, value: { kind: 'changed', seed: next, proposal: r.value, skippedWorse } };
  }
  return { ok: true, value: { kind: 'onlyArrangement', skippedWorse } };
}
