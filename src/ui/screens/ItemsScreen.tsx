// Itens cadastrados (T-035; RF-06, RF-16 "todas", RN-05, RN-61, RN-73). Editar e remover, com confirmação.
// Nomes são dados da pessoa: só como texto (SEC-01).
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { onUndone } from '../../app/history';
import { loadItems, removeItem, removeProblem, setEditTarget, takeNotice, type Items } from '../../app/items';
import { appDb, overlapWarnings, type Draft } from '../../app/review';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faCircleCheck, faShapes, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { daysInWords } from './format';
import { summary, TYPE_ICONS } from './ItemFields';
import { REMOVE_PROBLEMS } from './remove-problems';

const FIXED_MAX = 60;
const ACTIVITIES_MAX = 40;

interface CardProps {
  readonly draft: Draft;
  readonly items: Items;
  readonly conflict: boolean;
  readonly confirming: boolean;
  readonly busy: boolean;
  readonly onAsk: (asking: boolean) => void;
  readonly onRemove: () => void;
}

function ItemCard({ draft, items, conflict, confirming, busy, onAsk, onRemove }: CardProps) {
  const type = items.context.types.find((x) => x.id === draft.typeId);
  const name = draft.title;
  const cancel = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  // foco na ação segura ao perguntar; ao desistir, volta para "Remover"
  useLayoutEffect(() => {
    if (confirming) cancel.current?.focus();
    else if (asked.current) trigger.current?.focus();
    asked.current = confirming;
  }, [confirming]);
  const edit = () => {
    setEditTarget({ kind: draft.kind, id: draft.key });
    window.location.hash = '#/editar';
  };

  return (
    <li class="card">
      <div class="card-head">
        <span class={`swatch c-${type?.colorId ?? 'slate'}`}>
          <Icon icon={TYPE_ICONS[type?.iconId ?? 'shapes'] ?? faShapes} />
        </span>
        <div>
          <h3>{name}</h3>
          <p class="hint">
            {type?.name ?? ''} · {t(`review.kind.${draft.kind}`)}
          </p>
        </div>
      </div>
      <p>{summary(draft)}</p>
      {conflict && (
        <p class="warn">
          <Icon icon={faTriangleExclamation} />
          <span>{t('review.warn.conflict')}</span>
        </p>
      )}
      {confirming ? (
        <div class="confirm" role="alertdialog" aria-label={t('items.removeItem', { name })} onKeyDown={(e) => e.key === 'Escape' && onAsk(false)}>
          <p>{t(draft.kind === 'fixed' ? 'items.confirmFixed' : 'items.confirmActivity', {
            name,
            days: draft.kind === 'fixed' ? daysInWords(draft.days) : '',
          })}</p>
          <div class="actions">
            <button type="button" class="btn" ref={cancel} disabled={busy} onClick={() => onAsk(false)}>
              {t('items.cancel')}
            </button>
            <button type="button" class="btn danger" disabled={busy} onClick={onRemove}>
              {t('items.confirmYes')}
            </button>
          </div>
        </div>
      ) : (
        <div class="actions">
          <button type="button" class="btn" disabled={busy} aria-label={t('review.editItem', { name })} onClick={edit}>
            {t('review.edit')}
          </button>
          <button type="button" class="btn quiet" ref={trigger} disabled={busy} aria-label={t('items.removeItem', { name })} onClick={() => onAsk(true)}>
            {t('items.remove')}
          </button>
        </div>
      )}
    </li>
  );
}

export function ItemsScreen() {
  const [items, setItems] = useState<Items | null>(null);
  const [failure, setFailure] = useState<MessageKey | null>(null);
  const [done, setDone] = useState<MessageKey | null>(() => (takeNotice() ? 'items.saved' : null));
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const status = useRef<HTMLParagraphElement>(null);

  const load = async () => {
    const db = await appDb();
    const loaded = db.ok ? await loadItems(db.value) : db;
    if (loaded.ok) setItems(loaded.value);
    else setFailure('review.loadFailed');
  };
  useEffect(() => void load().catch(() => setFailure('review.loadFailed')), []);
  useEffect(
    () =>
      onUndone(() => {
        setDone(null);
        void load();
      }),
    [],
  );
  useEffect(() => {
    if (done) status.current?.focus();
  }, [done, items === null]);

  const remove = async (draft: Draft) => {
    setBusy(true);
    setFailure(null);
    setDone(null);
    try {
      const removed = await removeItem({ kind: draft.kind, id: draft.key });
      if (removed.ok) {
        await load();
        setDone('items.removed');
      } else {
        const problem = removeProblem(removed.error);
        if (problem === 'gone') await load();
        setFailure(REMOVE_PROBLEMS[problem]);
      }
    } catch {
      setFailure('items.removeFailed');
    }
    setAsking(null);
    setBusy(false);
  };

  const conflicts = items ? overlapWarnings(items.fixed, []) : new Map();
  const list = (drafts: readonly Draft[]) =>
    items &&
    (drafts.length === 0 ? (
      <p class="hint">{t('items.none')}</p>
    ) : (
      <ul class="cards">
        {drafts.map((draft) => {
          const id = `${draft.kind}-${draft.key}`;
          return (
            <ItemCard
              key={id}
              draft={draft}
              items={items}
              conflict={draft.kind === 'fixed' && conflicts.has(draft.key)}
              confirming={asking === id}
              busy={busy}
              onAsk={(value) => setAsking(value ? id : null)}
              onRemove={() => void remove(draft)}
            />
          );
        })}
      </ul>
    ));

  return (
    <Screen title={t('items.title')}>
      <div class="stack">
        {done && (
          <p class="success" role="status" tabIndex={-1} ref={status}>
            <Icon icon={faCircleCheck} />
            <span>{t(done)}</span>
          </p>
        )}
        {done === 'items.saved' && (
          <a class="btn" href="#/semana">
            {t('items.seeWeek')}
          </a>
        )}
        {failure && (
          <p class="error" role="alert">
            <Icon icon={faTriangleExclamation} />
            <span>{t(failure)}</span>
          </p>
        )}
        <a class="btn primary" href="#/novo">
          {t('items.new')}
        </a>
        {!items && !failure && <p class="hint">{t('items.loading')}</p>}
        {items && (
          <>
            <section>
              <h2>{t('items.fixed', { count: items.context.fixed.length, max: FIXED_MAX })}</h2>
              {list(items.fixed)}
            </section>
            <section>
              <h2>{t('items.activities', { count: items.activities.length, max: ACTIVITIES_MAX })}</h2>
              {list(items.activities)}
            </section>
          </>
        )}
      </div>
    </Screen>
  );
}
