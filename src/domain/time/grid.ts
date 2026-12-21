// Horário em minutos do dia, 24 h e grade de 15 min (T-014; RN-01, RN-02, RN-08).
// Hora de parede no fuso do aparelho, sem conversão (RN-08). Nada de `Date`.

export const GRID_MINUTES = 15;
export const MINUTES_PER_DAY = 1440;

export type GridError = 'NOT_INTEGER' | 'OUT_OF_RANGE' | 'NOT_IN_GRID';
export type GridResult = { readonly ok: true; readonly value: number } | { readonly ok: false; readonly error: GridError };

export function isOnGrid(minutes: number): boolean {
  return Number.isInteger(minutes) && minutes % GRID_MINUTES === 0;
}

/**
 * Rejeição fora da grade (formulário e importação, RN-02/RN-71): nunca arredonda.
 * `role` 'start' vai de 0 a 1425 (24:00 não existe como início, RN-01); 'end' de 15 a 1440 (24:00 só como fim).
 */
export function checkGridTime(minutes: number, role: 'start' | 'end'): GridResult {
  if (!Number.isInteger(minutes)) return { ok: false, error: 'NOT_INTEGER' };
  const min = role === 'start' ? 0 : GRID_MINUTES;
  const max = role === 'start' ? MINUTES_PER_DAY - GRID_MINUTES : MINUTES_PER_DAY;
  if (minutes < min || minutes > max) return { ok: false, error: 'OUT_OF_RANGE' };
  if (!isOnGrid(minutes)) return { ok: false, error: 'NOT_IN_GRID' };
  return { ok: true, value: minutes };
}

export interface Rounded {
  readonly value: number;
  /** Aviso por campo ("ajustei de 9h07 para 09:00"): presente quando o valor mudou, com o original. */
  readonly adjustedFrom: number | null;
}

/**
 * Arredondamento do horário de fixo pelo interpretador (tabela de RN-02): minutos 00-07 descem, 08-22 vão a :15,
 * 23-37 a :30, 38-52 a :45, 53-59 sobem para a próxima hora (mais próximo; empate em 7,5 sobe).
 * Valor acima de 24:00 ou não inteiro: `null` (o interpretador pergunta).
 */
export function roundTimeToGrid(minutes: number): Rounded | null {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > MINUTES_PER_DAY) return null;
  const rest = minutes % GRID_MINUTES;
  const value = rest <= 7 ? minutes - rest : minutes + (GRID_MINUTES - rest);
  const clamped = Math.min(value, MINUTES_PER_DAY);
  return { value: clamped, adjustedFrom: clamped === minutes ? null : minutes };
}

/** Duração de atividade: sempre sobe ao próximo múltiplo de 15 (RN-02, RN-10 "ler 5 minutos" vira 15). */
export function roundDurationUp(minutes: number): Rounded | null {
  if (!Number.isInteger(minutes) || minutes <= 0 || minutes > MINUTES_PER_DAY) return null;
  const value = Math.ceil(minutes / GRID_MINUTES) * GRID_MINUTES;
  return { value, adjustedFrom: value === minutes ? null : minutes };
}

/** `HH:MM` em 24 h (1440 vira `24:00`); `null` se fora de 0..1440 ou não inteiro. */
export function formatMinutes(minutes: number): string | null {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > MINUTES_PER_DAY) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
