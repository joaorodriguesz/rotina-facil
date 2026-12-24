// Telas-esqueleto (T-030): título e estado vazio honesto. Cada uma ganha seu arquivo na tarefa que a implementa.
import { useState } from 'preact/hooks';
import { APP_VERSION } from '../../app/update';
import { Tutorial } from '../components/Tutorial';
import { Screen } from '../components/Screen';
import { t } from '../i18n/pt-BR';

export function MoreScreen() {
  const [tutorial, setTutorial] = useState(false);
  return (
    <Screen title={t('more.title')}>
      <div class="stack">
        <a class="btn" href="#/tarefas">
          {t('tasks.title')}
        </a>
        <a class="btn" href="#/tipos">
          {t('types.menu')}
        </a>
        <a class="btn" href="#/itens">
          {t('items.title')}
        </a>
        <a class="btn" href="#/uso">
          {t('myUse.title')}
        </a>
        <a class="btn" href="#/exportar">
          {t('exchange.title')}
        </a>
        <a class="btn" href="#/instalar">
          {t('install.title')}
        </a>
        <button type="button" class="btn" onClick={() => setTutorial(true)}>
          {t('tutorial.again')}
        </button>
        <p class="hint">{t('more.emptyHint')}</p>
      </div>
      <p class="credit">{t('more.version', { version: APP_VERSION })}</p>
      {/* Atribuição exigida pela licença CC BY 4.0 dos ícones (D-40). */}
      <p class="credit">{t('more.iconCredit')}</p>
      {tutorial && <Tutorial onClose={() => setTutorial(false)} />}
    </Screen>
  );
}
