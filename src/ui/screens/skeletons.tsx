// Telas-esqueleto (T-030): título e estado vazio honesto. Cada uma ganha seu arquivo na tarefa que a implementa.
import { useEffect, useState } from 'preact/hooks';
import { historySize, lastStep, subscribeHistory, undoLast } from '../../app/history';
import { APP_VERSION } from '../../app/update';
import { Tutorial } from '../components/Tutorial';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { t } from '../i18n/pt-BR';
import { MENU_ICONS } from '../icons/menu';
import { useTapGuard } from '../tap-guard';
import { STEP_MESSAGES } from './UndoNotice';

/** T-082 (RN-64): os passos desta visita, um de cada vez, do mais recente para trás. O resultado aparece no aviso. */
function UndoHistory() {
  const [, setTick] = useState(0);
  useEffect(() => subscribeHistory(() => setTick((n) => n + 1)), []);
  const step = lastStep();
  // o botão não sai do lugar: o segundo toque de um toque duplo não desfaz outro passo (não há refazer)
  useTapGuard(String(step?.id));
  return (
    <section class="stack" aria-labelledby="undo-title">
      <h2 id="undo-title">{t('undo.history.title')}</h2>
      <p class="hint">
        {step
          ? t(historySize() === 1 ? 'undo.history.one' : 'undo.history.many', { count: historySize(), last: t(STEP_MESSAGES[step.kind]) })
          : t('undo.history.empty')}
      </p>
      <button type="button" class="btn" aria-disabled={step === null} onClick={() => void undoLast()}>
        {t('undo.history.action')}
      </button>
    </section>
  );
}

export function MoreScreen() {
  const [tutorial, setTutorial] = useState(false);
  return (
    <Screen title={t('more.title')}>
      <div class="stack">
        <a class="btn menu" href="#/tarefas">
          <Icon icon={MENU_ICONS.tasks} />
          {t('tasks.title')}
        </a>
        <a class="btn menu" href="#/tipos">
          <Icon icon={MENU_ICONS.types} />
          {t('types.menu')}
        </a>
        <a class="btn menu" href="#/itens">
          <Icon icon={MENU_ICONS.items} />
          {t('items.title')}
        </a>
        <a class="btn menu" href="#/config">
          <Icon icon={MENU_ICONS.settings} />
          {t('settings.title')}
        </a>
        <a class="btn menu" href="#/uso">
          <Icon icon={MENU_ICONS.myUse} />
          {t('myUse.title')}
        </a>
        <a class="btn menu" href="#/exportar">
          <Icon icon={MENU_ICONS.exchange} />
          {t('exchange.title')}
        </a>
        <a class="btn menu" href="#/instalar">
          <Icon icon={MENU_ICONS.install} />
          {t('install.title')}
        </a>
        <a class="btn menu" href="#/convidar">
          <Icon icon={MENU_ICONS.invite} />
          {t('invite.title')}
        </a>
        <button type="button" class="btn menu" onClick={() => setTutorial(true)}>
          <Icon icon={MENU_ICONS.tutorial} />
          {t('tutorial.again')}
        </button>
        <a class="btn menu" href="#/sobre">
          <Icon icon={MENU_ICONS.about} />
          {t('about.menu')}
        </a>
        <UndoHistory />
      </div>
      <p class="credit">{t('more.version', { version: APP_VERSION })}</p>
      {tutorial && <Tutorial onClose={() => setTutorial(false)} />}
    </Screen>
  );
}
