// check-icons (T-004; D-40, SEC-19, SEC-23): ícones embutidos, aprovados, com licença e sem origem externa.
// Uso: node scripts/check-icons.mjs [--icons <pasta>] [--scan <pasta ou arquivo>]...
//   padrão: --icons src/ui/icons ; --scan src public index.html
// A pasta de ícones contém fa-solid.ts (módulos com `export const ... = { name, viewBox, path }`), approved-icons.json,
// ATTRIBUTION e, opcionalmente, arquivos .svg. Regras (ids estáveis, usados pelas fixtures em tests/fixtures/static/icons/<id>/):
//   icon-not-approved    ícone (módulo ou .svg) cujo `name` não está em approved-icons.json, sem nome, ou lista aprovada ilegível
//   icon-no-license      ícone sem o cabeçalho de licença (Font Awesome Free + CC BY 4.0), entrada aprovada sem
//                        origem/licença/estilo, ou ATTRIBUTION ausente/sem "CC BY 4.0" e versão
//   icon-external-source URL (http/https/`//`) dentro dos arquivos de ícone, ou referência a CDN/host de ícones
//                        (fontawesome, cdnjs, jsdelivr, unpkg, googleapis...) em qualquer arquivo verificado
//   icon-unsafe-content  caminho com caracteres fora de uma lista de comandos SVG; <script>, <style>, <foreignObject>,
//                        atributo on*, href/xlink:href e <use> em .svg (SEC-23)
// Limite conhecido: não confere se o desenho é o mesmo do original (a origem é registrada, não recalculada).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lineOf, rel, report, stripSource } from './lib/static-common.mjs';

export const RULES = ['icon-not-approved', 'icon-no-license', 'icon-external-source', 'icon-unsafe-content'];

const CDN_RE = /fontawesome\.com|fortawesome|cdnjs|jsdelivr|unpkg|googleapis|gstatic|bootstrapcdn|cdn\./i;
const URL_RE = /https?:\/\/|(?:^|[\s"'`(=])\/\/[a-z0-9-]+\./i;
const PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s-]+$/;
const SCAN_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.html', '.svg', '.webmanifest']);
const SKIP = new Set(['node_modules', 'dist', '.git']);

function listFiles(target) {
  if (!existsSync(target)) return [];
  if (statSync(target).isFile()) return [target];
  const out = [];
  for (const name of readdirSync(target).sort()) {
    if (SKIP.has(name)) continue;
    const full = join(target, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

export function checkIcons({ iconsDir, scan = [] }) {
  const violations = [];
  let scanned = 0;
  const add = (file, line, rule, message) => violations.push({ file: rel(process.cwd(), file), line, rule, message });

  // lista aprovada
  const approvedFile = join(iconsDir, 'approved-icons.json');
  const approved = new Set();
  try {
    const data = JSON.parse(readFileSync(approvedFile, 'utf8'));
    if (!Array.isArray(data.icons)) throw new Error('sem "icons"');
    if (!/^Font Awesome Free$/.test(String(data.source)) || !data.version || !/CC BY 4\.0/.test(String(data.license))) {
      add(approvedFile, 1, 'icon-no-license', 'approved-icons.json sem source "Font Awesome Free", version e license "CC BY 4.0"');
    }
    for (const ic of data.icons) {
      if (!ic || typeof ic.name !== 'string') {
        add(approvedFile, 1, 'icon-not-approved', 'entrada sem name');
        continue;
      }
      if (!ic.style || !ic.origin || !ic.license) {
        add(approvedFile, 1, 'icon-no-license', `ícone aprovado "${ic.name}" sem style, origin ou license`);
      }
      approved.add(ic.name);
    }
  } catch (e) {
    add(approvedFile, 1, 'icon-not-approved', `lista aprovada ausente ou ilegível (${e.message})`);
  }

  // atribuição
  const attrFile = join(iconsDir, 'ATTRIBUTION');
  const attr = existsSync(attrFile) ? readFileSync(attrFile, 'utf8') : '';
  if (!/CC BY 4\.0/.test(attr) || !/Font Awesome Free \d+\.\d+\.\d+/.test(attr)) {
    add(attrFile, 1, 'icon-no-license', 'ATTRIBUTION ausente ou sem "Font Awesome Free <versão>" e "CC BY 4.0"');
  }

  // arquivos de ícone
  const iconFiles = listFiles(iconsDir).filter((f) => ['.ts', '.svg'].includes(extname(f)));
  for (const file of iconFiles) {
    scanned += 1;
    const src = readFileSync(file, 'utf8');
    if (extname(file) === '.svg') {
      checkSvgFile(file, src);
      continue;
    }
    checkModule(file, src);
  }

  function checkModule(file, src) {
    const { text } = stripSource(src);
    // URLs só são toleradas dentro de comentários (cabeçalho de licença): `text` já os remove.
    for (const m of text.matchAll(new RegExp(URL_RE.source, 'gim'))) {
      add(file, lineOf(text, m.index), 'icon-external-source', 'URL externa em arquivo de ícone (ícones são embutidos, sem CDN)');
    }
    const re = /export\s+const\s+([A-Za-z0-9_]+)\s*(?::\s*[A-Za-z]+)?\s*=\s*\{/g;
    const starts = [...src.matchAll(re)];
    starts.forEach((m, i) => {
      const body = src.slice(m.index, i + 1 < starts.length ? starts[i + 1].index : src.length);
      const path = /path:\s*'([^']*)'/.exec(body);
      const nameM = /name:\s*'([^']*)'/.exec(body);
      if (!path && !nameM) return; // objeto de apoio (mapa de ícones): não é um ícone
      const line = lineOf(src, m.index);
      const before = src.slice(0, m.index).trimEnd();
      const open = before.lastIndexOf('/*');
      const header = before.endsWith('*/') && open !== -1 ? before.slice(open) : '';
      if (!/Font Awesome Free/.test(header) || !/CC BY 4\.0/.test(header) || !/fontawesome\.com\/license\/free/.test(header)) {
        add(file, line, 'icon-no-license', `ícone "${m[1]}" sem o cabeçalho de licença Font Awesome Free / CC BY 4.0 logo acima`);
      }
      if (!nameM) add(file, line, 'icon-not-approved', `ícone "${m[1]}" sem name`);
      else if (!approved.has(nameM[1])) add(file, line, 'icon-not-approved', `ícone "${nameM[1]}" fora de approved-icons.json`);
      if (path && !PATH_RE.test(path[1])) add(file, line, 'icon-unsafe-content', `caminho SVG de "${m[1]}" com caracteres não permitidos`);
    });
  }

  function checkSvgFile(file, src) {
    const name = basename(file, '.svg');
    if (!approved.has(name)) add(file, 1, 'icon-not-approved', `ícone "${name}" fora de approved-icons.json`);
    const comments = [...src.matchAll(/<!--([\s\S]*?)-->/g)].map((m) => m[1]).join(' ');
    if (!/Font Awesome Free/.test(comments) || !/CC BY 4\.0/.test(comments)) {
      add(file, 1, 'icon-no-license', `SVG "${name}" sem o comentário de licença Font Awesome Free / CC BY 4.0`);
    }
    const body = src.replace(/<!--[\s\S]*?-->/g, '');
    if (/<\s*(script|style|foreignObject|use)\b/i.test(body) || /\son[a-z]+\s*=/i.test(body) || /\s(xlink:)?href\s*=/i.test(body)) {
      add(file, 1, 'icon-unsafe-content', `SVG "${name}" com script, style, foreignObject, use, on* ou href (SEC-23)`);
    }
    for (const m of body.matchAll(/\sd="([^"]*)"/g)) {
      if (!PATH_RE.test(m[1])) add(file, 1, 'icon-unsafe-content', `SVG "${name}" com caminho de caracteres não permitidos`);
    }
    if (URL_RE.test(body.replace(/xmlns="[^"]*"/g, ''))) {
      add(file, 1, 'icon-external-source', `SVG "${name}" com URL externa`);
    }
  }

  // CDN/host de ícones em qualquer arquivo do projeto
  for (const target of scan) {
    for (const file of listFiles(target)) {
      if (!SCAN_EXT.has(extname(file)) || iconFiles.includes(file)) continue;
      scanned += 1;
      const src = readFileSync(file, 'utf8');
      const cleaned = extname(file) === '.html' ? src.replace(/<!--[\s\S]*?-->/g, '') : stripSource(src).text;
      const m = CDN_RE.exec(cleaned);
      if (m) add(file, lineOf(cleaned, m.index), 'icon-external-source', `referência a host/CDN externo ("${m[0]}"): ícones são embutidos (D-40)`);
    }
  }
  return { violations, scanned };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  const iconsArgs = [];
  const scanArgs = [];
  for (let i = 0; i < args.length; i += 2) (args[i] === '--icons' ? iconsArgs : scanArgs).push(resolve(args[i + 1] ?? ''));
  const iconsDir = iconsArgs[0] ?? resolve(root, 'src/ui/icons');
  const scan = scanArgs.length ? scanArgs : ['src', 'public', 'index.html'].map((p) => resolve(root, p));
  const { violations, scanned } = checkIcons({ iconsDir, scan });
  process.exit(report('check-icons', violations, scanned));
}
