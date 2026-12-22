// Rota por hash, código próprio (ADR-0001). O hash vindo de fora só é comparado com esta lista fechada.
import { useEffect, useState } from 'preact/hooks';

export const ROUTES = ['semana', 'dia', 'adicionar', 'texto', 'tarefas', 'mais', 'itens', 'novo', 'editar', 'tipos', 'novo-tipo', 'editar-tipo', 'nao-coube'] as const;
export type Route = (typeof ROUTES)[number];

export const DEFAULT_ROUTE: Route = 'semana';

export function parseRoute(hash: string): Route {
  return ROUTES.find((route) => hash === `#/${route}`) ?? DEFAULT_ROUTE;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const update = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', update);
    update();
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}
