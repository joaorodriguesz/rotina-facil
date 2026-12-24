import { render } from 'preact';
import { isFramed } from './platform/framing';
import { install } from './app/install';
import { offerUpdate, versionSwitched } from './app/update';
import { registerServiceWorker } from './pwa';
import { App } from './ui/App';
import './ui/styles/app.css';

// SEC-05: dentro de moldura, nada é montado.
const root = document.getElementById('app');
if (isFramed(window)) document.documentElement.dataset.framed = 'true';
else if (root) {
  install.watch();
  render(<App />, root);
  // pwa/recover.ts: o app iniciou; se a tela de recuperação já apareceu (aparelho lento), sai
  (window as Window & { __rfBooted?: boolean }).__rfBooted = true;
  document.getElementById('recover-panel')?.remove();
  registerServiceWorker({ waiting: offerUpdate, switched: versionSwitched });
}
