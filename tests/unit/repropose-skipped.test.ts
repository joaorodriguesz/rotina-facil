// `skippedWorse` de `reproposeWeek` (T-027; RN-27, revisão M2). Um caso natural é teórico (0 em 20.000 casos apertados),
// então `propose` é trocada por uma dublê que devolve candidatas piores nas primeiras sementes.
import { describe, expect, it, vi } from 'vitest';
import type { Proposal, ProposalInput, ProposedSession } from '../../src/domain';

const session = (start: number): ProposedSession => ({ activityId: 1, index: 0, day: 0, start, end: start + 60, outsideWindow: false });
const lost = { activityId: 2, index: 0, reason: 'no_gap' } as unknown as Proposal['unplaced'][number];

// semente 0 = atual (sem perdas); 1 e 2 = pior (uma sobra); 3 = igual à atual; 4 = diferente e sem perdas; 101 = pior; as demais = igual à atual.
vi.mock('../../src/domain/proposal/propose', () => ({
  propose: (_input: unknown, seed: number) => {
    const bySeed: Record<number, Proposal> = {
      0: { sessions: [session(600)], unplaced: [] },
      1: { sessions: [session(660)], unplaced: [lost] },
      2: { sessions: [session(720)], unplaced: [lost] },
      3: { sessions: [session(600)], unplaced: [] },
      4: { sessions: [session(780)], unplaced: [] },
      101: { sessions: [session(660)], unplaced: [lost] },
    };
    return { ok: true, value: bySeed[seed] ?? { sessions: [session(600)], unplaced: [] } };
  },
}));

const { reproposeWeek } = await import('../../src/domain/proposal/repropose');
const INPUT = {} as ProposalInput;

describe('RN-27a: skippedWorse', () => {
  it('RN-27a: candidata pior pulada e outra aceita depois = changed com skippedWorse true', () => {
    const r = reproposeWeek(INPUT, [session(600)], 0);
    expect(r).toMatchObject({ ok: true, value: { kind: 'changed', seed: 4, skippedWorse: true } });
  });

  it('RN-27a: só candidatas piores ou iguais = onlyArrangement com skippedWorse true', () => {
    expect(reproposeWeek(INPUT, [session(600)], 100)).toEqual({ ok: true, value: { kind: 'onlyArrangement', skippedWorse: true } });
  });

  it('RN-27a: nenhuma candidata pulada = skippedWorse false', () => {
    expect(reproposeWeek(INPUT, [session(600)], 200)).toEqual({ ok: true, value: { kind: 'onlyArrangement', skippedWorse: false } });
  });
});
