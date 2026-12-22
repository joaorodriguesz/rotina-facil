// Barra inferior (D-33): quatro destinos e "Adicionar" no centro. Os `href` são literais (check-sinks).
import { faBars, faCalendarDay, faCalendarWeek, faListCheck, faPlus } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import type { Route } from '../routes';
import { Icon } from './Icon';

export function BottomNav({ route }: { route: Route }) {
  // a lista e o formulário de itens pertencem a "Adicionar"; os tipos, a "Mais"
  const parent: Partial<Record<Route, Route>> = {
    texto: 'adicionar',
    itens: 'adicionar',
    novo: 'adicionar',
    editar: 'adicionar',
    tipos: 'mais',
    'novo-tipo': 'mais',
    'editar-tipo': 'mais',
    'nao-coube': 'semana',
  };
  const shown: Route = parent[route] ?? route;
  const current = (target: Route) => (shown === target ? 'page' : undefined);
  return (
    <nav class="nav" aria-label={t('nav.label')}>
      <a href="#/semana" aria-current={current('semana')}>
        <Icon icon={faCalendarWeek} />
        <span>{t('nav.week')}</span>
      </a>
      <a href="#/dia" aria-current={current('dia')}>
        <Icon icon={faCalendarDay} />
        <span>{t('nav.day')}</span>
      </a>
      <a class="nav-add" href="#/adicionar" aria-current={current('adicionar')}>
        <span class="nav-add-circle">
          <Icon icon={faPlus} />
        </span>
        <span>{t('nav.add')}</span>
      </a>
      <a href="#/tarefas" aria-current={current('tarefas')}>
        <Icon icon={faListCheck} />
        <span>{t('nav.tasks')}</span>
      </a>
      <a href="#/mais" aria-current={current('mais')}>
        <Icon icon={faBars} />
        <span>{t('nav.more')}</span>
      </a>
    </nav>
  );
}
