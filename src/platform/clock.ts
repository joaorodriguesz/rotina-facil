// Relógio injetável (T-017; ARCHITECTURE seção 2, NFR-15): único lugar que lê a hora do aparelho.
// O domínio e a persistência nunca leem relógio: recebem o carimbo pronto do caso de uso, que usa um `Clock`.
import type { Timestamp } from '../domain/model/types';

export interface Clock {
  /** Segundos desde 1970 UTC, inteiro (carimbos de `createdAt`, `updatedAt`, `doneAt`, `accepted`). */
  nowSeconds(): Timestamp;
}

export const systemClock: Clock = {
  nowSeconds: () => Math.floor(Date.now() / 1000),
};

/** Relógio controlável para testes: começa em `startSeconds` e só anda quando pedido. */
export interface FakeClock extends Clock {
  set(seconds: Timestamp): void;
  advance(seconds: number): void;
}

export function createFakeClock(startSeconds: Timestamp): FakeClock {
  if (!Number.isInteger(startSeconds)) throw new RangeError('startSeconds precisa ser inteiro');
  let now = startSeconds;
  return {
    nowSeconds: () => now,
    set(seconds) {
      if (!Number.isInteger(seconds)) throw new RangeError('seconds precisa ser inteiro');
      now = seconds;
    },
    advance(seconds) {
      if (!Number.isInteger(seconds)) throw new RangeError('seconds precisa ser inteiro');
      now += seconds;
    },
  };
}
