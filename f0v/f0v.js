// F0-V: mostra o que o teste precisa conferir. Não grava nada no navegador.
const yes = (v) => (v ? 'sim' : 'não');
document.getElementById('status').textContent =
  `HTTPS: ${yes(location.protocol === 'https:')}. ` +
  `Contexto seguro: ${yes(window.isSecureContext)}. ` +
  `Service worker disponível: ${yes('serviceWorker' in navigator)}. ` +
  `Caminho: ${location.pathname}`;
