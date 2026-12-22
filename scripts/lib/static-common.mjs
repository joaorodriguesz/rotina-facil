// Utilidades compartilhadas pelos verificadores estáticos (T-002). Node ESM, sem dependências.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts']);
const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.git']);

/** Lista, recursivamente, os arquivos de código de `dir` (ordem estável). */
export function walkSources(dir) {
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir).sort();
  } catch {
    return out;
  }
  for (const name of entries) {
    if (SKIPPED_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkSources(full));
    else if (SOURCE_EXTENSIONS.has(name.slice(name.lastIndexOf('.')))) out.push(full);
  }
  return out;
}

export function readSource(file) {
  return readFileSync(file, 'utf8');
}

/**
 * Remove comentários e, em `code`, também o conteúdo de strings e de templates.
 * Devolve duas cadeias com o MESMO comprimento do original (offsets e quebras de linha preservados):
 *  - `text`: sem comentários, strings intactas (para ler os especificadores de import e valores literais);
 *  - `code`: sem comentários e com o miolo das strings em branco (para buscar APIs sem falso positivo em texto).
 * Limitação conhecida: literais de regex com aspas (`/'/`) podem confundir o leitor; aspas soltas em texto JSX
 * só afetam a própria linha (strings simples terminam na quebra de linha).
 */
export function stripSource(src) {
  const n = src.length;
  const text = src.split('');
  const code = src.split('');
  const blank = (arr, i) => {
    if (arr[i] !== '\n' && arr[i] !== '\r') arr[i] = ' ';
  };
  const tplDepth = []; // pilha: profundidade de chaves dentro de cada `${ ... }`
  let i = 0;

  const readTemplate = (start) => {
    let j = start;
    while (j < n) {
      const c = src[j];
      if (c === '\\') {
        blank(code, j);
        if (j + 1 < n) blank(code, j + 1);
        j += 2;
      } else if (c === '`') {
        return j + 1;
      } else if (c === '$' && src[j + 1] === '{') {
        tplDepth.push(0);
        return j + 2;
      } else {
        blank(code, j);
        j += 1;
      }
    }
    return j;
  };

  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') {
      while (i < n && src[i] !== '\n') {
        blank(text, i);
        blank(code, i);
        i += 1;
      }
    } else if (c === '/' && d === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      for (; i < stop; i += 1) {
        blank(text, i);
        blank(code, i);
      }
    } else if (c === '"' || c === "'") {
      i += 1;
      while (i < n && src[i] !== c && src[i] !== '\n') {
        if (src[i] === '\\') {
          blank(code, i);
          if (i + 1 < n && src[i + 1] !== '\n') blank(code, i + 1);
          i += 2;
          continue;
        }
        blank(code, i);
        i += 1;
      }
      if (src[i] === c) i += 1;
    } else if (c === '`') {
      i = readTemplate(i + 1);
    } else if (c === '{' && tplDepth.length) {
      tplDepth[tplDepth.length - 1] += 1;
      i += 1;
    } else if (c === '}' && tplDepth.length) {
      if (tplDepth[tplDepth.length - 1] === 0) {
        tplDepth.pop();
        i = readTemplate(i + 1);
      } else {
        tplDepth[tplDepth.length - 1] -= 1;
        i += 1;
      }
    } else {
      i += 1;
    }
  }
  return { text: text.join(''), code: code.join('') };
}

export function lineOf(source, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) if (source.charCodeAt(i) === 10) line += 1;
  return line;
}

export function toPosix(p) {
  return p.split(sep).join('/');
}

export function rel(from, to) {
  return toPosix(relative(from, to));
}

/** Imprime as violações e devolve o código de saída (0 = verde, 1 = violações). */
export function report(name, violations, scanned) {
  if (scanned === 0) {
    console.error(`${name}: FALHOU (nenhum arquivo verificado; a pasta raiz existe e tem código?)`);
    return 1;
  }
  if (violations.length === 0) {
    console.log(`${name}: OK (${scanned} arquivo(s) verificado(s), 0 violações)`);
    return 0;
  }
  for (const v of violations) console.error(`${v.file}:${v.line}  [${v.rule}]  ${v.message}`);
  console.error(`${name}: FALHOU (${violations.length} violação(ões) em ${scanned} arquivo(s))`);
  return 1;
}
