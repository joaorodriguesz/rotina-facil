// CSP do RotinaFácil (ARCHITECTURE seção 10, "Segurança do documento"; SEC-01..05).
// Fonte única da política. Só scripts/build.mjs injeta; o index.html de desenvolvimento não tem CSP.
export const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
];

export const CSP = CSP_DIRECTIVES.join('; ');

export const CSP_META = `<meta http-equiv="Content-Security-Policy" content="${CSP}">`;
export const REFERRER_META = '<meta name="referrer" content="no-referrer">';

const HEAD_OPEN = /<head(\s[^>]*)?>/i;

/** Insere a CSP (e depois o referrer) como primeiros filhos do <head>. Falha se já houver CSP. */
export function injectCsp(html) {
  if (/http-equiv\s*=\s*["']?content-security-policy/i.test(html)) {
    throw new Error('O HTML já contém uma CSP: só o script de build pode injetá-la.');
  }
  const m = HEAD_OPEN.exec(html);
  if (!m) throw new Error('index.html sem <head>.');
  const at = m.index + m[0].length;
  return `${html.slice(0, at)}\n    ${CSP_META}\n    ${REFERRER_META}${html.slice(at)}`;
}

/** Devolve o primeiro elemento filho do <head> (texto da tag de abertura) ou null. */
export function firstHeadChild(html) {
  const m = HEAD_OPEN.exec(html);
  if (!m) return null;
  const rest = html.slice(m.index + m[0].length).replace(/^(\s|<!--[\s\S]*?-->)*/, '');
  const t = /^<[a-z][^>]*>/i.exec(rest);
  return t ? t[0] : null;
}
