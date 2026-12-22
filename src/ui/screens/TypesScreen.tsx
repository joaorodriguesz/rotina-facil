// Tela 14, Tipos de rotina (T-036; RF-12, RN-40..43, D-34). Cada linha abre a edição; cor sempre com ícone e nome.
// Nomes são dados da pessoa: só como texto (SEC-01).
import { useEffect, useRef, useState } from 'preact/hooks';
import { loadTypes, setTypeTarget, takeTypeNotice, TYPES_MAX, type Types } from '../../app/routine-types';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { faArrowLeft, faChevronRight, faCircleCheck, faTriangleExclamation } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { clockLabel } from './format';
import { TYPE_ICONS } from './ItemFields';

export function TypesScreen() {
  const [types, setTypes] = useState<Types | null>(null);
  const [failed, setFailed] = useState(false);
  const [done] = useState(takeTypeNotice);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let alive = true;
    loadTypes()
      .then((loaded) => alive && (loaded.ok ? setTypes(loaded.value) : setFailed(true)))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (done) status.current?.focus();
  }, []);

  const list = types?.state.types ?? [];
  const full = list.length >= TYPES_MAX;

  return (
    <Screen title={t('types.title')}>
      <div class="stack">
        <a class="btn quiet back" href="#/mais">
          <Icon icon={faArrowLeft} />
          <span>{t('more.title')}</span>
        </a>
        {done && (
          <p class="success" role="status" tabIndex={-1} ref={status}>
            <Icon icon={faCircleCheck} />
            <span>{t(done === 'saved' ? 'types.saved' : 'types.removed')}</span>
          </p>
        )}
        {failed && (
          <p class="error" role="alert">
            <Icon icon={faTriangleExclamation} />
            <span>{t('review.loadFailed')}</span>
          </p>
        )}
        {!types && !failed && <p class="hint">{t('items.loading')}</p>}
        {types && (
          <>
            {full ? (
              <button type="button" class="btn primary" disabled aria-describedby="types-full">
                {t('types.new')}
              </button>
            ) : (
              <a class="btn primary" href="#/novo-tipo">
                {t('types.new')}
              </a>
            )}
            {full && (
              <p class="hint" id="types-full">
                {t('types.full', { max: TYPES_MAX })}
              </p>
            )}
            <p class="hint">{t('types.count', { count: list.length, max: TYPES_MAX })}</p>
            <ul class="rows">
              {list.map((type) => (
                <li key={type.id}>
                  <a class="row" href="#/editar-tipo" onClick={() => setTypeTarget(type.id)}>
                    <span class={`swatch c-${type.colorId}`}>
                      <Icon icon={TYPE_ICONS[type.iconId]} />
                    </span>
                    <span class="row-text">
                      <b>{type.name}</b>
                      <span class="hint">
                        {type.windows.length === 0
                          ? t('types.noWindows')
                          : type.windows.map((w) => `${clockLabel(w.start)}–${clockLabel(w.end)}`).join(', ')}
                        {type.isDefault && ` · ${t('types.fixedType')}`}
                      </span>
                    </span>
                    <Icon icon={faChevronRight} />
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Screen>
  );
}
