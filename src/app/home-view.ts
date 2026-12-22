// Tela inicial (T-095; D-83). Funções puras sobre a leitura da semana (`loadWeekView`) e a lógica do Dia: o que há hoje,
// o que está em andamento, o próximo, o tempo livre e os lembretes, calculados só com o app aberto.
import type { DateStr } from '../domain/time/calendar';
import { dayEntries } from './day-view';
import { freeMinutes, type WeekBlock, type WeekView } from './week-view';

export interface HomeItem {
  readonly block: WeekBlock;
  readonly state: 'done' | 'current' | 'next' | 'later';
}

export interface HomeDay {
  /** Compromissos fixos e sessões de hoje, em ordem de horário. */
  readonly items: readonly HomeItem[];
  readonly current: readonly WeekBlock[];
  /** Os que começam no próximo horário de hoje (mais de um só quando começam juntos). */
  readonly next: readonly WeekBlock[];
  /** Minutos livres do dia ativo: o dia inteiro e daqui até o fim. */
  readonly free: number;
  readonly freeLeft: number;
}

export type Reminder = 'not-fit' | 'not-built' | 'pending';

/** `null`: a semana carregada não contém `date` (o dia virou e a semana nova ainda está sendo lida). */
export function homeDay(view: WeekView, date: DateStr, minute: number): HomeDay | null {
  const column = view.days.findIndex((d) => d.date === date);
  if (column < 0) return null;
  const blocks = dayEntries(view.blocks, column, view.activeStart, view.activeEnd).flatMap((e) => (e.kind === 'block' ? [e.block] : []));
  const nextStart = blocks.find((b) => b.start > minute)?.start;
  const items = blocks.map((block): HomeItem => {
    if (block.end <= minute) return { block, state: 'done' };
    if (block.start <= minute) return { block, state: 'current' };
    return { block, state: block.start === nextStart ? 'next' : 'later' };
  });
  const inState = (state: HomeItem['state']) => items.filter((i) => i.state === state).map((i) => i.block);
  return {
    items,
    current: inState('current'),
    next: inState('next'),
    free: view.free[column]!,
    freeLeft: freeMinutes(blocks, Math.max(view.activeStart, minute), view.activeEnd)[column]!,
  };
}

/** Só sobre o que existe: atividades que não couberam, semana sem sessões ou com o que ainda cabe. */
export function weekReminders(view: WeekView): readonly Reminder[] {
  if (!view.canBuild) return [];
  const out: Reminder[] = [];
  const built = view.blocks.some((b) => b.kind === 'session');
  if (view.notFit > 0) out.push('not-fit');
  else if (!built) out.push('not-built');
  if (built && view.pending > 0) out.push('pending');
  return out;
}
