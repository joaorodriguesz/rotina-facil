// Política dos lembretes da subrotina (T-077; RF-27, RN-80..82, D-38; ARCHITECTURE seção 11, "Lembretes").
// Pura: a hora chega pronta de quem chama (relógio injetado) e o estado anterior entra e sai como valor serializável.
// Não há alarme com o app fechado (RN-82): o que venceu sem avaliação não se acumula, só o intervalo atual dispara.
import { DEFAULT_REMINDER } from '../model/settings';
import type { ChecklistItem, Id, Minutes, ReminderSetting, Timestamp } from '../model/types';
import { itemsOfType } from '../rules/subroutine';
import { toDayNumber, type DateStr } from '../time/calendar';
import { MINUTES_PER_DAY } from '../time/grid';

export interface ReminderNow {
  /** Data e minuto de parede do aparelho (D-17): decidem o bloco e o intervalo. */
  readonly date: DateStr;
  readonly minute: Minutes;
  /** Segundos desde 1970 UTC: não mudam no horário de verão; decidem o que fazer se a hora de parede voltar. */
  readonly seconds: Timestamp;
}

/** Ocorrência datada de um bloco (fixo sem supressão ou sessão da semana gravada). */
export interface ReminderBlock {
  readonly date: DateStr;
  readonly typeId: Id;
  readonly start: Minutes;
  readonly end: Minutes;
  /** 2ª metade de um par noturno (RN-66): continua o bloco da véspera em vez de começar outro. */
  readonly continued?: boolean;
}

/** Último aviso de um tipo. Persistido por quem chama (M5): é o que impede repetir ao recarregar. */
export interface ReminderMark {
  readonly typeId: Id;
  /** Início do bloco que gerou o aviso (data e minuto). */
  readonly blockKey: string;
  /** Intervalo avisado, contado do início do bloco (0 = entrada). */
  readonly slot: number;
  readonly firedAt: Timestamp;
  readonly intervalMin: number;
  /** Fim do bloco, em minutos de parede desde 1970-01-01: depois dele a marca é podada. */
  readonly endsAt: number;
  /** A pessoa fechou a faixa deste intervalo (T-078): o aviso seguinte nasce sem a marca. */
  readonly dismissed?: true;
}

export interface ActiveReminder {
  readonly typeId: Id;
  /** Itens não feitos, na ordem da pessoa (RN-84). */
  readonly pending: readonly ChecklistItem[];
  /** `true` só na avaliação em que o aviso vence; a faixa no app vale enquanto o lembrete estiver na lista. */
  readonly due: boolean;
}

export interface ReminderInput {
  readonly now: ReminderNow;
  /** Blocos de ontem e de hoje, no mínimo (um bloco que vira a meia-noite começa ontem). Os de outros dias são ignorados. */
  readonly blocks: readonly ReminderBlock[];
  readonly items: readonly ChecklistItem[];
  /** `Settings.reminders`: tipo sem entrada usa o padrão (ligado, 30 min; RN-81). */
  readonly settings: readonly ReminderSetting[];
  readonly marks: readonly ReminderMark[];
}

export interface ReminderOutcome {
  /** Um por tipo, em ordem de `typeId` (tipos juntos são agrupados por quem mostra). */
  readonly reminders: readonly ActiveReminder[];
  readonly marks: readonly ReminderMark[];
}

interface Span {
  readonly start: number;
  end: number;
}

const absolute = (date: DateStr, minute: number): number => toDayNumber(date) * MINUTES_PER_DAY + minute;

/**
 * Trecho do tipo que cobre `at` (início <= at < fim). Blocos que se cruzam viram um só, contado do primeiro início;
 * blocos que só encostam são separados, salvo as duas metades de um par noturno.
 */
function coveringSpan(blocks: readonly ReminderBlock[], at: number): Span | null {
  const list = blocks
    .map((b) => ({ start: absolute(b.date, b.start), end: absolute(b.date, b.end), continued: b.continued === true }))
    // no mesmo início, a continuação vem antes para se ligar à véspera
    .sort((a, b) => a.start - b.start || Number(b.continued) - Number(a.continued));
  const spans: Span[] = [];
  for (const b of list) {
    const last = spans[spans.length - 1];
    if (last !== undefined && (b.start < last.end || (b.continued && b.start === last.end))) last.end = Math.max(last.end, b.end);
    else spans.push({ start: b.start, end: b.end });
  }
  return spans.find((s) => s.start <= at && at < s.end) ?? null;
}

/**
 * RN-80: há lembrete de um tipo quando está ligado, tem item pendente e um bloco dele cobre agora. Vence na entrada do
 * bloco e a cada intervalo contado do início, no máximo uma vez por intervalo. Se a hora de parede voltar (fim do
 * horário de verão, relógio acertado), um intervalo já passado só vence de novo depois de um intervalo real, ou se o
 * relógio absoluto também voltou.
 */
export function dueReminders(input: ReminderInput): ReminderOutcome {
  const { now } = input;
  const at = absolute(now.date, now.minute);
  const recent = (m: ReminderMark): boolean => {
    const elapsed = now.seconds - m.firedAt;
    return elapsed >= 0 && elapsed < m.intervalMin * 60;
  };
  const marks = new Map(input.marks.filter((m) => m.endsAt > at || recent(m)).map((m) => [m.typeId, m]));
  const reminders: ActiveReminder[] = [];

  for (const typeId of [...new Set(input.blocks.map((b) => b.typeId))].sort((a, b) => a - b)) {
    const { enabled, intervalMin } = input.settings.find((s) => s.typeId === typeId) ?? DEFAULT_REMINDER;
    if (!enabled) continue;
    const pending = itemsOfType(input.items, typeId).filter((i) => !i.done);
    if (pending.length === 0) continue;
    const span = coveringSpan(input.blocks.filter((b) => b.typeId === typeId), at);
    if (span === null) continue;

    const blockKey = `${span.start}`;
    const slot = Math.floor((at - span.start) / intervalMin);
    const last = marks.get(typeId);
    // trocar o intervalo muda a contagem: vale o tempo real desde o último aviso (RF-28: a partir do próximo)
    const due =
      last === undefined ||
      last.blockKey !== blockKey ||
      (last.intervalMin === intervalMin ? slot > last.slot || (slot < last.slot && !recent(last)) : !recent({ ...last, intervalMin }));
    if (due) marks.set(typeId, { typeId, blockKey, slot, firedAt: now.seconds, intervalMin, endsAt: span.end });
    else marks.set(typeId, { ...last, endsAt: span.end });
    reminders.push({ typeId, pending, due });
  }
  return { reminders, marks: [...marks.values()].sort((a, b) => a.typeId - b.typeId) };
}
