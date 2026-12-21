# T-006 — Revisão de segurança e privacidade (security-privacy)

Veredito: aprovado

Revisor: security-privacy (não é o dono; dono = qa-testing). Data: 2026-12-21. Branch `task/t-006-cobertura-de-linhas-do-nucleo-para-o-por`, `git diff main...HEAD`.

## O que foi verificado
- **Dependência única:** `package.json` ganha só `@vitest/coverage-v8` 5.1.2 (exata, igual ao Vitest) em devDependencies e o script `test:coverage`. Sem outro provedor.
- **Lockfile:** 12 entradas novas (o provedor e 11 transitivas): @babel/helper-string-parser 7.29.20, @babel/helper-validator-identifier 7.29.20, @babel/parser 7.29.21, @babel/types 7.29.20, @bcoe/v8-coverage 1.0.2, @vitest/istanbul-lib-coverage 2.2.0, @vitest/istanbul-lib-report 2.2.0, ast-v8-to-istanbul 1.1.1, js-tokens 10.0.3, magicast 0.5.5, tinyrainbow 3.2.1. Campo `license` de todas: MIT. Nenhuma copyleft. `hasInstallScript`: zero ocorrências no diff. Todas resolvem em registry.npmjs.org. Única linha removida do lock: um `engines.node` (`>=22`) já ajustado por T-005; sem pacote removido.
- **`.npmrc`:** sem diferença para a `main` (`ignore-scripts=true`, `save-exact=true`).
- **Escopo da medição:** `vitest.config.ts` inclui só `src/domain`, `src/interpreter` e `src/persistence`; UI, app, pwa e platform ficam fora. Sem `thresholds`: o comando não falha por limite (G7 é alvo, registro).
- **Suíte `coverage`:** em `test-commands.json` com `required: false`; o comando existe e roda.
- **Número declarado:** `npm run test:coverage` real: 92,63% de linhas (88/95), 92,1% de instruções, 90,29% de ramos. Bate com o declarado. A pasta `coverage/` está no `.gitignore` e não apareceu no `git status`.
- **Execução (nesta sessão):** `npm ci --ignore-scripts` ok; `npm audit`: 0 vulnerabilidades; `typecheck`, `build`, `test:unit` (86 testes verdes), `check:static` (check-trace OK, 46 pendentes), `check:static:selftest` (76 verificações em 17 regras), `check:ux` (24 frases) e `test:coverage` passaram.
- **Segredos e dados pessoais:** nenhum segredo, e-mail ou dado pessoal no diff; o relatório de cobertura não grava dados do usuário.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: os 92,63% vêm só de `domain/time` (calendar, grid, week). `interpreter` e `persistence` ainda estão vazios, e `type-catalog.ts` aparece com 0%, porque é testado só por `node --test`. O número é verdadeiro, mas não representa o núcleo inteiro. O README já avisa o limite do `type-catalog`; falta avisar que o valor cobre só o que existe hoje. T-088 deve remedir. | — |
| M2 | menor: o critério de T-006 cita "proposta" como medida; o README já diz "a proposta entra quando viver nesses diretórios" e o config comenta o mesmo, sem prometer o que não existe. Ok, mas confirmar o glob quando a proposta ganhar diretório. | — |
| M3 | menor: `test-commands.json` na nota perdeu uma vírgula ("unit-node (node --test) trace"). Só texto. | — |
| M4 | menor: a CI futura (T-009) deve rodar `npm ci --ignore-scripts` e o audit já existe; manter a versão do provedor sempre igual à do Vitest (par exato). | — |

Sem achados graves. As quatro observações menores não bloqueiam a entrega. Os testes unitários e a cobertura rodaram só em ambiente de desenvolvimento; nada disso vai para o pacote publicado.
