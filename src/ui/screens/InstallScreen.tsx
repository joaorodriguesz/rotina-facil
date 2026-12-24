// Tela 02, instalar no celular (T-068; RF-20, RN-76). Cada aparelho vê só o seu caminho; o aviso de perda é só do iPhone.
import { install, isIos } from '../../app/install';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faArrowLeft, faCircleCheck, faTriangleExclamation } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { hasPreviousScreen } from '../routes';
import { useTapGuard } from '../tap-guard';
import { useInstall } from '../useInstall';

/** Volta para de onde veio (Início ou Mais); aberta direto, segue o link. */
function back(event: Event) {
  if (!hasPreviousScreen()) return;
  event.preventDefault();
  window.history.back();
}

function Iphone() {
  return (
    <>
      <div class="plain-warning">
        <Icon icon={faTriangleExclamation} />
        <div class="stack">
          <p>{t('install.ios.risk')}</p>
          <p>
            <strong>{t('install.ios.first')}</strong> {t('install.ios.export')}
          </p>
          <a class="btn" href="#/exportar">
            {t('install.ios.exportLink')}
          </a>
        </div>
      </div>
      <h2>{t('install.ios.title')}</h2>
      <ol class="steps">
        <li>{t('install.ios.share')}</li>
        <li>{t('install.ios.add')}</li>
        <li>{t('install.ios.open')}</li>
      </ol>
      <p class="hint">{t('install.ios.untested')}</p>
    </>
  );
}

function Android({ canPrompt }: { canPrompt: boolean }) {
  return (
    <>
      <h2>{t('install.android.title')}</h2>
      <p id="install-help">{t(canPrompt ? 'install.android.tap' : 'install.android.menu')}</p>
      {canPrompt && (
        <button type="button" class="btn primary" aria-describedby="install-help" onClick={() => void install.prompt()}>
          {t('install.android.button')}
        </button>
      )}
    </>
  );
}

export function InstallScreen() {
  const { installed, canPrompt } = useInstall();
  // o botão muda sozinho quando o navegador oferece a instalação
  useTapGuard(`${installed} ${canPrompt}`);
  return (
    <Screen title={t('install.title')}>
      <div class="stack">
        <a class="btn quiet back" href="#/inicio" onClick={back}>
          <Icon icon={faArrowLeft} />
          <span>{t('install.back')}</span>
        </a>
        {installed ? (
          <p class="success" role="status">
            <Icon icon={faCircleCheck} />
            <span>{t('install.installed')}</span>
          </p>
        ) : (
          <>
            {isIos() ? <Iphone /> : <Android canPrompt={canPrompt} />}
            <p class="hint">{t(isIos() ? 'install.ios.offline' : 'install.offline')}</p>
          </>
        )}
        <p class="hint">{t('install.deviceOnly')}</p>
      </div>
    </Screen>
  );
}
