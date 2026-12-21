Veredito: aprovado

# Revisão T-009 (CI e Dependabot) — security-privacy (revisor; dono: devops-platform)

Escopo: `git diff main...HEAD` (ci.yml, dependabot.yml, playwright.config.ts, README, CHANGELOG, backlog) contra o critério de T-009, ADR-0003 e SEC-18..23.

## Verificado
- **Permissões e gatilhos:** `permissions: contents: read` no topo, sem `permissions` ampliada em job. Nenhum `secrets:`, `pull_request_target` nem `workflow_run`. Gatilhos `pull_request` e `push` na `main` (sem segredos expostos a PR de fork).
- **SHAs (Fato, conferido nesta revisão com `gh api repos/.../git/ref/tags/TAG`, 2026-12-21):** `actions/checkout` v7.0.1 = `3d3c42e5aac5ba805825da76410c181273ba90b1` (type commit) e `actions/setup-node` v7.2.0 = `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` (type commit). Ambos coincidem com o workflow.
- **Credenciais:** `persist-credentials: false` no checkout. `npm ci --ignore-scripts` presente.
- **Injeção de shell:** nenhum `${{ ... }}` em `run:`; as únicas expressões (`github.ref`) estão em `concurrency.group`, sem risco de execução.
- **Passos x package.json:** `typecheck`, `test:unit`, `test:unit-node`, `check:static` (inclui check-icons), `build`, `test:e2e`, `check:size` existem. `check:size` com `continue-on-error` é informativo, como em ADR-0003.
- **YAML:** lido por inteiro; indentação e chaves coerentes, sem erro visível (sem actionlint: leitura revisada, como o critério permite).
- **Playwright:** `PW_CHANNEL` lido por `globalThis` (sem @types/node), padrão `msedge`; nenhum download de navegador. Hipótese não verificada: o `ubuntu-latest` traz o Chrome estável (nunca rodou no GitHub).
- **Dependabot:** `version: 2`, `directory: /`, `groups.*.update-types: [minor, patch]` confirmados na documentação oficial (docs.github.com, referência de opções, lida hoje). `open-pull-requests-limit` não apareceu na parte lida da página (truncada): **não verificado** nesta revisão, é opção conhecida mas sem confirmação. Gratuidade permanece **hipótese**, descrita como tal no arquivo, README e CHANGELOG.
- **Comandos rodados no branch:** `typecheck` OK; `check:static` OK (layers, sinks, icons 18/0 violações, trace OK com 46 pendentes já registradas); `build` OK; `test:e2e` 1 teste passou (Edge local, padrão). `npm audit --audit-level=high` e `npm audit --omit=dev --audit-level=high`: 0 vulnerabilidades.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: o CI roda `npm audit --audit-level=high` completo (inclui devDependencies) e bloqueante, enquanto ADR-0003, SEC-20 e INFRASTRUCTURE_PLAN dizem `--omit=dev` bloqueante e o completo informativo. Recomendação: seguir a ADR (SEC-20): passo bloqueante `npm audit --omit=dev --audit-level=high` e passo extra `npm audit --audit-level=high` com `continue-on-error: true`. Motivo: alerta em ferramenta de build (vite, vitest) bloquearia PR sem risco ao usuário final (produção só tem Preact); o completo continua visível. Hoje o resultado é o mesmo (0 vulnerabilidades), por isso não é grave; o README/CHANGELOG não registram a divergência. | — |
| M2 | menor: ARCHITECTURE/INFRASTRUCTURE_PLAN descrevem `ci.yml` em `push` fora da `main` e a busca por `pull_request_target`/`uses:` sem SHA dentro de `check:static` (SEC-21). O workflow roda em PR e push na `main`, e `check:static` não tem essa busca. Fora do critério de T-009; registrar como pendência de tarefa futura. | — |
| M3 | menor: SEC-19 pede validar no primeiro CI se `--ignore-scripts` quebra binários (esbuild/Playwright). Localmente passa com `.npmrc` equivalente; a confirmação real depende da primeira execução no GitHub (não feita; T-011). Manter a nota "nunca executado". | — |
| M4 | menor: `PW_CHANNEL=chrome` sem validação de valor; aceitável (config de teste), e Chrome no runner é hipótese até o primeiro CI. | — |

Sem achados graves. Segredos, dados pessoais e regras de negócio: nenhum tocado; nada foi ligado no GitHub.

## Tabela de resolução
| Grave | Estado |
|---|---|
| (nenhum) | n/a |
