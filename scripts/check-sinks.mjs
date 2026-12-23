// check-sinks (T-002; SEC-01..05, ARCHITECTURE seção 10): APIs que transformam dado em HTML, código, URL ou estilo.
// Uso: node scripts/check-sinks.mjs [--root <pasta>]...   (padrão: src e public)
// Regra conservadora: em caso de dúvida, reprova. Não há comentário de supressão; para exceção, mude a regra com ADR.
// Regras (ids estáveis, usados pelas fixtures em tests/fixtures/static/sinks/<id>/):
//   html-injection      innerHTML, outerHTML, insertAdjacentHTML, dangerouslySetInnerHTML, srcdoc, createContextualFragment,
//                       document.write/writeln (também por colchetes: el['innerHTML'])
//   dynamic-code        eval, new Function, Function(...), execScript, setTimeout/setInterval/setImmediate com string no 1º argumento
//   dynamic-url-attr    href/src/srcset/action/formAction/poster/xlink:href (atributo JSX, atribuição `.href =`, `setAttribute`)
//                       e location.assign/replace, window.open: só aceitos com string literal simples ("..." ou '...',
//                       sem `${}`, sem concatenação). `setAttribute` com nome não literal também reprova
//   javascript-url      string literal começando por `javascript:`
//   inline-style        prop JSX `style=`, `.style = `, `.cssText`, `setAttribute('style', ...)` (use classes ou `style.setProperty`)
//   inline-handler      atributo JSX `onclick="..."` (string) e `setAttribute('on...', ...)`; handlers são funções (`onClick={fn}`)
//   script-element      createElement('script')
// Exceção única (ADR-0006): em `src/platform/file-io.ts` e `src/pwa/recover.ts` (que não pode importar nada, T-067),
// `link.href = URL.createObjectURL(blob);` (download sem rede).
// Limites conhecidos (não cobertos): objetos `{ href: x }` repassados a createElement/h, acesso por nome dinâmico
// (`el[nome] = x`; colchetes com nome literal são cobertos), Object.assign/spread de href/src, `<script>` e atributos inline do index.html, literais de regex com aspas. Esses casos dependem de
// revisão e do E2E com a CSP (T-007).
import { resolve } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lineOf, readSource, rel, report, stripSource, walkSources } from './lib/static-common.mjs';

export const RULES = [
  'html-injection',
  'dynamic-code',
  'dynamic-url-attr',
  'javascript-url',
  'inline-style',
  'inline-handler',
  'script-element',
];

const HTML_NAMES = 'innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML|createContextualFragment';
const URL_NAMES = 'href|src|srcset|srcSet|action|formAction|formaction|poster|xlinkHref|xlink:href';

// Valor aceito: string simples sem interpolação e sem operador depois.
const LITERAL_RE = /^\s*(?:'[^'\\\n]*'|"[^"\\\n]*")(?!\s*[+?.[(|&])/;

// ADR-0006: só este valor, escrito assim, e só nestes dois arquivos. Uma URL de `createObjectURL` é sempre `blob:`.
const BLOB_URL_FILE = /(?:^|\/)src\/(?:platform\/file-io|pwa\/recover)\.ts$/;
const BLOB_URL_RE = /^\s*URL\.createObjectURL\(blob\);/;

function isLiteralAt(text, index) {
  return LITERAL_RE.test(text.slice(index, index + 400));
}

/** Aplica as regras a um arquivo. Devolve [{ index, rule, message }]. */
export function scanSource(source, file = '') {
  const { text, code } = stripSource(source);
  const hits = [];
  const add = (index, rule, message) => hits.push({ index, rule, message });
  const each = (re, haystack, fn) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(haystack)) !== null) fn(m);
  };

  // html-injection
  each(new RegExp(`\\b(${HTML_NAMES})\\b`, 'g'), code, (m) =>
    add(m.index, 'html-injection', `\`${m[1]}\` transforma dado em HTML (SEC-01); use nós de texto/\`textContent\``));
  each(/\bsrcdoc\b/gi, code, (m) =>
    add(m.index, 'html-injection', `\`${m[0]}\` (srcdoc/srcDoc) transforma dado em HTML (SEC-01)`));
  each(new RegExp(`\\[\\s*(['"\`])(${HTML_NAMES}|srcdoc)\\1\\s*\\]`, 'gi'), text, (m) =>
    add(m.index, 'html-injection', `acesso por colchetes a \`${m[2]}\` (SEC-01)`));
  // colchetes em atributos de URL, estilo e handler: el['href'] = x
  each(new RegExp(`\\[\\s*(['"\`])(${URL_NAMES}|style|cssText|on[a-zA-Z]+)\\1\\s*\\]\\s*=(?![=>])`, 'g'), text, (m) => {
    const name = m[2];
    if (name === 'style' || name === 'cssText') add(m.index, 'inline-style', `acesso por colchetes a \`${name}\` (SEC-03)`);
    else if (name.startsWith('on')) add(m.index, 'inline-handler', `acesso por colchetes a \`${name}\` cria handler inline (SEC-01)`);
    else if (!isLiteralAt(text, m.index + m[0].length))
      add(m.index, 'dynamic-url-attr', `atribuição a \`['${name}']\` só aceita string literal simples (SEC-01)`);
  });
  each(/\bdocument\s*\.\s*write(?:ln)?\b/g, code, (m) =>
    add(m.index, 'html-injection', '`document.write` é proibido (SEC-01)'));

  // dynamic-code
  each(/\beval\b/g, code, (m) => add(m.index, 'dynamic-code', '`eval` é proibido (SEC-01)'));
  each(/\bnew\s+Function\b|\bFunction\s*\(|\bexecScript\b/g, code, (m) =>
    add(m.index, 'dynamic-code', '`new Function`/`Function(...)` é proibido (SEC-01)'));
  each(/\b(setTimeout|setInterval|setImmediate)\s*\(\s*['"`]/g, text, (m) =>
    add(m.index, 'dynamic-code', `\`${m[1]}\` com string equivale a eval (SEC-01); passe uma função`));

  // dynamic-url-attr: atributo JSX (href="...", também com espaços ao redor do =) e atribuição de propriedade
  each(new RegExp(`(?<![.\\w$:-])(${URL_NAMES})(\\s*)=(?![=>])`, 'g'), code, (m) => {
    if (m[2] !== '') {
      // `href = {x}`: só conta como atributo JSX se o valor começa com { ou aspas e não é declaração (const src = ...)
      const after = text.slice(m.index + m[0].length).trimStart()[0] ?? '';
      const before = text.slice(Math.max(0, m.index - 12), m.index);
      if (!/^[{"']/.test(after) || /\b(?:const|let|var)\s+$/.test(before)) return;
    }
    if (!isLiteralAt(text, m.index + m[0].length))
      add(m.index, 'dynamic-url-attr', `atributo \`${m[1]}\` só aceita string literal simples (SEC-01)`);
  });
  each(new RegExp(`\\.\\s*(${URL_NAMES})\\s*=(?![=>])`, 'g'), code, (m) => {
    const value = m.index + m[0].length;
    const onLink = m[1] === 'href' && /(?<![.\w$])link$/.test(code.slice(0, m.index));
    const blobDownload = onLink && BLOB_URL_FILE.test(file) && BLOB_URL_RE.test(text.slice(value, value + 80));
    if (!isLiteralAt(text, value) && !blobDownload)
      add(m.index, 'dynamic-url-attr', `atribuição a \`.${m[1]}\` só aceita string literal simples (SEC-01)`);
  });
  each(/\b(location\s*\.\s*(?:assign|replace)|window\s*\.\s*open)\s*\(/g, code, (m) => {
    if (!isLiteralAt(text, m.index + m[0].length))
      add(m.index, 'dynamic-url-attr', `\`${m[1].replace(/\s+/g, '')}\` só aceita string literal simples (SEC-01)`);
  });

  // setAttribute: nome literal ou não
  each(/\bsetAttribute(?:NS)?\s*\(/g, code, (m) => {
    const tail = text.slice(m.index + m[0].length, m.index + m[0].length + 200);
    const nameMatch = /^\s*(?:(?:'[^']*'|"[^"]*")\s*,\s*)?(['"])([\w:-]+)\1\s*,/.exec(tail);
    // setAttributeNS(ns, nome, valor) tem 3 argumentos; o regex acima aceita o namespace opcional
    if (!nameMatch) {
      add(m.index, 'dynamic-url-attr', '`setAttribute` com nome de atributo não literal (SEC-01)');
      return;
    }
    const name = nameMatch[2];
    const valueIndex = m.index + m[0].length + nameMatch[0].length;
    if (/^style$/i.test(name)) add(m.index, 'inline-style', '`setAttribute(\'style\', ...)` é bloqueado pela CSP (SEC-03)');
    else if (/^on/i.test(name)) add(m.index, 'inline-handler', `\`setAttribute('${name}', ...)\` cria handler inline (SEC-01)`);
    else if (/^srcdoc$/i.test(name)) add(m.index, 'html-injection', '`srcdoc` transforma dado em HTML (SEC-01)');
    else if (new RegExp(`^(?:${URL_NAMES})$`, 'i').test(name) && !isLiteralAt(text, valueIndex))
      add(m.index, 'dynamic-url-attr', `\`setAttribute('${name}', ...)\` só aceita string literal simples (SEC-01)`);
  });

  // javascript-url
  each(/(['"`])\s*javascript\s*:/gi, text, (m) =>
    add(m.index, 'javascript-url', 'URL `javascript:` é proibida (SEC-01)'));

  // inline-style
  each(/(?<![.\w$-])style=[{"']/g, code, (m) =>
    add(m.index, 'inline-style', 'prop `style` é proibida até o E2E com CSP provar compatibilidade (SEC-03)'));
  each(/\.\s*style\s*=(?![=>])|\.\s*cssText\b/g, code, (m) =>
    add(m.index, 'inline-style', '`.style =`/`cssText` é proibido (SEC-03); use classes ou `style.setProperty`'));

  // inline-handler (JSX com string)
  each(/(?<![.\w$-])on[a-zA-Z]+=\s*["']/g, text, (m) =>
    add(m.index, 'inline-handler', 'handler como string é proibido (SEC-01); use função'));

  // script-element
  each(/\bcreateElement(?:NS)?\s*\([^)]*?['"]script['"]/gi, text, (m) =>
    add(m.index, 'script-element', 'criar elemento `script` é proibido (SEC-01, SEC-04)'));

  return hits;
}

/** Verifica as pastas em `roots`. Devolve { violations, scanned }. */
export function checkSinks(roots) {
  const violations = [];
  let scanned = 0;
  for (const root of roots) {
    const absRoot = resolve(root);
    for (const file of walkSources(absRoot)) {
      scanned += 1;
      const source = readSource(file);
      const seen = new Set();
      for (const hit of scanSource(source, file.replaceAll('\\', '/'))) {
        const line = lineOf(source, hit.index);
        const key = `${line}:${hit.rule}:${hit.message}`;
        if (seen.has(key)) continue;
        seen.add(key);
        violations.push({ file: rel(process.cwd(), file), line, rule: hit.rule, message: hit.message });
      }
    }
  }
  return { violations, scanned };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const base = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const roots = [];
  process.argv.forEach((a, i) => {
    if (a === '--root') roots.push(process.argv[i + 1]);
  });
  const { violations, scanned } = checkSinks(roots.length ? roots : [resolve(base, 'src'), resolve(base, 'public')]);
  process.exit(report('check-sinks', violations, scanned));
}
