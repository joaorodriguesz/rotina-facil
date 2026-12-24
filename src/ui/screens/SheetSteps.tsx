// Passos da subrotina na folha de detalhes (T-104; RF-25, RN-78), na Semana e no Dia. A lista é do tipo: aqui só se marca
// (com "Desfazer") e se vai à tela da lista. Semana passada (RN-65) e aba só de leitura: só consulta. Textos são dados da
// pessoa: só como texto (SEC-01). O rodapé fica fixo para "Fechar" e "Desfazer" seguirem à mão em lista longa.
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { reminderDriver } from '../../app/reminders';
import { getStorageStatus, subscribeStorageStatus } from '../../app/storage-status';
import { loadTypeItems, setItemDone, type ItemProblem } from '../../app/subroutine';
import type { ChecklistItem, Id, RoutineType } from '../../domain/model/types';
import { t } from '../i18n/pt-BR';
import { useTapGuard } from '../tap-guard';
import { Problem } from './SubroutineScreen';
import { progressLabel } from './subroutine-summary';
import { UndoNotice, type Notice } from './UndoNotice';

type Lists = ReadonlyMap<Id, readonly ChecklistItem[]>;

interface Props {
  /** Os tipos dos blocos da folha, sem repetir. */
  readonly types: readonly RoutineType[];
  readonly frozen: boolean;
  readonly onList: (type: Id) => void;
  readonly onChanged: (() => void) | undefined;
  readonly onClose: () => void;
}

export function SheetSteps({ types, frozen, onList, onChanged, onClose }: Props) {
  const [lists, setLists] = useState<Lists | null>(null);
  const [failed, setFailed] = useState(false);
  const [readOnly, setReadOnly] = useState(() => getStorageStatus().readOnly);
  const [problem, setProblem] = useState<ItemProblem | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const busy = useRef(false);
  const close = useRef<HTMLButtonElement>(null);
  const marked = useRef<HTMLInputElement | null>(null);
  const ids = types.map((type) => type.id).join();

  const load = useCallback(async () => {
    const read = await Promise.all(types.map(async (type) => [type.id, await loadTypeItems(type.id)] as const));
    const next = new Map<Id, readonly ChecklistItem[]>();
    for (const [id, result] of read) {
      if (!result.ok) return setFailed(true);
      next.set(id, result.value);
    }
    setFailed(false);
    setLists(next);
  }, [ids]);
  useEffect(() => void load().catch(() => setFailed(true)), [load]);

  useEffect(() => {
    const unsubscribe = subscribeStorageStatus((status) => setReadOnly(status.readOnly));
    setReadOnly(getStorageStatus().readOnly);
    return unsubscribe;
  }, []);

  // a folha cresce para cima quando a lista chega: o segundo toque não marca nada
  useTapGuard(lists ? [...lists.values()].flatMap((list) => list.map((i) => i.id)).join() : 'loading');

  const changed = async () => {
    await load();
    onChanged?.();
    void reminderDriver.refresh().catch(() => undefined);
  };

  const mark = async (id: Id, done: boolean) => {
    busy.current = true;
    setProblem(null);
    const outcome = await setItemDone(id, done);
    await changed().catch(() => setFailed(true));
    busy.current = false;
    // o foco fica na caixa: marcar vários passos seguidos não rola a folha
    setNotice(outcome.ok ? { message: done ? 'subroutine.checked' : 'subroutine.unchecked', undo: outcome.undo, keepFocus: true } : null);
    if (!outcome.ok) setProblem(outcome.problem);
  };

  // o "Desfazer" sai da tela: o foco volta à caixa marcada; com o teclado, rola até ela
  const focusBack = () => {
    const box = marked.current;
    if (!box?.isConnected || box.disabled) return close.current?.focus({ preventScroll: true });
    box.focus({ preventScroll: !document.activeElement?.matches(':focus-visible') });
  };

  const locked = frozen || readOnly;
  const markable = !locked && [...(lists?.values() ?? [])].some((list) => list.length > 0);

  return (
    <>
      {failed && (
        <p class="error" role="alert">
          {t('subroutine.loadFailed')}
        </p>
      )}
      {lists &&
        types.map((type) => {
          const list = lists.get(type.id) ?? [];
          const name = type.name;
          const heading = `steps-${type.id}`;
          return (
            <section key={type.id} class="sheet-steps" aria-labelledby={heading}>
              <h3 id={heading}>{t('steps.title', { name })}</h3>
              <p class="hint">{t('steps.scope', { name })}</p>
              {/* antes da lista: o atalho não some no fim de uma lista longa */}
              {/* só de leitura e sem passos: não há o que criar */}
              {!(readOnly && list.length === 0) && (
                <a
                  class="btn"
                  href="#/subrotina"
                  aria-label={t(list.length === 0 ? 'steps.createLabel' : 'steps.editLabel', { name })}
                  onClick={() => onList(type.id)}
                >
                  {t(list.length === 0 ? 'steps.create' : 'steps.edit')}
                </a>
              )}
              {list.length === 0 ? (
                <>
                  <p>{t('steps.empty')}</p>
                  {readOnly && <p class="hint">{t('steps.readOnlyEmpty')}</p>}
                </>
              ) : (
                <>
                  <p class="hint">{progressLabel({ pending: list.filter((i) => !i.done).length, total: list.length })}</p>
                  {locked && <p class="hint">{t(frozen ? 'steps.frozen' : 'steps.readOnly')}</p>}
                  <ul class="task-list">
                    {list.map((item) => (
                      <li key={item.id} class={item.done ? 'task done' : 'task'}>
                        <label class="task-check">
                          <input
                            type="checkbox"
                            checked={item.done}
                            disabled={locked}
                            onChange={(e) => {
                              const done = e.currentTarget.checked;
                              // gravação em andamento: o toque não conta e a caixa volta
                              if (busy.current) e.currentTarget.checked = item.done;
                              else {
                                marked.current = e.currentTarget;
                                void mark(item.id, done);
                              }
                            }}
                          />
                          <span class="task-name">{item.text}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          );
        })}
      <div class={markable ? 'sheet-foot markable' : 'sheet-foot'}>
        {problem && <Problem problem={problem} />}
        <UndoNotice notice={notice} onUndone={() => void changed().catch(() => setFailed(true))} onFocusLost={focusBack} />
        <button ref={close} type="button" class="btn" autofocus onClick={onClose}>
          {t('week.close')}
        </button>
      </div>
    </>
  );
}
