// Telas-esqueleto (T-030): título e estado vazio honesto. Cada uma ganha seu arquivo na tarefa que a implementa.
import { EmptyState } from '../components/EmptyState';
import { Screen } from '../components/Screen';
import { faCalendarDay, faCalendarWeek, faListCheck } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';

export function WeekScreen() {
  return (
    <Screen title={t('week.title')}>
      <EmptyState icon={faCalendarWeek} message={t('week.empty')} hint={t('week.emptyHint')} />
    </Screen>
  );
}

export function DayScreen() {
  return (
    <Screen title={t('day.title')}>
      <EmptyState icon={faCalendarDay} message={t('day.empty')} hint={t('day.emptyHint')} />
    </Screen>
  );
}

export function TasksScreen() {
  return (
    <Screen title={t('tasks.title')}>
      <EmptyState icon={faListCheck} message={t('tasks.empty')} hint={t('tasks.emptyHint')} />
    </Screen>
  );
}

export function MoreScreen() {
  return (
    <Screen title={t('more.title')}>
      <div class="stack">
        <a class="btn" href="#/tipos">
          {t('types.menu')}
        </a>
        <a class="btn" href="#/itens">
          {t('items.title')}
        </a>
        <p class="hint">{t('more.emptyHint')}</p>
      </div>
      {/* Atribuição exigida pela licença CC BY 4.0 dos ícones (D-40). */}
      <p class="credit">{t('more.iconCredit')}</p>
    </Screen>
  );
}
