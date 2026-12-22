// check-layers (T-002; ARCHITECTURE seção 2, SEC-01..05 indiretamente): direção das dependências entre camadas.
// Uso: node scripts/check-layers.mjs [--root <pasta>]   (padrão: src)
// Regras (ids estáveis, usados pelas fixtures em tests/fixtures/static/layers/<id>/):
//   forbidden-layer-dependency  import de camada não permitida pela tabela abaixo
//   ui-value-import             `ui` importa VALOR de domain/interpreter (só `import type` é permitido)
//   domain-external-import      `domain` importa pacote (especificador sem ./ ou ../), `node:` ou arquivo de fora dele
//   import-outside-layer        import com template literal (conservador) ou relativo que sai da pasta raiz ou aponta para um arquivo solto da raiz (ex.: main.tsx)
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lineOf, readSource, rel, report, stripSource, toPosix, walkSources } from './lib/static-common.mjs';

export const RULES = [
  'forbidden-layer-dependency',
  'ui-value-import',
  'domain-external-import',
  'import-outside-layer',
];

const LAYERS = ['domain', 'interpreter', 'persistence', 'platform', 'app', 'ui', 'pwa'];

// Camada de origem -> destino -> 'value' (qualquer import) | 'type' (só `import type`). Ausente = proibido.
// Fonte: tabela da seção 2 da ARCHITECTURE. `main.tsx` (arquivo solto da raiz) é a raiz de composição e não é restrito.
const ALLOWED = {
  domain: {},
  interpreter: { domain: 'type' },
  persistence: { domain: 'value' },
  platform: { domain: 'type' },
  app: { domain: 'value', interpreter: 'value', persistence: 'value', platform: 'value' },
  ui: { app: 'value', domain: 'type', interpreter: 'type' },
  pwa: {},
};

const IMPORT_RE =
  /\b(?:import|export)\s+(type\s+)?(?:[^'";`]*?\bfrom\s*)?(['"`])([^'"`\n]+)\2|\bimport\s*\(\s*(['"`])([^'"`\n]+)\4\s*\)|\brequire\s*\(\s*(['"`])([^'"`\n]+)\6\s*\)/g;

/** Extrai os imports de um arquivo: { spec, typeOnly, index }. Só `import type` / `export type ... from` é type-only. */
export function extractImports(source) {
  const { text, code } = stripSource(source);
  const found = [];
  IMPORT_RE.lastIndex = 0;
  let m;
  while ((m = IMPORT_RE.exec(text)) !== null) {
    // ignora ocorrências dentro de strings/templates (a palavra-chave some em `code`)
    if (code.slice(m.index, m.index + 6).trim() === '') continue;
    if (m[3] !== undefined) {
      // `import x from` / `import 'x'` / `export {..} from`; `export const a = 'x'` não casa porque exige `from` ou `import 'x'`
      const isBareExport = /^\s*export\b/.test(text.slice(m.index, m.index + 7)) && !/\bfrom\s*['"]/.test(m[0]);
      if (isBareExport) continue;
      found.push({ spec: m[3], typeOnly: Boolean(m[1]), index: m.index, template: m[2] === '`' });
    } else if (m[5] !== undefined) {
      found.push({ spec: m[5], typeOnly: false, index: m.index, template: m[4] === '`' });
    } else if (m[7] !== undefined) {
      found.push({ spec: m[7], typeOnly: false, index: m.index, template: m[6] === '`' });
    }
  }
  return found;
}

function layerOfPath(relPath) {
  const parts = relPath.split('/');
  return parts.length > 1 && LAYERS.includes(parts[0]) ? parts[0] : null;
}

/** Verifica todos os arquivos sob `root`. Devolve { violations, scanned }. */
export function checkLayers(root) {
  const absRoot = resolve(root);
  const violations = [];
  const files = walkSources(absRoot);
  for (const file of files) {
    const relFile = rel(absRoot, file);
    const from = layerOfPath(relFile);
    if (!from) continue; // arquivo solto da raiz (main.tsx): raiz de composição
    const source = readSource(file);
    for (const imp of extractImports(source)) {
      const line = lineOf(source, imp.index);
      const add = (rule, message) => violations.push({ file: relFile, line, rule, message });
      if (imp.template) {
        add('import-outside-layer', `import com template literal ("${imp.spec}") não é analisável; use string simples`);
        continue;
      }
      if (!imp.spec.startsWith('.')) {
        if (from === 'domain') {
          add('domain-external-import', `domain não pode importar "${imp.spec}" (só TypeScript e arquivos do próprio domain)`);
        }
        continue; // pacotes de terceiros: o controle é a lista de dependências aprovadas (outro verificador)
      }
      const target = toPosix(posix.normalize(posix.join(posix.dirname(relFile), imp.spec)));
      if (target === '..' || target.startsWith('../')) {
        add('import-outside-layer', `"${imp.spec}" sai da pasta raiz verificada`);
        continue;
      }
      const to = layerOfPath(target) ?? (LAYERS.includes(target) ? target : null);
      if (to === null) {
        add('import-outside-layer', `"${imp.spec}" aponta para um arquivo solto da raiz; camadas não importam a raiz de composição`);
        continue;
      }
      if (to === from) continue;
      const mode = ALLOWED[from][to];
      if (mode === undefined) {
        add('forbidden-layer-dependency', `${from} não pode importar de ${to} ("${imp.spec}")`);
      } else if (mode === 'type' && !imp.typeOnly) {
        add(
          from === 'ui' ? 'ui-value-import' : 'forbidden-layer-dependency',
          `${from} só pode usar \`import type\` de ${to} ("${imp.spec}"); import de valor é proibido (um \`import { type X }\` conta como valor)`,
        );
      }
    }
  }
  return { violations, scanned: files.length };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const i = process.argv.indexOf('--root');
  const root = i > -1 ? process.argv[i + 1] : resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src');
  const { violations, scanned } = checkLayers(root);
  process.exit(report('check-layers', violations, scanned));
}
