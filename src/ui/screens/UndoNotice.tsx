// Aviso com "Desfazer" (T-041, T-082; RF-17, RN-64): o único aviso, sobre a pilha de `app/history.ts`. Fica 10 s; com o
// foco do teclado nele, só sai quando o foco sair. Há vários lugares possíveis e só o de maior nível mostra: o da folha
// (2, só o que se faz nela), o da tela (1) e o geral do app (0).
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { claimFocus, lastStep, noticeShown, subscribeHistory, undoLast, type StepKind } from '../../app/history';
import type { WeekErrorCode } from '../../app/week-adjust';
import { t, type MessageKey } from '../i18n/pt-BR';

export const STEP_MESSAGES: Readonly<Record<StepKind, MessageKey>> = {
  move: 'adjust.saved.move',
  duration: 'adjust.saved.duration',
  remove: 'adjust.saved.remove',
  add: 'adjust.saved.add',
  lock: 'adjust.saved.lock',
  unlock: 'adjust.saved.unlock',
  repropose: 'adjust.saved.repropose',
  accept: 'adjust.saved.accept',
  build: 'undo.step.build',
  itemsAdded: 'undo.step.itemsAdded',
  itemAdded: 'undo.step.itemAdded',
  itemSaved: 'undo.step.itemSaved',
  itemRemoved: 'undo.step.itemRemoved',
  typeSaved: 'undo.step.typeSaved',
  typeRemoved: 'undo.step.typeRemoved',
  taskAdded: 'undo.step.taskAdded',
  taskSaved: 'undo.step.taskSaved',
  taskDone: 'undo.step.taskDone',
  taskUndone: 'undo.step.taskUndone',
  taskOrder: 'undo.step.taskOrder',
  taskRemoved: 'tasks.removed',
  taskMoved: 'tasks.moved',
  taskDiscarded: 'tasks.discarded',
  stepAdded: 'undo.step.stepAdded',
  stepSaved: 'undo.step.stepSaved',
  stepChecked: 'subroutine.checked',
  stepUnchecked: 'subroutine.unchecked',
  stepMoved: 'subroutine.moved',
  stepRemoved: 'subroutine.removed',
  stepsUnchecked: 'subroutine.uncheckedAll',
};

/** Passos em que o controle tocado some da tela: o foco vai para "Desfazer". Nos demais, o foco não se mexe. */
const TAKES_FOCUS: ReadonlySet<StepKind> = new Set<StepKind>([
  'move', 'duration', 'remove', 'add', 'lock', 'unlock', 'repropose', 'accept',
  'taskRemoved', 'taskMoved', 'taskDiscarded',
  'stepChecked', 'stepUnchecked', 'stepRemoved', 'stepsUnchecked',
]);

/** Passos já anunciados como estado. Nos demais, a própria tela tem a sua confirmação: o aviso só é região viva. */
const IS_STATUS: ReadonlySet<StepKind> = new Set<StepKind>([...TAKES_FOCUS, 'stepMoved']);

const undoMessage = (code: 'undone' | WeekErrorCode): MessageKey => {
  if (code === 'undone') return 'undo.done';
  if (code === 'UNDO_CONFLICT') return 'undo.conflict';
  if (code === 'ACTIVITY_NOT_FOUND') return 'undo.activityGone';
  if (code === 'SESSION_OVER_FIXED') return 'undo.overFixed';
  return code === 'WEEK_FROZEN' ? 'undo.frozen' : 'undo.failed';
};

interface Host {
  readonly level: number;
  /** Tem o que mostrar agora: os de nível menor se calam. */
  readonly has: () => boolean;
}
const hosts: Host[] = [];
const hostListeners = new Set<() => void>();
const hostsChanged = () => hostListeners.forEach((listener) => listener());

interface Props {
  readonly level?: 0 | 1 | 2;
  /** O foco fica onde está (marcar passos na folha). */
  readonly keepFocus?: boolean;
  /** O botão vai sair da tela com o foco nele: quem chama leva o foco a um alvo estável, para não cair no `body`. */
  readonly onFocusLost: () => void;
}

export function UndoNotice({ level = 1, keepFocus = false, onFocusLost }: Props) {
  const [, setTick] = useState(0);
  // o foco do teclado segurou o aviso além dos 10 s e depois saiu
  const [left, setLeft] = useState(0);
  // abrir a folha não muda o que está atrás dela
  const [since] = useState(() => lastStep()?.id ?? 0);
  const button = useRef<HTMLButtonElement>(null);

  // o da folha só mostra o que foi feito nela
  const own = (s: ReturnType<typeof noticeShown>) => s !== null && (level < 2 || s.step.id > since);

  useLayoutEffect(() => {
    const update = () => setTick((n) => n + 1);
    const unsubscribe = subscribeHistory(update);
    const self: Host = {
      level,
      has: () => {
        const s = noticeShown();
        return own(s) && (s!.result !== null || !s!.expired);
      },
    };
    hosts.push(self);
    hostListeners.add(update);
    hostsChanged();
    return () => {
      unsubscribe();
      hostListeners.delete(update);
      hosts.splice(hosts.indexOf(self), 1);
      hostsChanged();
    };
  }, []);

  const current = noticeShown();
  // nunca dois "Desfazer": quem tem o que mostrar no nível de cima cala os de baixo
  const covered = hosts.some((h) => h.level > level && h.has());
  const shown = own(current) && !covered ? current : null;
  const step = shown?.step ?? null;
  const pending = shown !== null && shown.result === null;
  const held = pending && shown.expired && left !== step!.id && button.current?.matches(':focus-visible') === true;
  const visible = shown !== null && (!pending || !shown.expired || held);
  const wantsFocus = visible && pending && !shown.expired && !keepFocus && TAKES_FOCUS.has(step!.kind);
  // o passo marcado na folha não puxa o foco quando ela fecha e o aviso passa para a tela
  useEffect(() => {
    if (keepFocus && visible) claimFocus(step!.id);
  }, [keepFocus, visible, step?.id]);

  useEffect(() => {
    if (!wantsFocus) return;
    // depois de a folha sair da tela; o botão é fixo: sem rolar, senão o `scroll-padding` tira da vista o que se tocou
    const later = setTimeout(() => {
      if (button.current && claimFocus(step!.id)) button.current.focus({ preventScroll: true });
    });
    return () => clearTimeout(later);
  }, [wantsFocus, step?.id]);

  // o botão focado sai da tela (prazo vencido ou desfeito): o foco vai para um alvo estável
  const focused = useRef(false);
  const showButton = visible && pending;
  useEffect(() => {
    if (showButton || !focused.current) return;
    focused.current = false;
    if (document.activeElement === document.body) onFocusLost();
  }, [showButton]);

  const text = visible ? t(pending ? STEP_MESSAGES[step!.kind] : undoMessage(shown.result!)) : null;
  return (
    <div class={text === null ? 'notice' : 'notice on'}>
      <p role={(shown ? shown.result !== null || IS_STATUS.has(step!.kind) : level > 0) ? 'status' : undefined} aria-live="polite">
        {text}
      </p>
      {showButton && (
        <button
          ref={button}
          type="button"
          class="btn"
          onClick={() => {
            // o toque pode não focar o botão: aí o foco já está no `body`
            focused.current = document.activeElement === button.current || document.activeElement === document.body;
            void undoLast();
          }}
          onFocus={() => (focused.current = true)}
          onBlur={(e) => {
            if (!noticeShown()?.expired) {
              if (e.relatedTarget !== null) focused.current = false;
              return;
            }
            focused.current = false;
            setLeft(step!.id);
          }}
        >
          {t('undo.action')}
        </button>
      )}
    </div>
  );
}
