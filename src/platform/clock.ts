// Relógio injetável (T-017; ARCHITECTURE seção 2, NFR-15): único lugar que lê a hora do aparelho.
// O domínio e a persistência nunca leem relógio: recebem o carimbo pronto do caso de uso, que usa um `Clock`.
import type { Timestamp } from '../domain/model/types';
import type { DateStr } from '../domain/time/calendar';

/** Hora de parede do aparelho (D-17): data `AAAA-MM-DD` e minuto do dia (0..1439). */
export interface LocalNow {
  readonly date: DateStr;
  readonly minute: number;
}

export interface Clock {
  /** Segundos desde 1970 UTC, inteiro (carimbos de `createdAt`, `updatedAt`, `doneAt`, `accepted`). */
  nowSeconds(): Timestamp;
  /** Data e hora locais de agora ("semana passada" e "horário de hoje já passado", RN-65 e RN-06). */
  localNow(): LocalNow;
}

const two = (n: number): string => String(n).padStart(2, '0');

export const systemClock: Clock = {
  nowSeconds: () => Math.floor(Date.now() / 1000),
  localNow: () => {
    const d = new Date();
    return { date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, minute: d.getHours() * 60 + d.getMinutes() };
  },
};

/** Relógio controlável para testes: começa em `startSeconds` e só anda quando pedido. A hora local dele é a UTC (não depende do fuso da máquina). */
export interface FakeClock extends Clock {
  set(seconds: Timestamp): void;
  advance(seconds: number): void;
}

export function createFakeClock(startSeconds: Timestamp): FakeClock {
  if (!Number.isInteger(startSeconds)) throw new RangeError('startSeconds precisa ser inteiro');
  let now = startSeconds;
  return {
    nowSeconds: () => now,
    localNow: () => {
      const d = new Date(now * 1000);
      return { date: d.toISOString().slice(0, 10), minute: d.getUTCHours() * 60 + d.getUTCMinutes() };
    },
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
