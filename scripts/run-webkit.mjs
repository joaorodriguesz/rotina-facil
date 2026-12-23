// E2E no WebKit do Playwright: indicador informativo (G10), nunca bloqueia a suíte obrigatória (T-008).
// Não substitui o Safari do iPhone (R-03). Não baixa nem instala nada.
// Saída: 0 = passou; 1 = rodou e houve falha; 2 = NÃO EXECUTADO (sem navegador, sem dist ou ambiente).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { webkit } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));

function notRun(reason) {
  console.log(`WEBKIT: NÃO EXECUTADO (não é aprovação). ${reason}`);
  process.exit(2);
}

if (!existsSync(webkit.executablePath())) notRun('O WebKit do Playwright não está instalado.');
if (!existsSync(`${root}/dist/index.html`)) notRun('Falta o pacote: rode npm run build antes.');
try {
  await (await webkit.launch()).close();
} catch (error) {
  notRun(`O WebKit não abriu neste ambiente: ${String(error).split('\n')[0]}`);
}

const cli = fileURLToPath(import.meta.resolve('@playwright/test/cli'));
const run = spawnSync(process.execPath, [cli, 'test', '--project=webkit', '--reporter=list', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
if (run.status === null) notRun('O Playwright não terminou.');
console.log(
  run.status === 0
    ? 'WEBKIT: passou (indicador; não substitui o Safari do iPhone).'
    : 'WEBKIT: FALHOU (informativo; separar defeito do app de limitação do ambiente).',
);
process.exit(run.status === 0 ? 0 : 1);
