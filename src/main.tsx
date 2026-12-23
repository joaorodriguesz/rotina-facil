import { render } from 'preact';
import { isFramed } from './platform/framing';
import { offerUpdate, versionSwitched } from './app/update';
import { registerServiceWorker } from './pwa';
import { App } from './ui/App';
import './ui/styles/app.css';

// SEC-05: dentro de moldura, nada é montado.
const root = document.getElementById('app');
if (isFramed(window)) document.documentElement.dataset.framed = 'true';
else if (root) {
  render(<App />, root);
  registerServiceWorker({ waiting: offerUpdate, switched: versionSwitched });
}
