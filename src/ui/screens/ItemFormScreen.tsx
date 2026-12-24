// Tela 12, cadastro e edição manual (T-035; RF-06, RF-16, RN-02, RN-05, RN-10, RN-66, RN-73). Sem interpretador.
// Mesmos campos, validação e conversão da revisão. Nada é gravado antes de "Salvar".
import { useEffect, useRef, useState } from 'preact/hooks';
import { onUndone } from '../../app/history';
import { focusWeek } from '../../app/week-build';
import { findDraft, getEditTarget, loadItems, otherFixed, saveItem, setSavedNotice, takeNewPrefill, type EditTarget, type Items } from '../../app/items';
import { appDb, blankDraft, draftErrors, editDraft, overlapWarnings, type Draft, type DraftError, type DraftPatch } from '../../app/review';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faArrowLeft, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useUnsaved } from '../useUnsaved';
import { hasPreviousScreen } from '../routes';
import { daysInWords } from './format';
import { Editor } from './ItemFields';

const TOUCHES: Record<string, readonly DraftError[]> = {
  title: ['title-empty', 'title-too-long', 'title-chars'],
  days: ['days-empty'],
  start: ['end-not-after-start'],
  end: ['end-not-after-start'],
  minutes: ['minutes-range'],
};

function failureKey(code: string, store: string | undefined): MessageKey {
  if (code === 'NOT_FOUND') return 'items.gone';
  if (code === 'STORAGE_FULL') return 'review.full';
  if (code === 'READ_ONLY') return 'storage.readOnlyWrite';
  if (code === 'LIMIT_REACHED' && store === 'fixed') return 'form.limit.fixed';
  if (code === 'LIMIT_REACHED' && store === 'activities') return 'form.limit.activities';
  return 'review.failed';
}

function Problem({ id }: { id: MessageKey }) {
  return (
    <p class="error" role="alert">
      <Icon icon={faTriangleExclamation} />
      <span>{t(id)}</span>
    </p>
  );
}

const toList = () => {
  window.location.hash = '#/itens';
};

/** "Cancelar" do "+": volta à tela anterior do app; aberto direto, segue o link para o Início. */
function cancel(event: Event) {
  if (!hasPreviousScreen()) return;
  event.preventDefault();
  window.history.back();
}

function ItemForm({ editing, fromAdd = false }: { editing: EditTarget | null; fromAdd?: boolean }) {
  const [items, setItems] = useState<Items | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [touched, setTouched] = useState<ReadonlySet<DraftError>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<MessageKey | null>(null);
  // T-066: diferente do que a tela mostrou ao abrir é edição não salva
  const opened = useRef<Draft | null>(null);
  opened.current ??= draft;
  useUnsaved(busy || JSON.stringify(draft) !== JSON.stringify(opened.current));
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const alive = useRef(true);
  // veio de "Adicionar aqui" (T-043): preenche o compromisso e volta ao Dia
  const [prefill] = useState(() => (editing ? null : takeNewPrefill()));
  // veio dos detalhes da Semana ou do Dia (tela 11): volta para lá
  const origin = prefill ? 'dia' : editing?.from;
  const leave = origin ? () => void (window.location.hash = `#/${origin}`) : toList;

  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  /** `undone`: o cadastro voltou atrás; o que a pessoa não mexeu acompanha. */
  const load = async (undone = false) => {
    const db = await appDb();
    const loaded = db.ok ? await loadItems(db.value) : db;
    if (!alive.current) return;
    if (!loaded.ok) return setFailure('review.loadFailed');
    setItems(loaded.value);
    if (!editing) {
      const blank = { ...blankDraft(0, 'fixed', '', loaded.value.context.types), ...prefill } as Draft;
      const current = latestDraft.current;
      if (!current) return setDraft(blank);
      // item novo: fica o que foi digitado; só o tipo que deixou de existir é trocado
      if (!loaded.value.context.types.some((type) => type.id === current.typeId)) setDraft({ ...current, typeId: blank.typeId });
      return;
    }
    const found = findDraft(loaded.value, editing);
    if (!found) return toList();
    if (!undone) return setDraft(found);
    if (JSON.stringify(latestDraft.current) !== JSON.stringify(opened.current)) return;
    opened.current = found;
    setDraft(found);
  };
  useEffect(() =>
    onUndone(() => {
      setFailure(null);
      load(true).catch(() => alive.current && setFailure('review.loadFailed'));
    }),
  );
  useEffect(() => {
    alive.current = true;
    load().catch(() => alive.current && setFailure('review.loadFailed'));
    return () => {
      alive.current = false;
    };
  }, []);

  const back = fromAdd ? (
    <a class="btn quiet back" href="#/inicio" onClick={cancel}>
      <Icon icon={faArrowLeft} />
      <span>{t('items.cancel')}</span>
    </a>
  ) : origin === 'semana' ? (
    <a class="btn quiet back" href="#/semana">
      <Icon icon={faArrowLeft} />
      <span>{t('week.title')}</span>
    </a>
  ) : origin === 'dia' ? (
    <a class="btn quiet back" href="#/dia">
      <Icon icon={faArrowLeft} />
      <span>{t('day.title')}</span>
    </a>
  ) : (
    <a class="btn quiet back" href="#/itens">
      <Icon icon={faArrowLeft} />
      <span>{t('items.title')}</span>
    </a>
  );
  if (!items || !draft) {
    return (
      <div class="flow">
        {back}
        {failure ? <Problem id={failure} /> : <p class="hint">{t('items.loading')}</p>}
      </div>
    );
  }

  const errors = draftErrors(draft);
  const shown = errors.filter((code) => submitted || touched.has(code));
  const warning = errors.length === 0 ? overlapWarnings([draft], otherFixed(items.context, editing)).get(draft.key) : undefined;

  const change = (next: Draft) => {
    setDraft(next);
    setFailure(null);
    setAllowDuplicate(false);
  };
  const patch = (values: DraftPatch) => {
    setTouched((previous) => {
      const next = new Set([...previous, ...Object.keys(values).flatMap((field) => TOUCHES[field] ?? [])]);
      // voltou a digitar a hora: o erro de grade espera o campo perder o foco
      if ('start' in values) next.delete('start-grid');
      if ('end' in values) next.delete('end-grid');
      return next;
    });
    change(editDraft(draft, values));
  };
  const leftTime = (field: 'start' | 'end') => setTouched((previous) => new Set([...previous, `${field}-grid` as const]));
  const kind = (next: Draft['kind']) => {
    setSubmitted(false);
    setTouched(new Set());
    const again = next === 'fixed' ? prefill : null;
    change({ ...blankDraft(0, next, '', items.context.types), title: draft.title, typeId: draft.typeId, ...again } as Draft);
  };

  // editar vale para o item inteiro, mesmo quando se chegou pelo bloco de um só dia (tela 11)
  const saved = editing ? findDraft(items, editing) : undefined;
  const scope =
    saved === undefined
      ? null
      : saved.kind === 'fixed'
        ? t('items.editAllFixed', { days: daysInWords(saved.days) })
        : t('items.editActivity');

  const save = async () => {
    if (errors.length > 0) return setSubmitted(true);
    setBusy(true);
    setFailure(null);
    try {
      const saved = await saveItem(items, editing, draft);
      // saiu da tela durante a gravação: não puxa a pessoa de volta
      if (saved.ok && !alive.current) return;
      if (saved.ok) {
        // primeiro cadastro (E-01): vai para a semana, onde o que foi salvo aparece
        if (fromAdd && items.fixed.length === 0 && items.activities.length === 0) {
          focusWeek(null);
          setSavedNotice(draft.kind === 'activity' ? draft.title.trim() : null);
          window.location.hash = '#/semana';
          return;
        }
        setSavedNotice();
        return leave();
      }
      setFailure(failureKey(saved.error.code, saved.error.store));
    } catch {
      setFailure('review.failed');
    }
    setBusy(false);
  };

  return (
    <div class="flow">
      {back}
      {!editing && (
        <fieldset class="question" aria-describedby="kind-help">
          <legend>{t('form.kind')}</legend>
          <div class="choices">
            <label class="chip">
              <input type="radio" name="kind" checked={draft.kind === 'fixed'} disabled={busy} onChange={() => kind('fixed')} />
              <span>{t('review.manualFixed')}</span>
            </label>
            <label class="chip">
              <input type="radio" name="kind" checked={draft.kind === 'activity'} disabled={busy} onChange={() => kind('activity')} />
              <span>{t('review.manualActivity')}</span>
            </label>
          </div>
          <p class="hint" id="kind-help">
            {t('form.kindHelp')}
          </p>
        </fieldset>
      )}
      <fieldset class="fields" disabled={busy}>
        <Editor draft={draft} types={items.context.types} onPatch={patch} errors={shown} onLeaveTime={leftTime} />
      </fieldset>
      {warning === 'conflict' && (
        <p class="warn" role="status">
          <Icon icon={faTriangleExclamation} />
          <span>{t('form.conflict')}</span>
        </p>
      )}
      {warning === 'duplicate' && (
        <>
          <Problem id="review.warn.duplicate" />
          <label class="chip">
            <input type="checkbox" checked={allowDuplicate} onChange={(e) => setAllowDuplicate(e.currentTarget.checked)} />
            <span>{t('review.allowDuplicate')}</span>
          </label>
        </>
      )}
      {failure && <Problem id={failure} />}
      {scope && <p class="hint">{scope}</p>}
      {shown.length > 0 && <p class="hint">{t('form.fix')}</p>}
      <button
        type="button"
        class="btn primary"
        disabled={busy || shown.length > 0 || (warning === 'duplicate' && !allowDuplicate)}
        onClick={() => void save()}
      >
        {busy ? t('review.saving') : t('form.save')}
      </button>
    </div>
  );
}

export function NewItemScreen() {
  return (
    <Screen title={t('form.newTitle')}>
      <ItemForm key="new" editing={null} />
    </Screen>
  );
}

/** "+ Adicionar" (D-81): o mesmo formulário de item novo, direto, com o título do destino. */
export function AddItemScreen() {
  return (
    <Screen title={t('add.title')}>
      <ItemForm key="add" editing={null} fromAdd />
    </Screen>
  );
}

export function EditItemScreen() {
  const target = getEditTarget();
  // recarregar a página perde a escolha: volta à lista
  useEffect(() => {
    if (!target) toList();
  }, []);
  return <Screen title={t('form.editTitle')}>{target && <ItemForm key={target.id} editing={target} />}</Screen>;
}
