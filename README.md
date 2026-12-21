# RotinaFácil

> SaaS criado pela Micro-SaaS Engineering Factory v0.4.1 em 2026-12-20.

**Estado:** desenvolvimento iniciado (T-001). Existe só o **esqueleto**: Vite, Preact e TypeScript
compilando, com as pastas das camadas em `src/`. Não há tela, regra de negócio nem testes ainda
(o Vitest chega na T-005; até lá as verificações estáticas usam `node` puro).

## Como rodar
Requisitos: Node 22 ou superior e npm 10 ou superior.

```
npm ci --ignore-scripts   # instala as dependências exatas do package-lock.json
npm run dev               # servidor local de desenvolvimento
npm run build             # verificação de tipos e build em dist/
npm run typecheck         # só a verificação de tipos
npm run check:static      # check-layers + check-sinks (T-002)
npm run check:static:selftest   # roda as fixtures de violação e as limpas das verificações
```

## Verificações estáticas (T-002)
Scripts Node sem dependências em `scripts/`; falham com código 1 e listam `arquivo:linha [regra]`.
Não há comentário de supressão: exceção exige mudar a regra (com ADR).

**`check-layers`** (varre `src/`; `src/main.tsx` é a raiz de composição e não é restrito). Só `import type` / `export type ... from` conta como tipo; `import { type X }`, `import()` e `require()` contam como valor.

| Camada | Pode importar |
|---|---|
| `domain` | só `domain` (nenhum pacote, nem `node:`) |
| `interpreter` | `domain` só com `import type` |
| `persistence` | `domain` |
| `platform` | `domain` só com `import type` |
| `app` | `domain`, `interpreter`, `persistence`, `platform` |
| `ui` | `app`; `domain` e `interpreter` só com `import type` (valor reprova com `ui-value-import`) |
| `pwa` | só `pwa` |

Pacotes de terceiros só são barrados no `domain`. Regras: `forbidden-layer-dependency`, `ui-value-import`, `domain-external-import`, `import-outside-layer` (sai da raiz ou importa arquivo solto da raiz, como `main.tsx`).

**`check-sinks`** (varre `src/` e `public/`; comentários e conteúdo de strings são ignorados). Regras: `html-injection` (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `dangerouslySetInnerHTML`, `srcdoc`, `createContextualFragment`, `document.write`), `dynamic-code` (`eval`, `new Function`, `Function(...)`, `setTimeout`/`setInterval` com string), `dynamic-url-attr` (`href`, `src`, `srcset`, `action`, `formAction`, `poster`, `xlink:href` em JSX, em `.attr =` ou em `setAttribute`, e `location.assign/replace`, `window.open`: só string literal simples, sem `${}` nem concatenação), `javascript-url`, `inline-style` (prop `style`, `.style =`, `cssText`, `setAttribute('style')`; `style.setProperty` é permitido), `inline-handler` (`onclick="..."`, `setAttribute('on...')`) e `script-element`.
Não cobre: objetos `{ href: x }` repassados a `h`/`createElement`, acesso por nome dinâmico (`el[nome] = x`), atributos inline do `index.html` e literais de regex com aspas; esses casos dependem de revisão e do E2E com CSP (T-007).

**Fixtures:** `tests/fixtures/static/<verificador>/<regra>/{violation,clean}/` (fora de `src/`, nunca varridas no código real). O self-test exige, para cada regra, que cada arquivo de `violation/` seja reprovado por aquela regra e que `clean/` passe sem violações.

## Dependências (versões exatas, conferidas no registro npm em 2026-12-20)
| Pacote | Versão | Licença | Uso |
|---|---|---|---|
| `preact` | 11.3.0 | MIT | produção (UI) |
| `typescript` | 7.1.2 | Apache-2.0 | desenvolvimento |
| `vite` | 8.4.4 | MIT | desenvolvimento |

O `.npmrc` usa `ignore-scripts=true` e `save-exact=true`. Nenhuma outra dependência foi aprovada nesta etapa.

## Documentação
- [Contexto do projeto](PROJECT_CONTEXT.md)
- [Product Brief](docs/discovery/PRODUCT_BRIEF.md) · [PRD](docs/discovery/PRD.md) · [Roadmap](docs/discovery/PRODUCT_ROADMAP.md)
- [Arquitetura](docs/architecture/ARCHITECTURE.md) · [ADRs](docs/architecture/adr/README.md)
- [Readiness Gate](docs/readiness/README.md)
- [Changelog](CHANGELOG.md)

Este README é atualizado conforme o produto evolui. Ele nunca deve anunciar funcionalidade que
ainda não existe.
