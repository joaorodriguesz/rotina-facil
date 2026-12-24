// Tela 15, Configurações (T-080; RF-28, RN-81, RN-82, D-41, D-47, SEC-32): lembretes da subrotina por tipo e avisos do
// sistema. Grava na hora. Este é o único ponto que pede a permissão de avisos, e só no toque. Nomes são dados da pessoa (SEC-01).
import { useEffect, useState } from 'preact/hooks';
import { isIos } from '../../app/install';
import { closeNotices, noticeState, requestNoticePermission, type NoticeState } from '../../app/notices';
import { reminderDriver } from '../../app/reminders';
import {
  loadReminderSettings,
  REMINDER_INTERVALS,
  saveShowTypeName,
  saveTypeReminder,
  type ReminderSettings,
  type TypeReminder,
} from '../../app/reminder-settings';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { TypeSwatch } from '../components/TypeSwatch';
import { faArrowLeft, faTriangleExclamation } from '../icons/fa-solid';
import { t, type MessageKey } from '../i18n/pt-BR';
import { hasPreviousScreen } from '../routes';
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

export function SettingsScreen() {
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [problem, setProblem] = useState<MessageKey | null>(null);

  const load = async () => {
    const loaded = await loadReminderSettings().catch(() => null);
    if (loaded) setSettings(loaded);
    else setProblem('review.loadFailed');
  };
  useEffect(() => void load(), []);

  // a releitura devolve a tela ao que está gravado, também quando a gravação falha
  const save = async (work: Promise<boolean>) => {
    const saved = await work.catch(() => false);
    setProblem(saved ? null : 'settings.saveFailed');
    await load();
    void reminderDriver.refresh().catch(() => undefined);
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
          </>
        )}
      </div>
    </Screen>
  );
}
