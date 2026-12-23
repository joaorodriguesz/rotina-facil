// Registro do service worker (T-094) e detecção de versão nova (T-066; SEC-13, ARCHITECTURE seção 10). Só no pacote
// publicado: o servidor de desenvolvimento não tem `sw.js`. Caminho relativo: o escopo é a pasta do app.
// Esta camada não decide nada sobre a tela: avisa quem chamou que há versão esperando e quando ela passou a valer.

export interface UpdateHooks {
  /** Há versão nova instalada e parada. `activate` pede a troca: só chame depois do toque da pessoa. */
  waiting(activate: () => void): void;
  /** A versão nova passou a valer. `mayReload`: esta aba era atendida pela antiga, ou a pessoa tocou nela. */
  switched(mayReload: boolean): void;
}

const CHECK_EVERY = 60 * 60 * 1000;

export function watchRegistration(
  container: ServiceWorkerContainer,
  registration: ServiceWorkerRegistration,
  hooks: UpdateHooks,
  wasControlled: boolean,
): void {
  let tapped = false;
  let offered = false;
  let done = false;
  let controlled = wasControlled;
  const switched = (mayReload: boolean): void => {
    if (done) return;
    done = true;
    hooks.switched(mayReload);
  };
  const offer = (worker: ServiceWorker): void => {
    offered = true;
    hooks.waiting(() => {
      tapped = true;
      // sem ninguém esperando, a troca já aconteceu: falta só recarregar
      const next = registration.waiting ?? (worker.state === 'installed' ? worker : null);
      if (next) next.postMessage({ type: 'SKIP_WAITING' });
      else switched(true);
    });
  };
  const watch = (worker: ServiceWorker): void => {
    // primeira instalação (sem versão ativa) não é atualização
    const check = () => {
      if (worker.state === 'installed' && registration.active) offer(worker);
      // aba que o service worker não atende (primeira visita) não recebe `controllerchange`
      if (worker.state === 'activated' && offered) switched(tapped || controlled);
    };
    worker.addEventListener('statechange', check);
    check();
  };
  container.addEventListener('controllerchange', () => {
    // o primeiro controle de uma aba que não tinha nenhum não é troca de versão
    if (controlled) switched(true);
    controlled = true;
  });
  registration.addEventListener('updatefound', () => registration.installing && watch(registration.installing));
  for (const worker of [registration.waiting, registration.installing]) if (worker) watch(worker);
}

/** Procura versão nova quando o app volta ao primeiro plano, no máximo 1 vez por hora. Ao abrir, o navegador já procura. */
export function checkOnReturn(
  page: Pick<Document, 'addEventListener' | 'visibilityState'>,
  registration: Pick<ServiceWorkerRegistration, 'update'>,
  now: () => number = Date.now,
): void {
  let last = now();
  page.addEventListener('visibilitychange', () => {
    if (page.visibilityState !== 'visible' || now() - last < CHECK_EVERY) return;
    last = now();
    registration.update().catch(() => undefined); // sem rede: tenta na próxima
  });
}

export function registerServiceWorker(hooks: UpdateHooks): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const container = navigator.serviceWorker;
  const wasControlled = container.controller !== null;
  const register = () => {
    // Sem service worker o app segue funcionando com rede; não há o que avisar à pessoa.
    container
      .register('./sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        watchRegistration(container, registration, hooks, wasControlled);
        checkOnReturn(document, registration);
      })
      .catch(() => undefined);
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
