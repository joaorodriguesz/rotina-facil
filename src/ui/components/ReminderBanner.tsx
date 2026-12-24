// Tela 23 (T-078; RF-27, RN-80, RN-82, NFR-19): faixa no topo com os pendentes da subrotina, com o app aberto. Só nas telas
// de consulta. A contagem (T-079) também é recalculada
// nas demais telas sem formulário, sem faixa; nos formulários e em exportar ou apagar nem se consulta o banco. Com formulário em
// edição, não aparece nem muda. Textos dos itens são dados da pessoa: só como texto (SEC-01).
import { useEffect, useState } from 'preact/hooks';
import { reminderDriver, type ReminderCard } from '../../app/reminders';
import { setSubroutineTarget } from '../../app/subroutine';
import { isIos } from '../../app/install';
import { hasOpenForm } from '../../app/update';
import type { Id } from '../../domain/model/types';
import { faListCheck } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import type { Route } from '../routes';
import { useTapGuard } from '../tap-guard';
import { useInstall } from '../useInstall';
import { Icon } from './Icon';

const ROUTES_WITH_REMINDERS: readonly Route[] = ['inicio', 'semana', 'dia', 'tarefas', 'mais'];
const ROUTES_WITH_COUNT: readonly Route[] = [...ROUTES_WITH_REMINDERS, 'subrotina', 'tipos', 'itens', 'uso', 'instalar', 'nao-coube'];
const TICK_MS = 30_000;
const NAMES_SHOWN = 3;

export const reminderTitle = (card: ReminderCard): string =>
  t(card.pending.length === 1 ? 'subReminder.one' : 'subReminder.many', { type: card.typeName, count: card.pending.length });

export const openSubroutine = (typeId: Id): void => setSubroutineTarget(typeId);

export function useReminders(): readonly ReminderCard[] {
  const { store } = reminderDriver;
  const [cards, setCards] = useState(() => store.getState());
  useEffect(() => {
    const unsubscribe = store.subscribe((next) => setCards(next));
    setCards(store.getState());
    return unsubscribe;
  }, []);
  return cards;
}

/** Formulário com mudança não salva ou um campo de texto ou de escolha com o foco. */
const inEdit = (): boolean =>
  hasOpenForm() || (document.activeElement?.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select') ?? false);

export function ReminderBanner({ route }: { route: Route }) {
  const active = ROUTES_WITH_REMINDERS.includes(route);
  const [shown, setShown] = useState<readonly ReminderCard[]>([]);
  const { installed } = useInstall();

  useEffect(() => {
    if (!active) setShown([]);
    if (!ROUTES_WITH_COUNT.includes(route)) return;
    const { store } = reminderDriver;
    const unsubscribe = store.subscribe((cards) => {
      // o foco é conferido aqui também: a pessoa pode ter entrado num campo durante a avaliação (NFR-19)
      if (active && !store.isEditing() && !inEdit()) setShown(cards.filter((c) => !c.dismissed));
    });
    const tick = () => {
      store.setEditing(inEdit());
      // o lembrete nunca atrapalha: falha de leitura só deixa a faixa como estava
      void reminderDriver
        .refresh()
        .then(() => store.setEditing(inEdit()))
        .catch(() => undefined);
    };
    tick();
    // o relógio só anda com o app à frente; ao sair, uma última conta deixa o número do ícone em dia
    const timer = setInterval(() => document.visibilityState === 'visible' && tick(), TICK_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      unsubscribe();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [route]);

  useTapGuard(shown.map((c) => c.key).join());

  if (!active || shown.length === 0) return null;

  const close = () => {
    const main = document.querySelector('main');
    // o botão sai da tela: o foco vai para o conteúdo
    if (main) {
      main.tabIndex = -1;
      main.focus({ preventScroll: true });
    }
    const keys = shown.map((c) => c.key);
    // o toque vale na hora, mesmo com edição marcada (a assinatura ignora mudanças nesse caso)
    setShown([]);
    void reminderDriver.dismiss(keys).catch(() => undefined);
  };

  return (
    <section class="sub-reminder" aria-label={t('subReminder.label')}>
      <div role="status">
        {shown.map((card) => (
          <div key={card.typeId}>
            <p>
              <Icon icon={faListCheck} /> <strong>{reminderTitle(card)}</strong>
            </p>
            <ul>
              {card.pending.slice(0, NAMES_SHOWN).map((name, i) => (
                <li key={i}>{name}</li>
              ))}
            </ul>
            {card.pending.length > NAMES_SHOWN && <p>{t('subReminder.more', { count: card.pending.length - NAMES_SHOWN })}</p>}
          </div>
        ))}
      </div>
      <div class="reminder-actions">
        {shown.map((card) => (
          <a
            key={card.typeId}
            class="btn primary"
            href="#/subrotina"
            aria-label={t('subReminder.openOf', { type: card.typeName })}
            onClick={() => openSubroutine(card.typeId)}
          >
            {shown.length === 1 ? t('subReminder.open') : t('subReminder.openOf', { type: card.typeName })}
          </a>
        ))}
        <button type="button" class="btn" onClick={close}>
          {t('subReminder.close')}
        </button>
      </div>
      <p class="hint">{t('subReminder.hint')}</p>
      {isIos() && (
        <p class="hint">
          {t('subReminder.ios')} {!installed && <a href="#/instalar">{t('subReminder.iosLink')}</a>}
        </p>
      )}
    </section>
  );
}
