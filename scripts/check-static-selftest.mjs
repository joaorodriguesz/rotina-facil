// Self-test dos verificadores estáticos (T-002): roda as fixtures de tests/fixtures/static/.
// Contrato: para cada regra declarada em RULES existe `<checker>/<regra>/violation/` e `<checker>/<regra>/clean/`.
// - cada arquivo de violation deve ser reprovado POR AQUELA regra;
// - toda a pasta clean deve passar sem nenhuma violação (de qualquer regra) e ter ao menos um arquivo.
// Uso: node scripts/check-static-selftest.mjs   (npm run check:static:selftest)
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLayers, RULES as LAYER_RULES } from './check-layers.mjs';
import { checkSinks, RULES as SINK_RULES } from './check-sinks.mjs';
import { checkIcons, RULES as ICON_RULES } from './check-icons.mjs';
import { checkI18n, RULES as I18N_RULES } from './check-i18n.mjs';
import { checkTrace, RULES as TRACE_RULES } from './lib/trace.mjs';
import { walkSources } from './lib/static-common.mjs';

const base = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'tests', 'fixtures', 'static');
const suites = [
  { name: 'layers', rules: LAYER_RULES, run: (dir) => checkLayers(dir) },
  { name: 'sinks', rules: SINK_RULES, run: (dir) => checkSinks([dir]) },
  { name: 'icons', rules: ICON_RULES, run: (dir) => checkIcons({ iconsDir: dir, scan: [dir] }) },
  { name: 'i18n', rules: I18N_RULES.filter((r) => r !== 'html-lang'), run: (dir) => checkI18n(dir) },
];

// Rastreabilidade (T-005): cada pasta violation/ e clean/ é um mini-projeto com business-rules.md, tests/ e trace-pending.json.
const runTrace = (dir) => checkTrace({ rulesFile: resolve(dir, 'business-rules.md'), testsDir: resolve(dir, 'tests'), pendingFile: resolve(dir, 'trace-pending.json') });

const failures = [];
let passed = 0;
const fail = (msg) => failures.push(msg);

for (const { name, rules, run } of suites) {
  for (const rule of rules) {
    const label = `${name}/${rule}`;
    const violationDir = resolve(base, name, rule, 'violation');
    const cleanDir = resolve(base, name, rule, 'clean');
    if (!existsSync(violationDir) || !existsSync(cleanDir)) {
      fail(`${label}: faltam as pastas violation/ e clean/`);
      continue;
    }
    const violationFiles = walkSources(violationDir);
    const cleanFiles = walkSources(cleanDir);
    if (violationFiles.length === 0) fail(`${label}: violation/ está vazia`);
    if (cleanFiles.length === 0) fail(`${label}: clean/ está vazia`);

    // cada arquivo de violação isoladamente: copiado em análise por pasta única seria pesado; agrupa por arquivo
    const { violations } = run(violationDir);
    for (const file of violationFiles) {
      const relPath = file.slice(violationDir.length + 1).split('\\').join('/');
      const hit = violations.some((v) => v.rule === rule && v.file.endsWith(relPath));
      if (hit) passed += 1;
      else fail(`${label}: violation/${relPath} NÃO foi reprovado pela regra "${rule}"`);
    }

    const clean = run(cleanDir);
    if (clean.violations.length === 0) passed += 1;
    else for (const v of clean.violations) fail(`${label}: clean/ foi reprovado: ${v.file}:${v.line} [${v.rule}]`);
  }
}

for (const rule of TRACE_RULES) {
  const label = `trace/${rule}`;
  const violationDir = resolve(base, 'trace', rule, 'violation');
  const cleanDir = resolve(base, 'trace', rule, 'clean');
  if (!existsSync(violationDir) || !existsSync(cleanDir)) {
    fail(`${label}: faltam as pastas violation/ e clean/`);
    continue;
  }
  if (runTrace(violationDir).errors.some((e) => e.rule === rule)) passed += 1;
  else fail(`${label}: violation/ NÃO foi reprovada pela regra "${rule}"`);
  const clean = runTrace(cleanDir);
  if (clean.errors.length === 0 && clean.covered > 0) passed += 1;
  else if (clean.errors.length === 0) fail(`${label}: clean/ não tem nenhuma RN coberta (fixture vazia)`);
  else for (const e of clean.errors) fail(`${label}: clean/ foi reprovado [${e.rule}] ${e.message}`);
}

// lang do index.html (T-031): as fixtures são HTML, fora de walkSources.
for (const [kind, expected] of [['violation', 1], ['clean', 0]]) {
  const dir = resolve(base, 'i18n', 'html-lang', kind);
  const { violations } = checkI18n(dir, resolve(dir, 'index.html'));
  if (violations.filter((v) => v.rule === 'html-lang').length === expected) passed += 1;
  else fail(`i18n/html-lang: ${kind}/ não teve o resultado esperado`);
}

if (failures.length) {
  for (const f of failures) console.error(`FALHA  ${f}`);
  console.error(`check-static-selftest: FALHOU (${failures.length} falha(s), ${passed} verificação(ões) ok)`);
  process.exit(1);
}
console.log(`check-static-selftest: OK (${passed} verificações em ${LAYER_RULES.length + SINK_RULES.length + ICON_RULES.length + I18N_RULES.length + TRACE_RULES.length} regras)`);
