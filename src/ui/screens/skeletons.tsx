// Telas-esqueleto (T-030): título e estado vazio honesto. Cada uma ganha seu arquivo na tarefa que a implementa.
import { useState } from 'preact/hooks';
import { APP_VERSION } from '../../app/update';
import { Tutorial } from '../components/Tutorial';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { t } from '../i18n/pt-BR';
import { MENU_ICONS } from '../icons/menu';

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
      </div>
      <p class="credit">{t('more.version', { version: APP_VERSION })}</p>
      {tutorial && <Tutorial onClose={() => setTutorial(false)} />}
    </Screen>
  );
}
