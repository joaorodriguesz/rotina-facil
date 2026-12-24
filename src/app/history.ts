// Desfazer da sessão (T-082; RF-17, RN-64, RN-28, SEC-31): a ÚNICA pilha de passos e o estado do aviso. Só em memória,
// nunca gravada. Cada passo guarda só o inverso que o caso de uso já devolveu; o desconto do ajuste vem dele (RN-28).
// Sem refazer. Os textos são da UI: aqui o passo é um código.
import type { UndoStep, WeekErrorCode } from './week-adjust';

export const HISTORY_MAX = 20;
export const NOTICE_MS = 10_000;

export type StepKind =
  | 'move' | 'duration' | 'remove' | 'add' | 'lock' | 'unlock' | 'repropose' | 'accept' | 'build'
  | 'itemsAdded' | 'itemAdded' | 'itemSaved' | 'itemRemoved'
  | 'typeSaved' | 'typeRemoved'
  | 'taskAdded' | 'taskSaved' | 'taskDone' | 'taskUndone' | 'taskOrder' | 'taskRemoved' | 'taskMoved' | 'taskDiscarded'
  | 'stepAdded' | 'stepSaved' | 'stepChecked' | 'stepUnchecked' | 'stepMoved' | 'stepRemoved' | 'stepsUnchecked';

export interface Step {
  readonly id: number;
  readonly kind: StepKind;
  readonly undo: UndoStep;
}

export interface Shown {
  readonly step: Step;
  /** `null` = ainda dá para desfazer pelo aviso. */
  readonly result: 'undone' | WeekErrorCode | null;
  /** Passaram os 10 s. */
  readonly expired: boolean;
}

const steps: Step[] = [];
let shown: Shown | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let nextId = 1;
let busy = false;
let focusClaimed = 0;
const listeners = new Set<() => void>();
const undoneListeners = new Set<() => void>();

function show(next: Shown | null): void {
  clearTimeout(timer);
  shown = next;
  if (next !== null && next.result === null && !next.expired) {
    timer = setTimeout(() => show({ ...next, expired: true }), NOTICE_MS);
  }
  for (const listener of [...listeners]) listener();
}

export const historySize = (): number => steps.length;
export const lastStep = (): Step | null => steps[steps.length - 1] ?? null;
export const noticeShown = (): Shown | null => shown;

export function subscribeHistory(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Avisa quem mostra dados de que um passo foi desfeito (ou recusado): é hora de reler. */
export function onUndone(listener: () => void): () => void {
  undoneListeners.add(listener);
  return () => void undoneListeners.delete(listener);
}

export function recordStep(kind: StepKind, undo: UndoStep): void {
  const step: Step = { id: nextId++, kind, undo };
  steps.push(step);
  if (steps.length > HISTORY_MAX) steps.shift();
  show({ step, result: null, expired: false });
}

/** Tira o aviso da tela; o passo continua no histórico. */
export function dismissNotice(): void {
  if (shown !== null) show(null);
}

export function clearHistory(): void {
  steps.length = 0;
  show(null);
}

/** `true` só na primeira vez: o aviso que reaparece em outra tela não puxa o foco de novo. */
export function claimFocus(id: number): boolean {
  if (focusClaimed === id) return false;
  focusClaimed = id;
  return true;
}

/**
 * Desfaz o último passo. Recusado, o histórico inteiro sai: um inverso mais antigo poderia passar por cima do que ficou
 * sem desfazer.
 */
export async function undoLast(): Promise<void> {
  const step = lastStep();
  if (step === null || busy) return;
  busy = true;
  let result: 'undone' | WeekErrorCode;
  try {
    result = await step.undo();
  } catch {
    result = 'DATA_ERROR';
  }
  busy = false;
  if (result !== 'undone') steps.length = 0;
  else if (steps.includes(step)) steps.splice(steps.indexOf(step), 1);
  show({ step, result, expired: false });
  for (const listener of [...undoneListeners]) listener();
}
