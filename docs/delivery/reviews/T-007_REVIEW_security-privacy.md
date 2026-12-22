Veredito: aprovado

# Revisão T-007 — security-privacy (dono: engineering)

Escopo: `git diff main...HEAD` da branch `task/t-007-script-de-build-com-csp-por-meta-unico-d` contra o critério de T-007, ARCHITECTURE seção 10, SEC-01..05 e SEC-30. Nada foi editado no código; as mutações foram feitas numa cópia temporária fora do repositório.

## Verificado
- CSP: `scripts/lib/csp.mjs` tem as 11 diretivas da ARCHITECTURE/SEC-02, na mesma ordem e com os mesmos valores (default, script, style, img, connect, worker, manifest = 'self'; frame, object, base-uri, form-action = 'none'), mais `referrer no-referrer`. Sem `unsafe-*`. `frame-ancestors`, `report-uri` e `sandbox` NÃO estão na meta (correto: seriam ignorados em `<meta>`). `dist/index.html` real confere: CSP e referrer são os dois primeiros filhos do `<head>`; uma única CSP; script com `src="./assets/..."` (base './', sem script inline).
- Único dono: `injectCsp` recusa HTML que já tenha CSP; `index.html` de desenvolvimento não tem CSP (teste cobre); só `scripts/build.mjs` injeta. `vite.config.ts` mantém `base './'`.
- E2E de fumaça (Edge instalado, 360 px): passou; lista 2 requisições, ambas de mesma origem; sem cookie. Mutando uma cópia fora do repo, o E2E FALHOU em todos os casos: `fetch` externo, `<script>` externo dinâmico, `style` inline, `<link>` CSS externo no HTML (todos por `securitypolicyviolation`) e `document.cookie` (por cookie). Ou seja, não é verde falso.
- Dependências: só `@playwright/test`, `playwright`, `playwright-core`, todas 1.66.1 exatas, Apache-2.0, sem `hasInstallScript`, sem `fsevents` novo. `playwright install` não aparece em scripts nem CI (não há `.github` ainda); config usa `channel: 'msedge'`, nada é baixado. `.npmrc` intacto (`ignore-scripts=true`, `save-exact=true`).
- `check-size` informativo (sempre sai 0, inclusive sem dist). `test-commands.json` coerente: `e2e` obrigatória, `check-size` não obrigatória. README descreve só o que existe (e declara que sem o Edge o E2E falha por ambiente).
- Comandos reais: `npm ci --ignore-scripts` ok (54 pacotes); `npm audit` 0 vulnerabilidades; typecheck ok; build ok ("CSP injetada em dist\index.html"); test:unit 86/86; test:unit-node 19/19 (inclui build real); test:e2e 1 passed; check:size 12193 B bruto, 5318 B gzip (5,19 KB, dentro de 500 KB); check:static OK (layers, sinks, icons, trace; trace avisa 46 RN pendentes, esperado); check:static:selftest OK (76 verificações); check:ux OK (24 frases).
- Dados pessoais: nenhum dado novo; sem cookie, telemetria ou recurso de terceiros em runtime (SEC-04, SEC-30).

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: o teste de build só confere `Content-Security-Policy` por `firstHeadChild === CSP_META`; o E2E só confere `contains default-src 'self'`. Nada compara a CSP do `dist` com o texto literal de SEC-02/ARCHITECTURE (a fonte é o próprio `csp.mjs`), então uma edição acidental do `csp.mjs` passaria. Sugestão: teste com a string literal da arquitetura. | — |
| M2 | menor: a meta de CSP vem antes de `<meta charset>`; hoje fica abaixo de 1024 bytes, mas se a CSP crescer o charset pode sair da janela de detecção. Registrar em T-063/T-064 ao ampliar a política. | — |
| M3 | menor: a fumaça só carrega `/`; SEC-03 (24 telas) e SEC-05 (iframe) ficam para T-030 e telas seguintes. O app ainda não tem UI, então "sem violação" hoje é fraco; correto para o escopo. `npm run test:e2e` exige `build` antes (documentado) e o `webServer` usa `npm run preview` sem checar o dist. | — |
| M4 | menor: o E2E depende do Edge instalado (`channel: 'msedge'`); no CI (T-009) o runner precisa de navegador, o que exigirá decisão e "sim" para instalar. | — |

Nenhum achado grave.

## Resolução
Sem graves; M1..M4 são sugestões e não bloqueiam a entrega. Veredito: aprovado.
