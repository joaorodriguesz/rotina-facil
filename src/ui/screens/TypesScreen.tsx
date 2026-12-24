// Tela 14, Tipos de rotina (T-036; RF-12, RN-40..43, D-34). Cada linha abre a subrotina (21), onde fica "Editar tipo"; cor sempre com ícone e nome.
// Nomes são dados da pessoa: só como texto (SEC-01).
import { useEffect, useRef, useState } from 'preact/hooks';
import { onUndone } from '../../app/history';
import { loadTypes, takeTypeNotice, TYPES_MAX, type Types } from '../../app/routine-types';
import { loadProgress, setSubroutineTarget, type Progress } from '../../app/subroutine';
import type { Id } from '../../domain/model/types';
import { Icon } from '../components/Icon';
import { useReminders } from '../components/ReminderBanner';
import { Screen } from '../components/Screen';
import { TypeSwatch } from '../components/TypeSwatch';
import { faArrowLeft, faChevronRight, faCircleCheck, faTriangleExclamation } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { progressLabel } from './subroutine-summary';

export function TypesScreen() {
  const [types, setTypes] = useState<Types | null>(null);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState<ReadonlyMap<Id, Progress> | null>(null);
  const [done, setDone] = useState(takeTypeNotice);
  const reminders = useReminders();
  const status = useRef<HTMLParagraphElement>(null);

  // muda a cada desfazer: a lista é relida e "Tipo gravado" deixa de valer
  const [version, setVersion] = useState(0);
  useEffect(
    () =>
      onUndone(() => {
        setDone(null);
        setVersion((n) => n + 1);
      }),
    [],
  );

  useEffect(() => {
    let alive = true;
    loadTypes()
      .then(async (loaded) => {
        if (!loaded.ok) return alive && setFailed(true);
        // as duas leituras chegam juntas à tela: a linha não muda de altura depois de aparecer
        const counts = await loadProgress();
        if (!alive) return;
        if (counts.ok) setProgress(counts.value);
        setTypes(loaded.value);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [version]);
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
                  <a class="row" href="#/subrotina" onClick={() => setSubroutineTarget(type.id)}>
                    <TypeSwatch colorId={type.colorId} iconId={type.iconId} count={reminders.find((c) => c.typeId === type.id)?.pending.length} />
                    <span class="row-text">
                      <b>{type.name}</b>
                      <span class="hint">
                        {progress ? t('subroutine.summary', { progress: progressLabel(progress.get(type.id)) }) : t('subroutine.open')}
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
