// Camada platform: adaptadores. Por enquanto relógio (T-017) e anti-moldura (T-030); os demais vêm com suas tarefas.
export { createFakeClock, systemClock } from './clock';
export type { Clock, FakeClock } from './clock';
export { isFramed } from './framing';
export type { FrameWindow } from './framing';
