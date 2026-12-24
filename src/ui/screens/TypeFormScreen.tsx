// Criar e editar um tipo de rotina (T-036; RF-12, RN-12, RN-41, RN-42, D-34, D-49): nome, cor, ícone, janelas e, na
// edição, remover com destino. Nada é gravado antes de "Salvar"; remover pede confirmação.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { onUndone } from '../../app/history';
import {
  COLOR_IDS,
  getTypeTarget,
  loadTypes,
  newTypeDraft,
  removeType,
  saveType,
  setTypeNotice,
  TYPE_ICON_IDS,
  TYPE_NAME_MAX,
  typeDraft,
  typeDraftErrors,
  TYPES_MAX,
  WINDOWS_MAX,
  type TypeDraft,
  type Types,
  type WindowDraft,
} from '../../app/routine-types';
import type { RoutineType } from '../../domain/model/types';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faArrowLeft, faPlus, faTrashCan, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { useUnsaved } from '../useUnsaved';
import { clockLabel } from './format';
import { TYPE_ICONS } from './ItemFields';

const START_TIMES = Array.from({ length: 96 }, (_, i) => i * 15);
const END_TIMES = Array.from({ length: 96 }, (_, i) => (i + 1) * 15);

function failureKey(code: string, other: MessageKey): MessageKey {
  if (code === 'STORAGE_FULL') return 'review.full';
  return code === 'READ_ONLY' ? 'storage.readOnlyWrite' : other;
}

const toList = () => {
  window.location.hash = '#/tipos';
};

function Problem({ text, id }: { text: string; id?: string | undefined }) {
  return (
    <p class="error" role="alert" id={id}>
      <Icon icon={faTriangleExclamation} />
      <span>{text}</span>
    </p>
  );
}

function TimeSelect(props: {
  label: string;
  value: number | null;
  options: readonly number[];
  row: number;
  invalid: boolean;
  onChange: (value: number | null) => void;
}) {
  const { label, value, options, row, invalid, onChange } = props;
  return (
    <label class="stacked">
      <span>{label}</span>
      <select
        value={value ?? ''}
        aria-invalid={invalid}
        aria-describedby={invalid ? `error-window-${row}` : undefined}
        onChange={(e) => onChange(e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
      >
        {value === null && <option value="">{t('ask.choose')}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {clockLabel(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

interface RemoveProps {
  readonly types: Types;
  readonly type: RoutineType;
  readonly busy: boolean;
  readonly onRemove: (destination: number | null) => void;
  /** Outro destino ou desistência: o aviso de limite do destino anterior não vale mais. */
  readonly onReset: () => void;
}

function RemoveType({ types, type, busy, onRemove, onReset }: RemoveProps) {
  const [asking, setAsking] = useState(false);
  const [destination, setDestination] = useState<number | null>(null);
  const [missing, setMissing] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  const used = types.used.has(type.id);
  const name = type.name;
  // foco na ação segura ao perguntar; ao desistir, volta para "Remover tipo"
  useLayoutEffect(() => {
    if (asking) cancel.current?.focus();
    else if (asked.current) trigger.current?.focus();
    asked.current = asking;
  }, [asking]);
  const close = () => {
    setAsking(false);
    setMissing(false);
    onReset();
  };

  if (type.isDefault) return <p class="hint">{t('types.protected', { name })}</p>;
  if (!asking) {
    return (
      <button type="button" class="btn danger" ref={trigger} disabled={busy} onClick={() => setAsking(true)}>
        <Icon icon={faTrashCan} />
        <span>{t('types.remove')}</span>
      </button>
    );
  }
  return (
    <div class="confirm editor" role="alertdialog" aria-label={t('types.remove')} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <p>{t(used ? 'types.confirmUsed' : 'types.confirm', { name })}</p>
      {used && (
        <label class="stacked">
          <span>{t('types.destination')}</span>
          <select
            value={destination ?? ''}
            aria-invalid={missing}
            aria-describedby={missing ? 'error-destination' : undefined}
            onChange={(e) => {
              setDestination(e.currentTarget.value === '' ? null : Number(e.currentTarget.value));
              setMissing(false);
              onReset();
            }}
          >
            <option value="">{t('ask.choose')}</option>
            {types.state.types
              .filter((x) => x.id !== type.id)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {missing && <Problem id="error-destination" text={t('types.destinationRequired')} />}
      <div class="actions">
        <button type="button" class="btn" ref={cancel} disabled={busy} onClick={close}>
          {t('items.cancel')}
        </button>
        <button
          type="button"
          class="btn danger"
          disabled={busy}
          onClick={() => (used && destination === null ? setMissing(true) : onRemove(used ? destination : null))}
        >
          {t('types.confirmYes')}
        </button>
      </div>
    </div>
  );
}

function TypeForm({ editing }: { editing: number | null }) {
  const [types, setTypes] = useState<Types | null>(null);
  const [draft, setDraft] = useState<TypeDraft | null>(null);
  const [nameTouched, setNameTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<MessageKey | null>(null);
  const [overflow, setOverflow] = useState<{ name: string; count: number; max: number } | null>(null);
  // T-066: diferente do que a tela mostrou ao abrir é edição não salva
  const opened = useRef<TypeDraft | null>(null);
  opened.current ??= draft;
  useUnsaved(busy || JSON.stringify(draft) !== JSON.stringify(opened.current));
  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  const alive = useRef(true);
  const addWindow = useRef<HTMLButtonElement>(null);

  /** `undone`: o cadastro voltou atrás; o que a pessoa não mexeu acompanha. */
  const load = async (undone = false) => {
    const loaded = await loadTypes();
    if (!alive.current) return;
    if (!loaded.ok) return setFailure('review.loadFailed');
    setTypes(loaded.value);
    if (editing === null) return setDraft((current) => current ?? newTypeDraft());
    const found = loaded.value.state.types.find((x) => x.id === editing);
    if (!found) return toList();
    const fresh = typeDraft(found);
    if (undone && JSON.stringify(latestDraft.current) === JSON.stringify(opened.current)) {
      opened.current = fresh;
      return setDraft(fresh);
    }
    setDraft((current) => current ?? fresh);
  };
  useEffect(() =>
    onUndone(() => {
      setFailure(null);
      setOverflow(null);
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

  const back = (
    <a class="btn quiet back" href="#/tipos">
      <Icon icon={faArrowLeft} />
      <span>{t('types.title')}</span>
    </a>
  );
  if (!types || !draft) {
    return (
      <div class="flow">
        {back}
        {failure ? <Problem text={t(failure)} /> : <p class="hint">{t('items.loading')}</p>}
      </div>
    );
  }

  const list = types.state.types;
  const current = list.find((x) => x.id === editing);
  const errors = typeDraftErrors(draft, list, editing);
  const nameError = submitted || nameTouched ? errors.name : null;
  // "vazia" só depois de tentar salvar; ordem e sobreposição, na hora
  const windowErrors = errors.windows.map((code) => (code === 'window-empty' && !submitted ? null : code));
  const blocked = nameError !== null || windowErrors.some((code) => code !== null);
  const full = editing === null && list.length >= TYPES_MAX;

  const patch = (values: Partial<TypeDraft>) => {
    setDraft({ ...draft, ...values });
    setFailure(null);
    setOverflow(null);
  };
  const patchWindow = (row: number, values: Partial<WindowDraft>) =>
    patch({ windows: draft.windows.map((w, i) => (i === row ? { ...w, ...values } : w)) });

  const save = async () => {
    if (errors.name !== null || errors.windows.some((code) => code !== null)) return setSubmitted(true);
    setBusy(true);
    setFailure(null);
    try {
      const saved = await saveType(types, editing, draft);
      // saiu da tela durante a gravação: não puxa a pessoa de volta
      if (saved.ok && !alive.current) return;
      if (saved.ok) {
        setTypeNotice('saved');
        return toList();
      }
      setFailure(failureKey(saved.error.code, 'types.saveFailed'));
      await load();
    } catch {
      setFailure('types.saveFailed');
    }
    setBusy(false);
  };

  const remove = async (destination: number | null) => {
    setBusy(true);
    setFailure(null);
    setOverflow(null);
    try {
      const removed = await removeType(types, editing!, destination);
      if (removed.ok && !alive.current) return;
      if (removed.ok) {
        setTypeNotice('removed');
        return toList();
      }
      const { code, details } = removed.error;
      const to = list.find((x) => x.id === destination);
      // D-49: a lista do destino passaria do limite
      if (code === 'LIMIT_REACHED' && to && details) {
        setOverflow({ name: to.name, count: Number(details['count']) + Number(details['adding'] ?? 0), max: Number(details['max']) });
      } else setFailure(failureKey(code, 'types.removeFailed'));
      // outra aba pode ter passado a usar o tipo: relê para pedir o destino
      await load();
    } catch {
      setFailure('types.removeFailed');
    }
    setBusy(false);
  };

  return (
    <div class="flow">
      {back}
      <fieldset class="fields editor" disabled={busy}>
        <label class="stacked">
          <span>{t('types.field.name')}</span>
          <input
            class="text-input"
            type="text"
            value={draft.name}
            aria-invalid={nameError !== null}
            aria-describedby={nameError ? 'error-name' : undefined}
            onInput={(e) => {
              setNameTouched(true);
              patch({ name: e.currentTarget.value });
            }}
          />
        </label>
        {nameError && <Problem id="error-name" text={t(`types.error.${nameError}`, { max: TYPE_NAME_MAX })} />}
        <fieldset class="question">
          <legend>{t('types.field.color')}</legend>
          <div class="choices">
            {COLOR_IDS.map((color) => (
              <label class="chip" key={color}>
                <input type="radio" name="color" checked={draft.colorId === color} onChange={() => patch({ colorId: color })} />
                <span class={`swatch c-${color}`}>
                  <Icon icon={TYPE_ICONS[draft.iconId]} />
                </span>
                <span>{t(`types.color.${color}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset class="question">
          <legend>{t('types.field.icon')}</legend>
          <div class="choices">
            {TYPE_ICON_IDS.map((icon) => (
              <label class="chip" key={icon}>
                <input type="radio" name="icon" checked={draft.iconId === icon} onChange={() => patch({ iconId: icon })} />
                <span class={`swatch c-${draft.colorId}`}>
                  <Icon icon={TYPE_ICONS[icon]} />
                </span>
                <span>{t(`types.icon.${icon}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset class="question">
          <legend>{t('types.windows')}</legend>
          <p class="hint">{t('types.windowsHint', { max: WINDOWS_MAX })}</p>
          {draft.windows.map((w, row) => {
            const number = row + 1;
            const code = windowErrors[row] ?? null;
            return (
              <fieldset class="window" key={row} aria-label={t('types.window', { number })}>
                <TimeSelect label={t('types.windowStart', { number })} value={w.start} options={START_TIMES} row={row} invalid={code !== null} onChange={(start) => patchWindow(row, { start })} />
                <TimeSelect label={t('types.windowEnd', { number })} value={w.end} options={END_TIMES} row={row} invalid={code !== null} onChange={(end) => patchWindow(row, { end })} />
                {code && <Problem id={`error-window-${row}`} text={t(`types.error.${code}`)} />}
                <button
                  type="button"
                  class="btn quiet"
                  onClick={() => {
                    patch({ windows: draft.windows.filter((_, i) => i !== row) });
                    addWindow.current?.focus();
                  }}
                >
                  {t('types.removeWindow', { number })}
                </button>
              </fieldset>
            );
          })}
          {/* sempre presente: recebe o foco quando uma janela sai */}
          <button
            type="button"
            class="btn"
            ref={addWindow}
            aria-disabled={draft.windows.length >= WINDOWS_MAX}
            onClick={() => draft.windows.length < WINDOWS_MAX && patch({ windows: [...draft.windows, { start: null, end: null }] })}
          >
            <Icon icon={faPlus} />
            <span>{t('types.addWindow')}</span>
          </button>
        </fieldset>
      </fieldset>
      {full && <Problem text={t('types.full', { max: TYPES_MAX })} />}
      {failure && <Problem text={t(failure)} />}
      {overflow && <Problem text={t('types.removeLimit', overflow)} />}
      {blocked && <p class="hint">{t('form.fix')}</p>}
      <button type="button" class="btn primary" disabled={busy || blocked || full} onClick={() => void save()}>
        {busy ? t('review.saving') : t('form.save')}
      </button>
      {current && <RemoveType types={types} type={current} busy={busy} onRemove={(destination) => void remove(destination)} onReset={() => setOverflow(null)} />}
    </div>
  );
}

export function NewTypeScreen() {
  return (
    <Screen title={t('types.newTitle')}>
      <TypeForm key="new" editing={null} />
    </Screen>
  );
}

export function EditTypeScreen() {
  const target = getTypeTarget();
  // recarregar a página perde a escolha: volta à lista
  useEffect(() => {
    if (target === null) toList();
  }, []);
  return <Screen title={t('types.editTitle')}>{target !== null && <TypeForm key={target} editing={target} />}</Screen>;
}
