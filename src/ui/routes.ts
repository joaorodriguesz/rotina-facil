// Rota por hash, código próprio (ADR-0001). O hash vindo de fora só é comparado com esta lista fechada.
import { useEffect, useState } from 'preact/hooks';

export const ROUTES = ['inicio', 'semana', 'dia', 'adicionar', 'texto', 'tarefas', 'mais', 'itens', 'novo', 'editar', 'tipos', 'novo-tipo', 'editar-tipo', 'nao-coube', 'uso', 'subrotina', 'exportar', 'apagar', 'instalar', 'convidar', 'termos', 'sobre', 'config'] as const;
export type Route = (typeof ROUTES)[number];

export const DEFAULT_ROUTE: Route = 'inicio';

export function parseRoute(hash: string): Route {
  return ROUTES.find((route) => hash === `#/${route}`) ?? DEFAULT_ROUTE;
}

// A entrada em que o app abriu fica marcada como primeira; as criadas depois, como tendo uma tela antes.
function markEntry(state: { previous: boolean }): void {
  if (window.history.state === null) window.history.replaceState(state, '');
}

export const hasPreviousScreen = (): boolean => (window.history.state as { previous?: boolean } | null)?.previous === true;

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const update = () => setRoute(parseRoute(window.location.hash));
    const changed = () => {
      // T-099: tela nova (entrada ainda sem marca) abre no topo; no "voltar", fica a rolagem que o navegador restaura
      if (window.history.state === null) window.scrollTo(0, 0);
      markEntry({ previous: true });
      update();
    };
    markEntry({ previous: false });
    window.addEventListener('hashchange', changed);
    update();
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  return route;
}
