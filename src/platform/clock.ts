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
  /** Minutos à frente de UTC agora (Brasília = -180). */
  utcOffsetMinutes(): number;
}

const two = (n: number): string => String(n).padStart(2, '0');

export const systemClock: Clock = {
  nowSeconds: () => Math.floor(Date.now() / 1000),
  localNow: () => {
    const d = new Date();
    return { date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, minute: d.getHours() * 60 + d.getMinutes() };
  },
  utcOffsetMinutes: () => 0 - new Date().getTimezoneOffset(),
};

/** `AAAA-MM-DDTHH:MM:SS+HH:MM` do instante no deslocamento dado, sem fração (cabeçalho do arquivo exportado). */
export function isoWithOffset(seconds: Timestamp, offsetMinutes: number): string {
  const wall = new Date((seconds + offsetMinutes * 60) * 1000).toISOString().slice(0, 19);
  const size = Math.abs(offsetMinutes);
  return `${wall}${offsetMinutes < 0 ? '-' : '+'}${two(Math.floor(size / 60))}:${two(size % 60)}`;
}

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
    utcOffsetMinutes: () => 0,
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
