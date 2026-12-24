// "Não coube" (tela 09; T-039; RF-09, RN-22, D-76, ADR-0005). A lista é pintada primeiro; as sugestões são calculadas
// depois, fora do caminho de pintura. Não há caso de uso para aplicar uma sugestão: a tela diz o que fazer.
// Nomes são dados da pessoa: só como texto (SEC-01).
import { useEffect, useState } from 'preact/hooks';
import { onUndone } from '../../app/history';
import { focusedWeek, loadNotFit, type NotFitView } from '../../app/week-build';
import { Icon } from '../components/Icon';
import { faArrowLeft, faCircleCheck, faShapes } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import { TYPE_ICONS } from './ItemFields';

type Load = { readonly view: NotFitView | null; readonly complete: boolean; readonly failed: boolean };

/** Depois do próximo quadro pintado. */
const afterPaint = (run: () => void): void => {
  requestAnimationFrame(() => setTimeout(run, 0));
};

export function NotFitScreen() {
  const [{ view, complete, failed }, setLoad] = useState<Load>({ view: null, complete: false, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => onUndone(() => setAttempt((n) => n + 1)), []);

  useEffect(() => {
    let live = true;
    const date = focusedWeek();
    const step = (suggestions: boolean, done: (view: NotFitView) => void) => {
      const fail = () => live && setLoad({ view: null, complete: false, failed: true });
      loadNotFit(date, suggestions).then((r) => (r.ok ? live && done(r.value) : fail()), fail);
    };
    step(false, (first) => {
      setLoad({ view: first, complete: first.items.length === 0, failed: false });
      if (first.items.length === 0) return;
      afterPaint(() => live && step(true, (full) => setLoad({ view: full, complete: true, failed: false })));
    });
    return () => {
      live = false;
    };
  }, [attempt]);

  return (
    <>
      <header class="top">
        <h1>{t('notFit.title')}</h1>
      </header>
      <main>
        <div class="stack">
          <a class="btn quiet back" href="#/semana">
            <Icon icon={faArrowLeft} />
            {t('notFit.back')}
          </a>
          {failed && (
            <>
              <p class="error" role="alert">
                {t('week.loadFailed')}
              </p>
              <button type="button" class="btn" onClick={() => setAttempt(attempt + 1)}>
                {t('review.retry')}
              </button>
            </>
          )}
          {!failed && !view && <p role="status">{t('notFit.loading')}</p>}
          {view?.status === 'past' && <p>{t('notFit.past')}</p>}
          {view?.status === 'not-built' && <p>{t('notFit.notBuilt')}</p>}
          {view?.status === 'built' && view.pending > 0 && <p class="hint">{t('notFit.pending')}</p>}
          {view?.status === 'built' && view.items.length === 0 && view.pending === 0 && (
            <p class="success">
              <Icon icon={faCircleCheck} />
              {t('notFit.all')}
            </p>
          )}
          {view && view.items.length > 0 && (
            <>
              <p class="hint">{t('notFit.intro')}</p>
              <p class="hint" role="status">
                {!complete && t('notFit.calculating')}
              </p>
              {view.items.map((item) => (
                <section key={item.activityId} class={`not-fit c-${item.colorId}`}>
                  <h2>{item.title}</h2>
                  <p class="not-fit-type">
                    <Icon icon={TYPE_ICONS[item.iconId] ?? faShapes} />
                    {item.typeName}
                  </p>
                  <p>
                    <strong>{item.partial}</strong> {item.reason}
                  </p>
                  {complete && item.suggestions.length === 0 && <p class="hint">{t('notFit.noSuggestions')}</p>}
                  {item.suggestions.length > 0 && (
                    <ul>
                      {item.suggestions.map((s) => (
                        <li key={s.kind}>
                          <p>{s.text}</p>
                          <p class="hint">{t(`notFit.how.${s.kind}`)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
              <a class="btn" href="#/itens">
                {t('notFit.items')}
              </a>
            </>
          )}
        </div>
      </main>
    </>
  );
}
