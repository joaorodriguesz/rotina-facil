// check-i18n (T-031; NFR-13, ARCHITECTURE seção 12): nenhum texto fixo visível fora de `ui/i18n/`.
// Uso: node scripts/check-i18n.mjs [--root <pasta>] [--html <arquivo>]   (padrão: src e index.html)
// "Texto fixo" = literal com ao menos uma letra em posição visível. Regra conservadora e sem comentário de supressão.
// Regras (ids estáveis, usados pelas fixtures em tests/fixtures/static/i18n/<id>/):
//   jsx-text        nó de texto JSX (entidades são lidas: `&nbsp;` passa, `Ol&aacute;` reprova)
//   jsx-expression  literal ou template que chega a um filho `{...}`: direto, em ternário, `&&`, `||`, `??`, `+`, array,
//                   constante/objeto/função do MESMO arquivo, argumento de chamada que não seja o `t` do i18n
//   jsx-attribute   o mesmo em atributo visível (ARIA textual, title, placeholder, alt, label, value de <input> visível,
//                   children, spread de objeto) e em qualquer prop não técnica de componente (`<EmptyState hint="..."/>`)
//   document-title  `document.title = ...` com texto fixo (também por colchetes e `+=`)
//   dom-text        textContent, innerText, ariaLabel, placeholder, alt, setAttribute de atributo visível, alert/confirm/
//                   prompt, `new Notification(...)`, `h(...)`/`createElement(...)` com texto
//   html-lang       index.html sem `<html lang="pt-BR">`
// Limites conhecidos (não cobertos; dependem de revisão): constante ou função com texto importada de outro módulo;
// valor montado em tempo de execução (`String.fromCharCode`, `atob`);
// propriedade criada depois (`obj.a = 'x'`); métodos de classe; `content:` no CSS; texto do próprio index.html
// (ex.: <title>) e de public/ (manifesto); apelidos de DOM (`const d = document; d.title = ...`).
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SyntaxKind as K } from 'typescript/ast';
import { API } from 'typescript/sync';
import { lineOf, readSource, rel, report, toPosix, walkSources } from './lib/static-common.mjs';

export const RULES = ['jsx-text', 'jsx-expression', 'jsx-attribute', 'document-title', 'dom-text', 'html-lang'];

const VISIBLE_ATTRS = new Set([
  'aria-label', 'arialabel', 'aria-description', 'aria-placeholder', 'aria-roledescription', 'aria-valuetext',
  'aria-braillelabel', 'title', 'placeholder', 'alt', 'label', 'children',
]);
// Props de componente que carregam valor técnico; todas as outras são tratadas como texto visível.
const TECHNICAL_PROPS = new Set([
  'class', 'classname', 'id', 'key', 'ref', 'href', 'src', 'type', 'name', 'role', 'for', 'htmlfor', 'rel', 'target',
  'variant', 'kind', 'route',
]);
const HIDDEN_INPUT_TYPES = new Set(['hidden', 'checkbox', 'radio']);
// Entidades que não são letras. Qualquer outra nomeada é tratada como texto.
const SYMBOL_ENTITIES = new Set([
  'nbsp', 'amp', 'lt', 'gt', 'quot', 'apos', 'times', 'middot', 'hellip', 'ndash', 'mdash', 'bull', 'rarr', 'larr', 'copy',
]);
const DOM_PROPS = new Set(['textContent', 'innerText', 'ariaLabel', 'placeholder', 'alt']);

const hasLetter = (s) => /\p{L}/u.test(s);

function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (all, name) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    }
    return SYMBOL_ENTITIES.has(name) ? ' ' : all;
  });
}

function children(node) {
  const out = [];
  node.forEachChild((c) => {
    out.push(c);
  });
  return out;
}

function walk(node, visit) {
  visit(node);
  for (const c of children(node)) walk(c, visit);
}

/** Nome de propriedade/atributo (`a`, `'a'`, `aria:label`). */
function nameOf(node) {
  if (!node) return '';
  if (node.kind === K.JsxNamespacedName) return `${node.namespace.text}:${node.name.text}`;
  return typeof node.text === 'string' ? node.text : '';
}

/** Aplica as regras a uma árvore. Devolve [{ pos, rule, message }]. */
function scanTree(sf) {
  const hits = [];
  const bindings = new Map(); // nome -> expressões/funções ligadas a ele no arquivo (sem escopo: conservador)
  let translator = false; // `t` importado de um módulo i18n

  const bind = (name, value) => {
    if (!name || name.kind !== K.Identifier || !value) return;
    bindings.set(name.text, [...(bindings.get(name.text) ?? []), value]);
  };
  walk(sf, (n) => {
    if (n.kind === K.VariableDeclaration || n.kind === K.Parameter || n.kind === K.BindingElement) bind(n.name, n.initializer);
    if (n.kind === K.FunctionDeclaration) bind(n.name, n);
    if (n.kind === K.BinaryExpression && n.operatorToken.kind === K.EqualsToken) bind(n.left, n.right);
    if (n.kind === K.ImportDeclaration && /(^|\/)i18n(\/|$)/.test(n.moduleSpecifier.text ?? '')) {
      walk(n, (c) => {
        if (c.kind === K.ImportSpecifier && c.name.text === 't') translator = true;
      });
    }
  });

  const returnsOf = (fn) => {
    if (fn.body && fn.body.kind !== K.Block) return [fn.body];
    const out = [];
    const visit = (n) => {
      if (n.kind === K.ReturnStatement) {
        if (n.expression) out.push(n.expression);
      } else if (![K.ArrowFunction, K.FunctionExpression, K.FunctionDeclaration].includes(n.kind)) children(n).forEach(visit);
    };
    if (fn.body) visit(fn.body);
    return out;
  };
  const isFunction = (n) => [K.ArrowFunction, K.FunctionExpression, K.FunctionDeclaration].includes(n.kind);

  /** Valores de objeto/array literal alcançados por `base[key]` (key indefinida = todos). */
  const members = (base, key, seen) => {
    if (base.kind === K.Identifier) {
      if (seen.has(base)) return [];
      seen.add(base);
      return (bindings.get(base.text) ?? []).flatMap((v) => members(v, key, seen));
    }
    if (base.kind === K.ParenthesizedExpression || base.kind === K.AsExpression || base.kind === K.SatisfiesExpression) {
      return members(base.expression, key, seen);
    }
    if (base.kind === K.ArrayLiteralExpression) return [...base.elements];
    if (base.kind === K.ObjectLiteralExpression) {
      return base.properties.flatMap((p) => {
        if (p.kind === K.SpreadAssignment) return members(p.expression, key, seen);
        if (key !== undefined && nameOf(p.name) !== key && p.name?.kind !== K.ComputedPropertyName) return [];
        if (p.kind === K.PropertyAssignment) return [p.initializer];
        if (p.kind === K.ShorthandPropertyAssignment) return [p.name];
        return [];
      });
    }
    if (base.kind === K.PropertyAccessExpression || base.kind === K.ElementAccessExpression) {
      const inner = base.kind === K.PropertyAccessExpression ? nameOf(base.name) : undefined;
      return members(base.expression, inner, seen).flatMap((v) => members(v, key, seen));
    }
    return [];
  };

  /** Nós literais com letras que podem ser o valor de `node`. */
  const literals = (node, seen = new Set()) => {
    if (!node) return [];
    const go = (n) => literals(n, seen);
    switch (node.kind) {
      case K.StringLiteral:
      case K.NoSubstitutionTemplateLiteral:
        return hasLetter(node.text) ? [node] : [];
      case K.TemplateExpression: {
        const fixed = [node.head, ...node.templateSpans.map((s) => s.literal)].some((p) => hasLetter(p.text));
        return [...(fixed ? [node] : []), ...node.templateSpans.flatMap((s) => go(s.expression))];
      }
      case K.TaggedTemplateExpression:
        return go(node.template);
      case K.ParenthesizedExpression:
      case K.AsExpression:
      case K.SatisfiesExpression:
      case K.NonNullExpression:
      case K.TypeAssertionExpression:
      case K.AwaitExpression:
      case K.SpreadElement:
      case K.JsxExpression:
        return go(node.expression);
      case K.ConditionalExpression:
        return [...go(node.whenTrue), ...go(node.whenFalse)];
      case K.BinaryExpression: {
        const op = node.operatorToken.kind;
        if ([K.PlusToken, K.BarBarToken, K.QuestionQuestionToken].includes(op)) return [...go(node.left), ...go(node.right)];
        if ([K.AmpersandAmpersandToken, K.CommaToken, K.EqualsToken, K.PlusEqualsToken].includes(op)) return go(node.right);
        return [];
      }
      case K.ArrayLiteralExpression:
        return node.elements.flatMap(go);
      case K.Identifier: {
        if (seen.has(node)) return [];
        seen.add(node);
        return (bindings.get(node.text) ?? []).filter((v) => !isFunction(v)).flatMap(go);
      }
      case K.PropertyAccessExpression:
        return members(node.expression, nameOf(node.name), new Set()).flatMap(go);
      case K.ElementAccessExpression: {
        const key = node.argumentExpression;
        const literalKey = key.kind === K.StringLiteral || key.kind === K.NumericLiteral ? key.text : undefined;
        return members(node.expression, literalKey, new Set()).flatMap(go);
      }
      case K.CallExpression: {
        const callee = node.expression;
        if (callee.kind === K.Identifier && callee.text === 't' && translator) return [];
        const out = node.arguments.flatMap((a) => {
          if (isFunction(a)) return returnsOf(a).flatMap(go);
          // identificador de locale não é texto
          return a.kind === K.StringLiteral && a.text === 'pt-BR' ? [] : go(a);
        });
        if (callee.kind === K.PropertyAccessExpression) out.push(...go(callee.expression));
        let inner = callee;
        while (inner.kind === K.ParenthesizedExpression) inner = inner.expression;
        if (isFunction(inner)) out.push(...returnsOf(inner).flatMap(go));
        if (callee.kind === K.Identifier && !seen.has(callee)) {
          seen.add(callee);
          for (const v of bindings.get(callee.text) ?? []) if (isFunction(v)) out.push(...returnsOf(v).flatMap(go));
        }
        return out;
      }
      default:
        return [];
    }
  };

  const flag = (expr, rule, what) => {
    for (const lit of literals(expr)) hits.push({ pos: lit.pos, rule, message: `texto fixo ${what}; use \`t()\` de ui/i18n` });
  };

  const checkElement = (element) => {
    const tag = element.tagName;
    const component = tag.kind !== K.Identifier ? tag.kind !== K.JsxNamespacedName : /^[A-Z]/.test(tag.text);
    const tagName = nameOf(tag);
    const attrs = element.attributes.properties;
    const typeAttr = attrs.find((a) => a.kind === K.JsxAttribute && nameOf(a.name) === 'type');
    const hiddenInput = HIDDEN_INPUT_TYPES.has(typeAttr?.initializer?.text);
    const visible = (raw) => {
      const name = raw.toLowerCase();
      if (VISIBLE_ATTRS.has(name)) return true;
      if (component) return !TECHNICAL_PROPS.has(name) && !name.startsWith('data-') && !name.startsWith('aria-');
      return (name === 'value' || name === 'defaultvalue') && tagName === 'input' && !hiddenInput;
    };
    for (const attr of attrs) {
      if (attr.kind === K.JsxSpreadAttribute) {
        for (const p of spreadProperties(attr.expression, new Set())) {
          if (visible(p.name)) flag(p.value, 'jsx-attribute', `no spread, atributo \`${p.name}\``);
        }
      } else if (visible(nameOf(attr.name))) {
        flag(attr.initializer, 'jsx-attribute', `no atributo \`${nameOf(attr.name)}\``);
      }
    }
  };

  const spreadProperties = (expr, seen) => {
    if (expr.kind === K.Identifier) {
      if (seen.has(expr)) return [];
      seen.add(expr);
      return (bindings.get(expr.text) ?? []).flatMap((v) => spreadProperties(v, seen));
    }
    if (expr.kind === K.ParenthesizedExpression || expr.kind === K.AsExpression) return spreadProperties(expr.expression, seen);
    if (expr.kind === K.ConditionalExpression) {
      return [...spreadProperties(expr.whenTrue, seen), ...spreadProperties(expr.whenFalse, seen)];
    }
    if (expr.kind === K.BinaryExpression) return spreadProperties(expr.right, seen);
    if (expr.kind !== K.ObjectLiteralExpression) return [];
    return expr.properties.flatMap((p) => {
      if (p.kind === K.SpreadAssignment) return spreadProperties(p.expression, seen);
      if (p.kind === K.PropertyAssignment) return [{ name: nameOf(p.name), value: p.initializer }];
      if (p.kind === K.ShorthandPropertyAssignment) return [{ name: nameOf(p.name), value: p.name }];
      return [];
    });
  };

  /** `alvo.prop` ou `alvo['prop']` -> { target, prop }. */
  const access = (n) => {
    if (n.kind === K.PropertyAccessExpression) return { target: n.expression, prop: nameOf(n.name) };
    if (n.kind === K.ElementAccessExpression) return { target: n.expression, prop: n.argumentExpression.text };
    return null;
  };

  walk(sf, (n) => {
    if (n.kind === K.JsxText) {
      if (hasLetter(decodeEntities(n.text))) {
        const lead = n.text.length - n.text.trimStart().length;
        hits.push({ pos: n.pos + lead, rule: 'jsx-text', message: `texto fixo "${n.text.trim()}"; use \`t()\` de ui/i18n` });
      }
    } else if (n.kind === K.JsxElement || n.kind === K.JsxFragment) {
      for (const c of children(n)) if (c.kind === K.JsxExpression) flag(c, 'jsx-expression', 'em expressão JSX');
    } else if (n.kind === K.JsxOpeningElement || n.kind === K.JsxSelfClosingElement) {
      checkElement(n);
    } else if (n.kind === K.BinaryExpression) {
      const op = n.operatorToken.kind;
      const left = op === K.EqualsToken || op === K.PlusEqualsToken ? access(n.left) : null;
      if (!left) return;
      const isDocument = nameOf(left.target) === 'document' || access(left.target)?.prop === 'document';
      if (left.prop === 'title' && isDocument) flag(n.right, 'document-title', 'em `document.title`');
      else if (DOM_PROPS.has(left.prop)) flag(n.right, 'dom-text', `em \`.${left.prop}\``);
    } else if (n.kind === K.CallExpression || n.kind === K.NewExpression) {
      const called = access(n.expression)?.prop ?? nameOf(n.expression);
      const args = [...(n.arguments ?? [])];
      if (called === 'setAttribute' && VISIBLE_ATTRS.has(String(args[0]?.text).toLowerCase())) {
        flag(args[1], 'dom-text', `em \`setAttribute('${args[0].text}', ...)\``);
      } else if (['alert', 'confirm', 'prompt', 'Notification', 'showNotification'].includes(called)) {
        args.forEach((a) => flag(a, 'dom-text', `em \`${called}\``));
      } else if (called === 'h' || called === 'createElement') {
        args.slice(2).forEach((a) => flag(a, 'dom-text', `em filho de \`${called}\``));
        if (args[1]) {
          for (const p of spreadProperties(args[1], new Set())) {
            if (VISIBLE_ATTRS.has(p.name.toLowerCase())) flag(p.value, 'dom-text', `em \`${p.name}\` de \`${called}\``);
          }
        }
      }
    }
  });
  return hits;
}

/** Devolve a violação de `lang` do HTML, ou null. */
export function checkHtmlLang(source) {
  const tag = /<html\b[^>]*>/i.exec(source.replace(/<!--[\s\S]*?-->/g, ''));
  if (tag && /\slang\s*=\s*(["'])pt-BR\1/.test(tag[0])) return null;
  return 'o elemento <html> precisa de lang="pt-BR"';
}

/** Verifica o código sob `root` (menos `ui/i18n/` e `i18n/` na raiz) e, se dado, o HTML. Devolve { violations, scanned }. */
export function checkI18n(root, html) {
  const absRoot = resolve(root);
  const violations = [];
  const files = walkSources(absRoot).filter((f) => !/^(ui\/)?i18n\//.test(rel(absRoot, f)));
  const api = new API();
  try {
    for (const file of files) {
      const source = readSource(file);
      const lease = api.createSourceFile(toPosix(file), source);
      const seen = new Set();
      for (const hit of scanTree(lease.sourceFile)) {
        const start = hit.pos + /^(?:\s|\/\/.*|\/\*[\s\S]*?\*\/)*/.exec(source.slice(hit.pos))[0].length;
        const line = lineOf(source, start);
        const key = `${line}:${hit.rule}:${hit.message}`;
        if (seen.has(key)) continue;
        seen.add(key);
        violations.push({ file: rel(absRoot, file), line, rule: hit.rule, message: hit.message });
      }
      lease.dispose();
    }
  } finally {
    api.close();
  }
  let scanned = files.length;
  if (html !== undefined) {
    scanned += 1;
    const message = existsSync(html) ? checkHtmlLang(readSource(html)) : 'arquivo HTML não encontrado';
    if (message) violations.push({ file: rel(process.cwd(), resolve(html)), line: 1, rule: 'html-lang', message });
  }
  return { violations, scanned };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const base = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i > -1 ? process.argv[i + 1] : undefined;
  };
  const root = arg('--root');
  const html = arg('--html') ?? (root ? undefined : resolve(base, 'index.html'));
  const { violations, scanned } = checkI18n(root ?? resolve(base, 'src'), html);
  process.exit(report('check-i18n', violations, scanned));
}
