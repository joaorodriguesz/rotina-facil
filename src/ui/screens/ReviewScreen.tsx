// Tela 06, "Revisar" com "Não entendi" e cadastro manual mínimo (T-033; RF-05, RF-06, RN-32, SEC-01, SEC-14).
// Os rascunhos vivem em memória; só "Confirmar" grava. Texto da pessoa só como nó de texto.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Answers, SaveFailure } from '../../app/entry';
import {
  appDb,
  blankDraft,
  buildReview,
  confirmEntry,
  draftErrors,
  loadReviewContext,
  needsAcceptance,
  overlapWarnings,
  refreshReview,
  type Draft,
  type NotUnderstood,
  type Review,
} from '../../app/review';
import { Icon } from '../components/Icon';
import { faArrowLeft, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { DraftCard } from './DraftCard';

export interface ReviewScreenProps {
  readonly text: string;
  readonly answers: Answers;
  /** Quantas perguntas a pessoa viu nesta entrada (marcador de RN-35c). */
  readonly questionsAsked: number;
  readonly review: Review | null;
  readonly onReview: (review: Review) => void;
  readonly onBack: () => void;
  readonly onDiscard: () => void;
  readonly saving: boolean;
  readonly failure: SaveFailure | null;
  readonly onConfirm: (save: () => ReturnType<typeof confirmEntry>) => void;
}

function failureKey({ code, store }: SaveFailure): MessageKey {
  if (code === 'STORAGE_FULL') return 'review.full';
  if (code === 'READ_ONLY') return 'storage.readOnlyWrite';
  if (code === 'NOT_FOUND' && store === 'types') return 'review.typeRemoved';
  if (code === 'LIMIT_REACHED' && store === 'fixed') return 'review.limit.fixed';
  if (code === 'LIMIT_REACHED' && store === 'activities') return 'review.limit.activities';
  return 'review.failed';
}

function Unknown({ item, disabled, onManual, onDiscard }: { item: NotUnderstood; disabled: boolean; onManual: (kind: Draft['kind']) => void; onDiscard: () => void }) {
  const [choosing, setChoosing] = useState(false);
  return (
    <li class="card">
      <p>
        <mark>{item.excerpt}</mark>
      </p>
      <div class="actions">
        <button type="button" class="btn" disabled={disabled} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          {t('review.manual')}
        </button>
        <button type="button" class="btn quiet" disabled={disabled} onClick={onDiscard}>
          {t('review.discard')}
        </button>
      </div>
      {choosing && !disabled && (
        <div class="actions" role="group" aria-label={t('review.manualKind')}>
          <button type="button" class="btn" onClick={() => onManual('fixed')}>
            {t('review.manualFixed')}
          </button>
          <button type="button" class="btn" onClick={() => onManual('activity')}>
            {t('review.manualActivity')}
          </button>
        </div>
      )}
    </li>
  );
}

export function ReviewScreen({ text, answers, questionsAsked, review, onReview, onBack, onDiscard, saving: busy, failure, onConfirm }: ReviewScreenProps) {
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [allowDuplicate, setAllowDuplicate] = useState(false);

  // ao chegar na revisão, o foco vai para o resumo (teclado e leitor de tela)
  const summaryRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => summaryRef.current?.focus(), [review !== null]);

  useEffect(() => {
    if (review) return;
    let alive = true;
    const load = async () => {
      const db = await appDb();
      const context = db.ok ? await loadReviewContext(db.value) : db;
      if (!context.ok) {
        if (alive) setLoadFailed(true);
        return;
      }
      const built = await buildReview(text, answers, context.value);
      if (alive) onReview(built);
    };
    setLoadFailed(false);
    load().catch(() => alive && setLoadFailed(true));
    return () => {
      alive = false;
    };
  }, [review === null, attempt]);

  // ao voltar de outra tela, relê os tipos e itens gravados (a pessoa pode ter removido um tipo daqui)
  const latest = useRef(review);
  latest.current = review;
  useEffect(() => {
    if (!latest.current || busy) return;
    let alive = true;
    const reload = async () => {
      const db = await appDb();
      const context = db.ok ? await loadReviewContext(db.value) : db;
      const current = latest.current;
      if (!alive || !context.ok || !current) return;
      if (JSON.stringify(context.value) !== JSON.stringify(current.context)) onReview(refreshReview(current, context.value).review);
    };
    // falhou: "Confirmar" relê de novo
    reload().catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const back = (
    <button type="button" class="btn quiet back" disabled={busy} onClick={onBack}>
      <Icon icon={faArrowLeft} />
      <span>{t('ask.back')}</span>
    </button>
  );

  if (!review) {
    return (
      <div class="flow">
        {back}
        {loadFailed ? (
          <>
            <p class="error" role="alert">
              <Icon icon={faTriangleExclamation} />
              <span>{t('review.loadFailed')}</span>
            </p>
            <button type="button" class="btn" onClick={() => setAttempt(attempt + 1)}>
              {t('review.retry')}
            </button>
          </>
        ) : (
          <p class="hint" role="status">
            {t('review.loading')}
          </p>
        )}
      </div>
    );
  }

  const { context, drafts, unparsed } = review;
  const change = (next: Partial<Review>) => {
    setAllowDuplicate(false);
    onReview({ ...review, ...next });
  };
  const warnings = overlapWarnings(drafts, context.fixed);
  const duplicated = [...warnings.values()].includes('duplicate');
  const invalid = drafts.some((d) => draftErrors(d).length > 0 || needsAcceptance(d));
  const blocked = busy || drafts.length === 0 || invalid || (duplicated && !allowDuplicate);

  const confirm = () =>
    onConfirm(async () => {
      const db = await appDb();
      return db.ok ? confirmEntry(db.value, review, questionsAsked) : db;
    });

  return (
    <div class="flow review">
      {back}
      <p class="hint" ref={summaryRef} tabIndex={-1}>{t('review.summary', { items: drafts.length, unparsed: unparsed.length })}</p>
      {drafts.length > 0 && (
        <ul class="cards">
          {drafts.map((draft) => (
            <DraftCard
              key={draft.key}
              draft={draft}
              types={context.types}
              warning={warnings.get(draft.key)}
              disabled={busy}
              onChange={(next) => change({ drafts: drafts.map((d) => (d.key === next.key ? next : d)) })}
              onDiscard={() => change({ drafts: drafts.filter((d) => d.key !== draft.key) })}
            />
          ))}
        </ul>
      )}
      {unparsed.length > 0 && (
        <section class="unparsed">
          <h2>{t('review.notUnderstood')}</h2>
          <ul class="cards">
            {unparsed.map((item) => (
              <Unknown
                key={item.key}
                disabled={busy}
                item={item}
                onDiscard={() => change({ unparsed: unparsed.filter((u) => u.key !== item.key) })}
                onManual={(kind) =>
                  change({
                    drafts: [...drafts, blankDraft(review.nextKey, kind, item.excerpt, context.types)],
                    unparsed: unparsed.filter((u) => u.key !== item.key),
                    nextKey: review.nextKey + 1,
                  })
                }
              />
            ))}
          </ul>
        </section>
      )}
      {duplicated && (
        <label class="chip">
          <input type="checkbox" checked={allowDuplicate} onChange={(e) => setAllowDuplicate(e.currentTarget.checked)} />
          <span>{t('review.allowDuplicate')}</span>
        </label>
      )}
      {failure && (
        <p class="error" role="alert">
          <Icon icon={faTriangleExclamation} />
          <span>{t(failureKey(failure))}</span>
        </p>
      )}
      {invalid && <p class="hint">{t('review.blocked')}</p>}
      <button type="button" class="btn primary" disabled={blocked} onClick={confirm}>
        {busy ? t('review.saving') : drafts.length === 1 ? t('review.confirmOne') : t('review.confirmMany', { count: drafts.length })}
      </button>
      <button type="button" class="btn quiet" disabled={busy} onClick={onDiscard}>
        {t('review.discardAll')}
      </button>
    </div>
  );
}
