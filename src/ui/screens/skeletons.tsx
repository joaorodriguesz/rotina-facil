// Telas-esqueleto (T-030): título e estado vazio honesto. Cada uma ganha seu arquivo na tarefa que a implementa.
import { EmptyState } from '../components/EmptyState';
import { Screen } from '../components/Screen';
import { faBars, faCalendarDay, faCalendarWeek, faListCheck, faPlus } from '../icons/fa-solid';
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

export function AddScreen() {
  return (
    <Screen title={t('add.title')}>
      <EmptyState icon={faPlus} message={t('add.empty')} hint={t('add.emptyHint')} />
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
      <EmptyState icon={faBars} message={t('more.empty')} hint={t('more.emptyHint')} />
      {/* Atribuição exigida pela licença CC BY 4.0 dos ícones (D-40). */}
      <p class="credit">{t('more.iconCredit')}</p>
    </Screen>
  );
}
