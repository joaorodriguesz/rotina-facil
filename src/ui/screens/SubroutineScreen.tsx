// Tela 21, subrotina de um tipo (T-051, T-103; RF-25, RN-77, RN-78, D-39). Marcar e adicionar na lista; "Editar" mostra a
// alça de ordem (arrastar, tocar para "Subir"/"Descer" ou setas do teclado), mudar o texto e apagar. Marcar, reordenar,
// apagar e "Desmarcar todos" têm "Desfazer". Textos são dados da pessoa: só como texto (SEC-01).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { loadTypes, setTypeTarget } from '../../app/routine-types';
import {
  addItem,
  editItem,
  getSubroutineTarget,
  ITEM_TEXT_MAX,
  ITEMS_MAX,
  loadTypeItems,
  moveItem,
  removeItem,
  setItemDone,
  uncheckAll,
  type ItemOutcome,
  type ItemProblem,
} from '../../app/subroutine';
import type { ChecklistItem, Id, RoutineType } from '../../domain/model/types';
import { Icon } from '../components/Icon';
import { faArrowDown, faArrowLeft, faArrowUp, faBars, faPlus, faTrashCan, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useDragSort } from '../useDragSort';
import { useUnsaved } from '../useUnsaved';
import { hasPreviousScreen } from '../routes';
import { useTapGuard } from '../tap-guard';
import { TYPE_ICONS } from './ItemFields';
import { progressLabel } from './subroutine-summary';
import { UndoNotice, type Notice } from './UndoNotice';

const problemText = (problem: ItemProblem): string => t(`subroutine.error.${problem}` as MessageKey, { max: ITEM_TEXT_MAX, items: ITEMS_MAX });
const isTextProblem = (problem: ItemProblem | null): boolean => problem?.startsWith('text') ?? false;

export function Problem({ problem, id }: { problem: ItemProblem; id?: string }) {
  return (
    <p class="error" role="alert" id={id}>
      <Icon icon={faTriangleExclamation} />
      <span>{problemText(problem)}</span>
    </p>
  );
}

interface TextFormProps {
  readonly item: ChecklistItem;
  readonly onSaved: () => void;
  readonly onCancel: () => void;
}

function TextForm({ item, onSaved, onCancel }: TextFormProps) {
  const [text, setText] = useState(item.text);
  const [problem, setProblem] = useState<ItemProblem | null>(null);
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  useUnsaved(text !== item.text);
  const submit = async (event: Event) => {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setProblem(null);
    const outcome = await editItem(item.id, text);
    busy.current = false;
    if (outcome.ok) onSaved();
    else setProblem(outcome.problem);
  };

  return (
    <form class="task-form" noValidate onSubmit={submit}>
      <label class="stacked">
        <span>{t('subroutine.text')}</span>
        <input
          ref={input}
          class="text-input"
          type="text"
          value={text}
          aria-invalid={isTextProblem(problem)}
          aria-describedby={problem ? 'error-item' : undefined}
          onInput={(e) => setText(e.currentTarget.value)}
        />
      </label>
      {problem && <Problem problem={problem} id="error-item" />}
      <div class="actions">
        <button type="button" class="btn" onClick={onCancel}>
          {t('items.cancel')}
        </button>
        <button type="submit" class="btn primary">
          {t('form.save')}
        </button>
      </div>
    </form>
  );
}

function UncheckAll({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  useTapGuard(String(asking));
  // foco na ação segura ao perguntar; ao desistir, volta para o botão
  useEffect(() => {
    if (asking) cancel.current?.focus();
    else if (asked.current) trigger.current?.focus();
    asked.current = asking;
  }, [asking]);

  if (!asking) {
    return (
      <button type="button" class="btn" ref={trigger} disabled={disabled} onClick={() => setAsking(true)}>
        {t('subroutine.uncheckAll')}
      </button>
    );
  }
  return (
    <div class="confirm" role="alertdialog" aria-label={t('subroutine.uncheckAll')} onKeyDown={(e) => e.key === 'Escape' && setAsking(false)}>
      <p>{t('subroutine.uncheckAllConfirm')}</p>
      <div class="actions">
        <button type="button" class="btn" ref={cancel} onClick={() => setAsking(false)}>
          {t('items.cancel')}
        </button>
        <button
          type="button"
          class="btn primary"
          onClick={() => {
            asked.current = false;
            setAsking(false);
            onConfirm();
          }}
        >
          {t('subroutine.uncheckAllYes')}
        </button>
      </div>
    </div>
  );
}

function List({ typeId }: { typeId: Id }) {
  const [type, setType] = useState<RoutineType | null>(null);
  const [items, setItems] = useState<readonly ChecklistItem[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [renaming, setRenaming] = useState<Id | null>(null);
  const [text, setText] = useState('');
  useUnsaved(text !== '');
  const [problem, setProblem] = useState<ItemProblem | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const busy = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<Id | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const sortable = useRef<HTMLUListElement>(null);
  const refocus = useRef<Id | null>(null);
  const drag = useDragSort(sortable, (from, to) => void move(from, to));
  // texto igual ao anterior não é lido de novo: o espaço no fim muda a região
  const announce = (message: string) => setAnnouncement((previous) => (previous === message ? `${message}\u00a0` : message));

  const load = useCallback(async () => {
    const [types, list] = [await loadTypes(), await loadTypeItems(typeId)];
    if (!types.ok || !list.ok) return setLoadFailed(true);
    const found = types.value.state.types.find((x) => x.id === typeId);
    if (!found) {
      window.location.hash = '#/tipos';
      return;
    }
    setType(found);
    setItems(list.value);
    setLoadFailed(false);
  }, [typeId]);
  useEffect(() => void load().catch(() => setLoadFailed(true)), [load]);

  // o que muda sob o dedo não recebe o segundo toque
  useTapGuard(`${editing}:${renaming}:${(items ?? []).map((i) => i.id).join()}`);

  const act = async (work: () => Promise<ItemOutcome>, done?: MessageKey, keepFocus = false) => {
    if (busy.current) return false;
    busy.current = true;
    setProblem(null);
    const outcome = await work();
    await load();
    busy.current = false;
    if (!outcome.ok) {
      setProblem(outcome.problem);
      return false;
    }
    // sem aviso novo, o anterior sai: desfazer depois de outra mudança seria recusado
    setNotice(done ? { message: done, undo: outcome.undo, keepFocus } : null);
    return true;
  };

  // a lista nova chegou: solta o deslocamento do arraste e devolve o foco à alça que se moveu
  useLayoutEffect(() => {
    drag.cancel();
    drag.reset();
    const id = refocus.current;
    refocus.current = null;
    if (id !== null) sortable.current?.querySelector<HTMLElement>(`[data-handle="${id}"]`)?.focus();
  }, [items]);

  const move = async (from: number, to: number) => {
    const item = items?.[from];
    if (!item || busy.current) return drag.reset();
    const name = item.text;
    const total = items.length;
    if (to < 0 || to >= total) return announce(t(to < 0 ? 'subroutine.first' : 'subroutine.last', { name }));
    refocus.current = item.id;
    setMenu(null);
    if (await act(() => moveItem(item.id, to), 'subroutine.moved', true)) {
      announce(t('subroutine.position', { name, position: to + 1, total }));
    } else drag.reset();
  };

  const add = async (event: Event) => {
    event.preventDefault();
    if (await act(() => addItem(typeId, text))) setText('');
    input.current?.focus();
  };

  const toggleMode = () => {
    drag.cancel();
    setEditing(!editing);
    setRenaming(null);
    setMenu(null);
    setProblem(null);
  };

  const back = () => {
    if (hasPreviousScreen()) window.history.back();
    else window.location.hash = '#/tipos';
  };

  const list = items ?? [];
  const pending = list.filter((i) => !i.done).length;

  const row = (item: ChecklistItem, index: number) => {
    const name = item.text;
    if (!editing) {
      return (
        <li key={item.id} class={item.done ? 'task done' : 'task'}>
          <label class="task-check">
            <input
              type="checkbox"
              checked={item.done}
              onChange={(e) => {
                const done = e.currentTarget.checked;
                // gravação em andamento: o toque não conta e a caixa volta
                if (busy.current) e.currentTarget.checked = item.done;
                else void act(() => setItemDone(item.id, done), done ? 'subroutine.checked' : 'subroutine.unchecked');
              }}
            />
            <span class="task-name">{name}</span>
          </label>
        </li>
      );
    }
    if (renaming === item.id) {
      return (
        <li key={item.id} class="card sortable">
          <TextForm
            item={item}
            onCancel={() => setRenaming(null)}
            onSaved={() => {
              setRenaming(null);
              setNotice(null);
              setProblem(null);
              void load();
            }}
          />
        </li>
      );
    }
    return (
      <li key={item.id} class={item.done ? 'task done sortable' : 'task sortable'}>
        <div class="sort-head">
          <button
            type="button"
            class="btn quiet drag-handle"
            data-handle={item.id}
            aria-label={t('subroutine.handle', { name })}
            aria-expanded={menu === item.id}
            aria-describedby={list.length > 1 ? 'sort-hint' : undefined}
            onPointerDown={(e) => drag.start(e, index)}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => {
              if (!drag.isDragClick(e)) setMenu(menu === item.id ? null : item.id);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setMenu(null);
              if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
              e.preventDefault();
              void move(index, index + (e.key === 'ArrowUp' ? -1 : 1));
            }}
          >
            <Icon icon={faBars} />
          </button>
          <p class="task-name">{name}</p>
        </div>
        {menu === item.id && (
          <div
            class="actions sort-menu"
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              setMenu(null);
              sortable.current?.querySelector<HTMLElement>(`[data-handle="${item.id}"]`)?.focus();
            }}
          >
            <button type="button" class="btn" disabled={index === 0} aria-label={t('tasks.up', { name })} onClick={() => void move(index, index - 1)}>
              <Icon icon={faArrowUp} />
              {t('subroutine.up')}
            </button>
            <button
              type="button"
              class="btn"
              disabled={index === list.length - 1}
              aria-label={t('tasks.down', { name })}
              onClick={() => void move(index, index + 1)}
            >
              <Icon icon={faArrowDown} />
              {t('subroutine.down')}
            </button>
          </div>
        )}
        <div class="task-actions">
          <button
            type="button"
            class="btn"
            aria-label={t('review.editItem', { name })}
            onClick={() => {
              setMenu(null);
              setRenaming(item.id);
            }}
          >
            {t('review.edit')}
          </button>
          <button
            type="button"
            class="btn danger"
            aria-label={t('subroutine.removeItem', { name })}
            onClick={() => void act(() => removeItem(item.id), 'subroutine.removed')}
          >
            <Icon icon={faTrashCan} />
          </button>
        </div>
      </li>
    );
  };

  return (
    <>
      <header class="top sub-top">
        <button type="button" class="btn quiet" aria-label={t('subroutine.back')} onClick={back}>
          <Icon icon={faArrowLeft} />
        </button>
        {type && (
          <span class={`swatch c-${type.colorId}`}>
            <Icon icon={TYPE_ICONS[type.iconId]} />
          </span>
        )}
        <h1 ref={title} tabIndex={-1}>
          {type?.name ?? t('subroutine.title')}
        </h1>
        {/* também com a lista vazia: "Editar tipo" fica neste modo */}
        {items && (
          <button type="button" class="btn" onClick={toggleMode}>
            {t(editing ? 'subroutine.done' : 'review.edit')}
          </button>
        )}
      </header>
      <main>
        <div class="stack">
          {loadFailed && (
            <p class="error" role="alert">
              {t('subroutine.loadFailed')}
            </p>
          )}
          {!items && !loadFailed && <p class="hint">{t('items.loading')}</p>}
          {items && list.length === 0 && <p class="hint">{t('subroutine.empty')}</p>}
          {list.length > 0 && (
            <>
              <p class="hint">{progressLabel({ pending, total: list.length })}</p>
              {editing && list.length > 1 && (
                <p class="hint" id="sort-hint">
                  {t('subroutine.sortHint')}
                </p>
              )}
              <ul class="task-list" ref={sortable}>
                {list.map(row)}
              </ul>
              <p class="sr-only" role="status">
                {announcement}
              </p>
            </>
          )}
          {items && !editing && (
            <a class="btn quiet" href="#/config">
              {t('settings.fromSubroutine')}
            </a>
          )}
          {items && !editing && (
            <form class="add-item" noValidate onSubmit={add}>
              <label class="stacked">
                <span>{t('subroutine.new')}</span>
                <input
                  ref={input}
                  class="text-input"
                  type="text"
                  value={text}
                  enterKeyHint="done"
                  aria-invalid={isTextProblem(problem)}
                  aria-describedby={problem ? 'error-new' : undefined}
                  onInput={(e) => setText(e.currentTarget.value)}
                />
              </label>
              <button type="submit" class="btn primary" aria-label={t('subroutine.add')}>
                <Icon icon={faPlus} />
              </button>
            </form>
          )}
          {problem && <Problem problem={problem} id="error-new" />}
          {items && editing && type && (
            <>
              <UncheckAll disabled={pending === list.length} onConfirm={() => void act(() => uncheckAll(typeId), 'subroutine.uncheckedAll')} />
              <a class="btn" href="#/editar-tipo" onClick={() => setTypeTarget(type.id)}>
                {t('types.editTitle')}
              </a>
            </>
          )}
          <div class="day-notice">
            <UndoNotice notice={notice} onUndone={() => void load()} onFocusLost={() => title.current?.focus({ preventScroll: true })} />
          </div>
        </div>
      </main>
    </>
  );
}

export function SubroutineScreen() {
  const target = getSubroutineTarget();
  // recarregar a página perde a escolha: volta à lista de tipos
  useEffect(() => {
    if (target === null) window.location.hash = '#/tipos';
  }, []);
  return target === null ? null : <List key={target} typeId={target} />;
}
