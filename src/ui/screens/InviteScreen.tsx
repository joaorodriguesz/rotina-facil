// "Compartilhar o app" (T-101): cartão do convite e um botão. Nada dos dados da pessoa entra no texto.
import { useRef, useState } from 'preact/hooks';
import { sendInvite, type InviteOutcome } from '../../app/invite';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faArrowLeft, faCircleCheck, faCircleXmark } from '../icons/fa-solid';
import { MENU_ICONS } from '../icons/menu';
import { t } from '../i18n/pt-BR';

export function InviteScreen() {
  const [outcome, setOutcome] = useState<InviteOutcome | null>(null);
  // um segundo toque com a folha de compartilhar aberta falharia e copiaria sem a pessoa pedir
  const busy = useRef(false);

  async function send() {
    if (busy.current) return;
    busy.current = true;
    setOutcome(null);
    const text = [t('app.name'), t('invite.what'), t('invite.pilot'), t('invite.local')].join('\n');
    setOutcome(await sendInvite({ title: t('app.name'), text, url: t('invite.url') }));
    busy.current = false;
  }

  return (
    <Screen title={t('invite.title')}>
      <div class="stack">
        <a class="btn quiet back" href="#/mais">
          <Icon icon={faArrowLeft} />
          <span>{t('invite.back')}</span>
        </a>
        <article class="invite-card">
          <Icon icon={MENU_ICONS.invite} />
          <h2>{t('app.name')}</h2>
          <p>{t('invite.what')}</p>
          <p class="invite-badge">{t('invite.pilot')}</p>
          <p>{t('invite.local')}</p>
          <p class="invite-url">{t('invite.url')}</p>
        </article>
        <button type="button" class="btn primary" onClick={() => void send()}>
          <Icon icon={MENU_ICONS.invite} />
          {t('invite.send')}
        </button>
        {(outcome === 'shared' || outcome === 'copied') && (
          <p class="success" role="status">
            <Icon icon={faCircleCheck} />
            <span>{t(outcome === 'shared' ? 'invite.shared' : 'invite.copied')}</span>
          </p>
        )}
        {outcome === 'failed' && (
          <p class="error" role="alert">
            <Icon icon={faCircleXmark} />
            <span>{t('invite.failed')}</span>
          </p>
        )}
      </div>
    </Screen>
  );
}
