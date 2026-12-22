Veredito: aprovado

# Revisão T-002 — security-privacy (2026-12-21)
Branch `task/t-002-verificacoes-estaticas-check-layers-e-ch`, `git diff main...HEAD` (75 arquivos). Dono: `engineering`; revisora: `security-privacy`. Sem edição de código.

## O que foi verificado
- **Critérios de aceite (TASK_BACKLOG T-002):** `ui` só com `import type` do domínio (falha se importar valor); `check-sinks` falha com `innerHTML`, `eval`, `href`/`src` montados de dado (SEC-01..05); fixture de violação e fixture limpa por regra; `check:static` verde no esqueleto. Todos atendidos, com a ressalva dos graves abaixo.
- **Execução real (nesta máquina, após `npm ci --ignore-scripts`: 19 pacotes, 0 vulnerabilidades):**
  - `npm run check:static` -> `check-layers: OK (8 arquivo(s), 0 violações)` e `check-sinks: OK (8 arquivo(s), 0 violações)`.
  - `npm run check:static:selftest` -> `OK (60 verificações em 11 regras)`.
  - `npm run typecheck` -> sem erros.
  - `npm run build` -> `vite build` ok, 7 módulos, `dist/assets/index-DJ_SGqps.js 11.55 kB (gzip 4.96 kB)`.
- **Coerência com ARCHITECTURE seção 2:** a tabela `ALLOWED` bate com a tabela de camadas (domain nada; interpreter e platform só tipo de domain; persistence domain; app todas; ui app + tipo de domain/interpreter, exceção M3; pwa nada). `ui` importando valor de domain/interpreter vira `ui-value-import`; `import { type X }`, `import()`, `require`, `export * from` contam como valor (correto).
- **Sem dependência nova** (`package.json` só ganhou scripts; sem mudança no lock), **sem segredo** nos arquivos do diff. `check-sinks` varre `src/` e `public/` (inclui `sw.ts` futuro, como pede SEC-01).
- **Fixtures:** o self-test exige que cada arquivo de `violation/` seja reprovado pela regra e que `clean/` passe; as 11 regras têm as duas pastas.
- **Tentativas de contornar (arquivos temporários fora do repositório).** Reprovados corretamente: `import * as`, `import x = require`, `import()` dinâmico, `import {type X, y}`, import em várias linhas, `export * from`, `require ( )`, side-effect import, `ui -> persistence`, `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`dangerouslySetInnerHTML`, `el['innerHTML']`, `document.write`, `eval`, `globalThis.eval`, `(0,eval)`, `new Function`, `setTimeout` com string literal/template, `href={x}`, `.href = x`, `setAttribute('hr'+'ef')`, `location.assign/replace`, `window.open(x)`, `javascript:` (variações de caixa), `style=`, `.style.cssText`, `onclick="..."`, `createElement('script')`.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: `srcDoc` (grafia JSX do Preact) não é detectado. `<iframe srcDoc={x} />` passa sem violação (`HTML_NAMES` só tem `srcdoc` em minúsculas e a busca é sensível a maiúsculas). É HTML injetado de dado, exatamente o que SEC-01 proíbe; o README e a regra `html-injection` anunciam `srcdoc` como coberto. A CSP `frame-src 'none'` mitiga, mas o verificador é o controle declarado. Correção: busca sem distinção de caixa para `srcdoc`, mais fixture `violation` com `srcDoc=`. | Resolvido: commit 8ef7180; `srcDoc`/`SRCDOC` reprovam (reavaliado 2026-12-21) |
| G2 | grave: atributo JSX com espaço antes do `=` escapa de `dynamic-url-attr`. `<a href = {url}>` passa (o regex exige `href=` colado); o mesmo vale para `src = {x}`. Basta um formatador/estilo diferente para virar href montado de dado (SEC-01). Correção: aceitar `\s*=` no atributo JSX (cuidando de `==`/`=>` e de texto), mais fixture. | Resolvido: commit 8ef7180; `href = {u}` e `src` com quebra de linha antes do `=` reprovam (reavaliado) |
| G3 | grave: acesso por colchetes a atributo de URL passa. `el['href'] = url` e `el['src'] = url` não reprovam (a regra de colchetes cobre só os nomes de HTML). href montado de dado, SEC-01. Correção: estender a regra de colchetes a `URL_NAMES` e a `style`/`cssText`/`on*`, mais fixture. | Resolvido: commit 8ef7180; `el['href']`, `src`, `action`, `style`, `onclick`, `srcdoc` e `el [ 'src' ]` reprovam; `el['title']` e `className` passam (reavaliado) |
| M1 | menor: literal de regex com aspas (`/"/`, `/'/`) desliga a leitura e deixa `el.innerHTML = x` e imports na mesma linha sem detecção (confirmado com `const re=/"/; el.innerHTML = x;`). Está documentado como limitação, mas vale um tratamento simples de regex ou um aviso quando a linha tiver `/` + aspas. | — |
| M2 | menor: não cobertos (alguns documentados, outros não): spread de props (`<a {...p}/>`) e `h('a', {href: u})`/`Object.assign(el, {href})` (documentado só o `h`); `createElement(nomeVariavel)` ou `'scr'+'ipt'`; `new Worker(u)`, `importScripts(u)`, `import(u)` em arquivos fora do `sw.ts`; `setTimeout(variavel)`; `Reflect.set(el,'innerHTML',x)`; `(()=>{}).constructor('...')`; `.mts`/`.cts`/`.html` não são varridos. A CSP (T-007) é a defesa em profundidade; registrar a lista completa na seção de limites do README. | — |
| M3 | menor: `href`/`src` literais externos (`<img src="https://evil/t.png">`, `href="//x"`) passam por serem literais; SEC-04 (nenhum recurso de terceiros) fica só com a CSP e o E2E da T-007. Considerar regra `external-url-literal` ou deixar explícito no README. | — |
| M4 | menor: import de `ui` por especificador que não começa com `.` (alias `@/`, caminho absoluto `/src/domain/..`) e import com template literal (`` import x from `../domain/a` ``) não são vistos pelo `check-layers`. Hoje não há alias no `tsconfig`/`vite.config`; se um for criado, a regra precisa resolvê-lo. Pacotes de terceiros só são barrados no `domain` (documentado). | Parcial: import com template literal agora reprova (commit 7751645); alias e caminho absoluto continuam sem resolução (não há alias hoje) |
| M5 | menor: `check-layers` não verifica o "Não pode usar" do `domain` além de imports (DOM, `Date`, `Math.random`, `localStorage`, `fetch`, `indexedDB` passam em `domain/`). ARCHITECTURE seção 2 só promete imports para o script, então não bloqueia; vale uma tarefa ou regra futura (NFR-15). | — |
| M6 | menor: raiz inexistente ou vazia passa como `OK (0 arquivo(s))`; um erro de digitação em `--root` ou a remoção de `src/` deixaria o `check:static` verde. Falhar quando 0 arquivos forem verificados em `src/`. | Resolvido: commit afc8c60 (raiz vazia ou inexistente falha; `.mts`/`.cts` varridos) |
| M7 | menor: `check:static` não inclui o self-test (ele está só em `test-commands.json` e no script próprio); aceitável, mas a nota de `test-commands.json` ("Em T-001 só existem typecheck e build") ficou desatualizada. | Resolvido: commit 8530387 (nota do test-commands) |

## Segurança e privacidade
Sem dado pessoal tratado pela tarefa (scripts de build, sem rede, sem gravação). Sem segredo. Superfície nova: apenas scripts Node locais, sem dependência. O risco restante está nos graves acima (falsa sensação de cobertura de SEC-01).

## Conclusão
Reprovado por G1, G2 e G3 (correções pequenas, todas com fixture). Após resolvê-los e rodar de novo `check:static`, `check:static:selftest`, `typecheck` e `build`, uma nova passada de revisão deve aprovar; os menores podem ficar como proposta.

## Reavaliação (2026-12-21, após 4 commits de correção: 8ef7180, 7751645, afc8c60, 8530387)
- Execução real: `check:static` OK (layers e sinks, 8 arquivos, 0 violações); `check:static:selftest` OK (64 verificações em 11 regras); `typecheck` sem erros; `build` ok (11.55 kB, gzip 4.96 kB).
- Contornos refeitos: as formas de G1, G2 e G3 e variações novas (`SRCDOC`, `src` e `=` em linhas separadas, colchetes com espaço, crases, `action`, `style`, `onclick`, `srcdoc`) agora reprovam; arquivos limpos com `==`, `{href: 'a'}`, parâmetro `href`, `aria-label = {l}`, `el['title']` e `className` não geraram falso positivo. Importação de valor na `ui` continua barrada nas formas anteriores, mais template literal.
- Restam como menores (M1, M2, M3, M5 e parte de M4): limitações conhecidas, cobertas em defesa em profundidade pela CSP e pelo E2E da T-007; recomenda-se listá-las no README.
- Veredito: aprovado (nenhum grave pendente).
