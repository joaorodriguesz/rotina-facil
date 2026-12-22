// Portão G6 (D-56): toda RN confirmada tem teste que cita o ID (T-005).
// Fonte das RN: docs/requirements/BUSINESS_RULES.md. Testes: tests/ (arquivos *.test.*, fora de fixtures).
// Lista "a cobrir": docs/quality/trace-pending.json (dono: qa-testing). T-088 falha se ela não estiver vazia.
// Uso: node scripts/check-trace.mjs   (npm run check:trace)
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkTrace } from './lib/trace.mjs';

export { checkTrace };

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const base = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const r = checkTrace({
    rulesFile: resolve(base, 'docs', 'requirements', 'BUSINESS_RULES.md'),
    testsDir: resolve(base, 'tests'),
    pendingFile: resolve(base, 'docs', 'quality', 'trace-pending.json'),
  });
  for (const e of r.errors) console.error(`FALHA  [${e.rule}] ${e.message}`);
  if (r.errors.length) {
    console.error(`check-trace: FALHOU (${r.errors.length} problema(s))`);
    process.exit(1);
  }
  console.log(`check-trace: OK. RN na fonte: ${r.rules}; confirmadas: ${r.confirmed}; com teste: ${r.covered}; PENDENTES (a cobrir): ${r.pending}`);
  if (r.pending > 0) console.log(`AVISO: ${r.pending} RN confirmada(s) ainda sem teste (docs/quality/trace-pending.json); a T-088 falha enquanto a lista não estiver vazia.`);
}
