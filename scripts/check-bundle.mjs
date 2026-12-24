// check-bundle (T-012; SEC-04): o pacote publicável não carrega script de outra origem nem cita URL externa.
// Uso: node scripts/check-bundle.mjs [pasta]   (padrão: dist). Também roda dentro de scripts/build.mjs.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEXT_EXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.webmanifest', '.txt', '.map']);

// Identificadores de namespace XML: o navegador não os acessa. Só a cadeia EXATA passa.
const NAMESPACES = new Set([
  'http://www.w3.org/2000/svg',
  'http://www.w3.org/1998/Math/MathML',
  'http://www.w3.org/1999/xhtml',
  'http://www.w3.org/1999/xlink',
  'http://www.w3.org/XML/1998/namespace',
]);

// T-101: o endereço público do próprio app vai no texto do convite; o app não o carrega (SEC-04 é sobre recursos
// em tempo de execução). Só a cadeia EXATA passa: outro caminho, outro host ou um <script src> continuam reprovados.
const SHARED_AS_TEXT = new Set(['https://joaorodriguesz.github.io/rotina-facil/']);

const ABSOLUTE_URL = /\b(?:https?|wss?|ftp):(?:\\?\/){2}[^\s"'`<>()\\]*/gi;
// Sem esquema: "//host.tld" logo depois de aspas, de "url(" ou de "=".
const PROTOCOL_RELATIVE = /(?:["'`=]|url\(\s*)\s*(\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s"'`<>)]*)/gi;
const SCRIPT_SRC = /<script\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

/** Devolve os achados de um arquivo: { rule, value }. */
export function scanText(name, content) {
  const found = [];
  if (name.endsWith('.html')) {
    for (const m of content.matchAll(SCRIPT_SRC)) {
      const src = (m[1] ?? m[2] ?? m[3] ?? '').trim();
      if (/^(?:[a-z][a-z0-9+.-]*:|[/\\]{2})/i.test(src)) found.push({ rule: 'script-outra-origem', value: src });
    }
  }
  for (const m of content.matchAll(ABSOLUTE_URL)) {
    if (!NAMESPACES.has(m[0]) && !SHARED_AS_TEXT.has(m[0])) found.push({ rule: 'url-externa', value: m[0] });
  }
  for (const m of content.matchAll(PROTOCOL_RELATIVE)) found.push({ rule: 'url-externa', value: m[1] });
  return found;
}

export async function scanDir(dir) {
  const findings = [];
  let files = 0;
  for (const e of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || !TEXT_EXT.has(path.extname(e.name).toLowerCase())) continue;
    const full = path.join(e.parentPath, e.name);
    files++;
    for (const f of scanText(e.name.toLowerCase(), await readFile(full, 'utf8'))) {
      findings.push({ file: path.relative(dir, full), ...f });
    }
  }
  return { files, findings };
}

/** Verifica a pasta, imprime o resultado e devolve true se estiver limpa. Sem arquivos = falha. */
export async function checkBundle(dir) {
  const { files, findings } = await scanDir(dir);
  for (const f of findings) console.error(`${f.file}  [${f.rule}]  ${f.value.slice(0, 120)}`);
  const ok = files > 0 && findings.length === 0;
  console[ok ? 'log' : 'error'](`check:bundle: ${ok ? 'OK' : 'FALHOU'} (${files} arquivo(s), ${findings.length} achado(s))`);
  return ok;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (!(await checkBundle(path.resolve(process.argv[2] ?? 'dist')))) process.exitCode = 1;
  } catch (e) {
    console.error(`check:bundle: FALHOU (${e.message}); rode o build antes.`);
    process.exitCode = 1;
  }
}
