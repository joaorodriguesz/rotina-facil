// Tela 15, Configurações (T-080; RF-28, RN-81, RN-82, D-41, D-47, SEC-32): lembretes da subrotina por tipo e avisos do
// sistema; e dia e semana (T-081; RF-21, RN-06..08). Grava na hora. Este é o único ponto que pede a permissão de avisos, e só no toque. Nomes são dados da pessoa (SEC-01).
import { useEffect, useRef, useState } from 'preact/hooks';
import { onUndone } from '../../app/history';
import { isIos } from '../../app/install';
import { closeNotices, noticeState, requestNoticePermission, type NoticeState } from '../../app/notices';
import { reminderDriver } from '../../app/reminders';
import {
  loadReminderSettings,
  MIN_GAP_VALUES,
  REMINDER_INTERVALS,
  saveDaySettings,
  saveShowTypeName,
  saveTypeReminder,
  type DaySettings,
  type ReminderSettings,
  type TypeReminder,
} from '../../app/reminder-settings';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { TypeSwatch } from '../components/TypeSwatch';
import { faArrowLeft, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { hasPreviousScreen } from '../routes';
import { clockLabel } from './format';
import { useInstall } from '../useInstall';

const STATE_TEXT: Record<NoticeState, MessageKey> = {
  default: 'settings.notices.default',
  granted: 'settings.notices.granted',
  denied: 'settings.notices.denied',
  unavailable: 'settings.notices.unavailable',
};

function SystemNotices({ showTypeName, onShowTypeName }: { showTypeName: boolean; onShowTypeName: (show: boolean) => void }) {
  const [state, setState] = useState(noticeState);
  const { installed } = useInstall();
  const iosNotInstalled = isIos() && !installed;

  // a pessoa pode mudar a permissão nos ajustes do navegador e voltar
  useEffect(() => {
    const update = () => setState(noticeState());
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  return (
    <section class="stack" aria-labelledby="notices-title">
      <h2 id="notices-title">{t('settings.notices.title')}</h2>
      <p>{t('settings.notices.limit')}</p>
      {iosNotInstalled ? (
        <p>
          {t('settings.notices.ios')} <a href="#/instalar">{t('subReminder.iosLink')}</a>
        </p>
      ) : (
        <>
          <p role="status">{t(STATE_TEXT[state])}</p>
          {state === 'default' && (
            <button type="button" class="btn primary" onClick={() => void requestNoticePermission().then(setState)}>
              {t('settings.notices.enable')}
            </button>
          )}
        </>
      )}
      <label class="task-check">
        <input type="checkbox" checked={showTypeName} aria-describedby="notices-name-hint" onChange={(e) => onShowTypeName(e.currentTarget.checked)} />
        <span class="task-name">{t('settings.notices.typeName')}</span>
      </label>
      <p class="hint" id="notices-name-hint">
        {t('settings.notices.typeNameHint')}
      </p>
    </section>
  );
}

const QUARTERS = Array.from({ length: 97 }, (_, i) => i * 15);

function Choice(props: { label: string; value: number; values: readonly number[]; text: (value: number) => string; hint?: string; onChange: (value: number) => number | void }) {
  const hintId = `hint-${props.label.replace(/\s+/g, '-')}`;
  return (
    <div class="stack">
      <label class="field">
        {props.label}
        <select
          class="text-input"
          value={String(props.value)}
          aria-describedby={props.hint ? hintId : undefined}
          onChange={(e) => {
            // valor recusado: o campo volta ao último aceito, mesmo sem nada novo para desenhar
            const back = props.onChange(Number(e.currentTarget.value));
            if (back !== undefined) e.currentTarget.value = String(back);
          }}
        >
          {props.values.map((value) => (
            <option key={value} value={String(value)}>
              {props.text(value)}
            </option>
          ))}
        </select>
      </label>
      {props.hint && (
        <p class="hint" id={hintId}>
          {props.hint}
        </p>
      )}
    </div>
  );
}

function DayAndWeek({ day, onSave }: { day: DaySettings; onSave: (patch: Partial<DaySettings>) => Promise<DaySettings | undefined> }) {
  const [wrongOrder, setWrongOrder] = useState(false);
  // o último valor enviado. Não segue `day`: a releitura de uma gravação anterior pode chegar depois do envio seguinte
  const sent = useRef(day);
  const send = (patch: Partial<DaySettings>) => {
    setWrongOrder(false);
    sent.current = { ...sent.current, ...patch };
    // só a gravação que falhou devolve a referência ao que está no banco
    void onSave(patch).then((stored) => {
      if (stored) sent.current = stored;
    });
  };
  // grava só o campo mudado; a persistência também recusa início depois do fim
  const limit = (field: 'activeStart' | 'activeEnd', value: number): number | void => {
    const next = { ...sent.current, [field]: value };
    if (next.activeStart < next.activeEnd) return send({ [field]: value });
    setWrongOrder(true);
    return sent.current[field];
  };
  return (
    <section class="stack" aria-labelledby="day-title">
      <h2 id="day-title">{t('settings.day.title')}</h2>
      <Choice label={t('settings.day.start')} value={day.activeStart} values={QUARTERS.slice(0, -1)} text={clockLabel} onChange={(v) => limit('activeStart', v)} />
      <Choice label={t('settings.day.end')} value={day.activeEnd} values={QUARTERS.slice(1)} text={clockLabel} hint={t('settings.day.hint')} onChange={(v) => limit('activeEnd', v)} />
      {wrongOrder && (
        <p class="error" role="alert">
          <Icon icon={faTriangleExclamation} />
          <span>{t('settings.day.order')}</span>
        </p>
      )}
      <Choice
        label={t('settings.day.minGap')}
        value={day.minGap}
        values={MIN_GAP_VALUES}
        text={(minutes) => t('settings.day.minutes', { minutes })}
        onChange={(v) => {
          const minGap = MIN_GAP_VALUES.find((x) => x === v);
          if (minGap !== undefined) send({ minGap });
        }}
      />
      <Choice
        label={t('settings.day.weekStart')}
        value={day.weekStartDay}
        values={[0, 1, 2, 3, 4, 5, 6]}
        text={(d) => t(`day.long.${d}` as MessageKey)}
        hint={t('settings.day.weekStartHint')}
        onChange={(v) => send({ weekStartDay: v as DaySettings['weekStartDay'] })}
      />
    </section>
  );
}

export function SettingsScreen() {
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [problem, setProblem] = useState<MessageKey | null>(null);

  const load = async () => {
    const loaded = await loadReminderSettings().catch(() => null);
    if (loaded) setSettings(loaded);
    else setProblem('review.loadFailed');
    return loaded;
  };
  useEffect(() => void load(), []);
  useEffect(() => onUndone(() => void load()), []);

  // a releitura devolve a tela ao que está gravado, também quando a gravação falha
  const save = async (work: Promise<boolean>) => {
    const saved = await work.catch(() => false);
    setProblem(saved ? null : 'settings.saveFailed');
    const loaded = await load();
    void reminderDriver.refresh().catch(() => undefined);
    return saved ? undefined : loaded?.day;
  };

  const row = ({ typeId, name, colorId, iconId, enabled, intervalMin }: TypeReminder) => (
    <li key={typeId} class="task">
      <label class="task-check">
        <input type="checkbox" checked={enabled} onChange={(e) => void save(saveTypeReminder(typeId, e.currentTarget.checked, intervalMin))} />
        <TypeSwatch colorId={colorId} iconId={iconId} count={undefined} />
        <span class="task-name">{name}</span>
      </label>
      {enabled && (
        <div class="other">
          <select
            aria-label={t('settings.interval', { type: name })}
            value={String(intervalMin)}
            onChange={(e) => {
              const next = REMINDER_INTERVALS.find((m) => String(m) === e.currentTarget.value);
              if (next) void save(saveTypeReminder(typeId, true, next));
            }}
          >
            {REMINDER_INTERVALS.map((minutes) => (
              <option key={minutes} value={String(minutes)}>
                {t('settings.every', { minutes })}
              </option>
            ))}
          </select>
        </div>
      )}
    </li>
  );

  return (
    <Screen title={t('settings.title')}>
      <div class="stack">
        <button type="button" class="btn quiet back" onClick={() => (hasPreviousScreen() ? window.history.back() : (window.location.hash = '#/mais'))}>
          <Icon icon={faArrowLeft} />
          <span>{t('settings.back')}</span>
        </button>
        {problem && (
          <p class="error" role="alert">
            <Icon icon={faTriangleExclamation} />
            <span>{t(problem)}</span>
          </p>
        )}
        {!settings && !problem && <p class="hint">{t('items.loading')}</p>}
        {settings && (
          <>
            <section class="stack" aria-labelledby="reminders-title">
              <h2 id="reminders-title">{t('settings.reminders.title')}</h2>
              <p class="hint">{t('settings.reminders.hint')}</p>
              <ul class="task-list">{settings.types.map(row)}</ul>
            </section>
            <SystemNotices showTypeName={settings.showTypeName} onShowTypeName={(show) => {
              // um aviso já exibido com o nome do tipo não pode continuar na tela bloqueada
              if (!show) void closeNotices();
              void save(saveShowTypeName(show));
            }} />
            <DayAndWeek day={settings.day} onSave={(patch) => save(saveDaySettings(patch))} />
          </>
        )}
      </div>
    </Screen>
  );
}
