// Barra inferior (D-33, D-84): cinco destinos, com "Adicionar" no centro e em destaque. Os `href` são literais (check-sinks).
import { faBars, faCalendarDay, faCalendarWeek, faHouse, faPlus } from '../icons/fa-solid';
import { t } from '../i18n/pt-BR';
import type { Route } from '../routes';
import { Icon } from './Icon';

export function BottomNav({ route }: { route: Route }) {
  // a lista e o formulário de itens pertencem a "Adicionar"; os tipos e as tarefas, a "Mais"
  const parent: Partial<Record<Route, Route>> = {
    texto: 'adicionar',
    itens: 'adicionar',
    novo: 'adicionar',
    editar: 'adicionar',
    tarefas: 'mais',
    tipos: 'mais',
    'novo-tipo': 'mais',
    'editar-tipo': 'mais',
    'nao-coube': 'semana',
    uso: 'mais',
    subrotina: 'mais',
    exportar: 'mais',
    apagar: 'mais',
    instalar: 'mais',
    convidar: 'mais',
    sobre: 'mais',
    termos: 'mais',
  };
  const shown: Route = parent[route] ?? route;
  const current = (target: Route) => (shown === target ? 'page' : undefined);
  return (
    <nav class="nav" aria-label={t('nav.label')}>
      <a href="#/inicio" aria-current={current('inicio')}>
        <Icon icon={faHouse} />
        <span>{t('nav.home')}</span>
      </a>
      <a href="#/semana" aria-current={current('semana')}>
        <Icon icon={faCalendarWeek} />
        <span>{t('nav.week')}</span>
      </a>
      <a class="nav-add" href="#/adicionar" aria-current={current('adicionar')}>
        <span class="nav-add-circle">
          <Icon icon={faPlus} />
        </span>
        <span>{t('nav.add')}</span>
      </a>
      <a href="#/dia" aria-current={current('dia')}>
        <Icon icon={faCalendarDay} />
        <span>{t('nav.day')}</span>
      </a>
      <a href="#/mais" aria-current={current('mais')}>
        <Icon icon={faBars} />
        <span>{t('nav.more')}</span>
      </a>
    </nav>
  );
}
