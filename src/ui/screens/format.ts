// Formatação de hora e duração para as opções das perguntas (tela 05). Só monta texto com o catálogo.
import { t, type MessageKey } from '../i18n/pt-BR';

const two = (n: number): string => String(n).padStart(2, '0');

function periodKey(minutes: number): MessageKey {
  if (minutes === 1440) return 'time.midnight';
  if (minutes === 720) return 'time.noon';
  if (minutes < 360) return 'time.dawn';
  if (minutes < 720) return 'time.morning';
  return minutes < 1080 ? 'time.afternoon' : 'time.night';
}

export function timeLabel(minutes: number): string {
  return t('time.value', { time: `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`, period: t(periodKey(minutes)) });
}

export function durationLabel(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return t('duration.minutes', { minutes });
  return minutes === 0 ? t('duration.hours', { hours }) : t('duration.both', { hours, minutes });
}

/** "7h", "7h30": cabe na coluna da grade. */
export function hoursLabel(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return minutes === 0 ? t('duration.compact', { hours }) : t('duration.compactBoth', { hours, minutes: two(minutes) });
}

/** "09:00"; 1440 vira "24:00". */
export function clockLabel(minutes: number): string {
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
}

/** Valor de `<input type="time">`. 24:00 não existe no seletor: aparece como 00:00. */
export function timeValue(minutes: number | null): string {
  if (minutes === null) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

/** Minutos desde 00:00; vazio ou incompleto é `null`. Como fim, 00:00 vale 24:00 (RF-06). */
export function timeMinutes(value: string, edge: 'start' | 'end'): number | null {
  const match = /^(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return edge === 'end' && minutes === 0 ? 1440 : minutes;
}

/** "segunda, quarta e sexta": sem repetir, na ordem da semana. */
export function daysInWords(days: readonly number[]): string {
  const names = [...new Set(days)].sort((a, b) => a - b).map((d) => t(`day.long.${d}` as MessageKey).toLocaleLowerCase('pt-BR'));
  const last = names.pop() ?? '';
  return names.length === 0 ? last : `${names.join(', ')} e ${last}`;
}
