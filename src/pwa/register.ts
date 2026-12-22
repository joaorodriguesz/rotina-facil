// Registro do service worker (T-094). Só no pacote publicado: o servidor de desenvolvimento não tem `sw.js`.
// Caminho relativo: o escopo é a pasta do app (ex.: /rotina-facil/), nunca a origem inteira.
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const register = () => {
    // Sem service worker o app segue funcionando com rede; não há o que avisar à pessoa.
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
