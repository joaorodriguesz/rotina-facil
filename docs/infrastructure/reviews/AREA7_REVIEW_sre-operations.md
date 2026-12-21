# Revisão da Área 7 — sre-operations

> Data: 2026-12-20 · Escopo: `docs/infrastructure/INFRASTRUCTURE_PLAN.md`, `docs/infrastructure/deploy.json`, `docs/quality/TEST_STRATEGY.md`. Referências lidas: `AREA_HANDOFF.md`, `USER_DECISIONS.md` (D-24, D-30, D-46, D-50..D-57), `ARCHITECTURE.md` 13, `SECURITY_REQUIREMENTS.md`, `scripts/lib/saas-deploy.mjs` e `documentation/commands/saas-deploy.md` da Factory.
> Só leitura: nada foi editado, executado ou criado fora deste arquivo. Nenhuma afirmação abaixo sobre o Pages, o GitHub ou aparelhos foi verificada em campo; onde digo "hipótese", é por isso.

## Checklist (resultado)
| Item | Resultado |
|---|---|
| Viabilidade de deploy/rollback no Pages | Parcial: G1, G2, M3 |
| Ações restritas sinalizadas | Parcial: G3, M1 |
| Consistência plano x deploy.json x arquitetura | Boa, com M4, M5, M8 |
| Formato de `deploy.json` aceito pela Factory | OK (ver nota) |
| Matriz RF -> teste completa | RF-01..RF-29 todos presentes (confere com o PRD); lacunas de E2E em M6 |
| Portões realistas | Parcial: G1 (V8/V9), M7 |
| V1-V9 em aparelho | Roteiros bons; dependência circular em G1 |
| Nada afirmado sem verificação | OK; os rótulos Fato/Hipótese são honestos (M2) |
| IDs de decisão sem colisão | OK: D-54..D-57 são únicos e só aparecem nestes documentos e no handoff (M9, citações incompletas) |

Nota sobre `deploy.json`: conferido contra `saas-deploy.mjs`. Com `configured: false` o script devolve `not-configured` (exit 2) e **não valida o resto**, então o formato só será realmente testado quando virar `true`. Lido à mão contra as regras do script, passaria: `target.kind: "other"` é aceito, `provider` preenchido, `environments.production` presente, sem staging (portanto sem exigência de `onDemand`), `artifacts[0].build` é lista, `secrets` vazio, `healthcheck.path` começa com `/`, `rollback.steps` tem mais de 20 caracteres. `expectStatus` e `note` são ignorados pelo script (inofensivos).

## Problemas graves

**G1. Dependência circular entre "ensaio/verificação" e "primeiro deploy".**
O checklist do primeiro deploy (plano) e a "Saída (primeiro deploy)" (TEST_STRATEGY 8) exigem, **antes** do "sim" do primeiro deploy: rollback ensaiado (duas versões de teste, uma revertida), V8 (publicar v2 e atualizar) e V9 (`Cache-Control` do `sw.js`, minutos de Actions, ambiente restrito, republicar commit antigo). V1-V3 no iPhone também exigem um HTTPS acessível (o plano diz que HTTPS só existe em localhost até D-07). Tudo isso só se faz **publicando no Pages**, que é o próprio primeiro deploy (ação restrita, mesma origem pública e compartilhada). D-55 diz "primeiro deploy valendo" depois do ensaio, mas o plano não define o ensaio como um deploy separado, com seu "sim", registro de aprovação e limite (qual conteúdo vai ao ar, quanto tempo, como retirar). Como está escrito, o checklist nunca fecha.
Correção: definir uma etapa explícita "deploy de ensaio" (ação restrita própria: alvo, aprovador, riscos, rollback), com o pacote real em versões marcadas como teste, e mover V1-V3, V8, V9 e o ensaio de rollback para depois dela e antes do "valendo". Ajustar `deploy.json` (hoje `configured` só vira `true` com "script de build existente", mas o `check` também exige tarefas Concluídas, testes no commit atual e árvore limpa) e a ordem do checklist.

**G2. Rollback por revert não considera a migração de esquema (NEWER_SCHEMA).**
Plano e `deploy.json` descrevem rollback como PR de reversão e republicação, e o item 3 diz que a "cópia de segurança e o despejo bruto cobrem bug de migração". Mas: (a) D-50 (proposta) apaga a cópia após migração verificada, então ela não cobre o caso "migrou com sucesso e a versão é ruim"; (b) ARCHITECTURE 8 e DATA_MODEL recusam banco de versão **maior** que o código (`NEWER_SCHEMA`). Logo, depois que um aparelho migrou para v2, reverter o código para v1 deixa o aparelho **sem conseguir abrir os dados** (só recuperação/apagar). O rollback de qualquer release que mude o esquema é na prática "corrigir para a frente". Isso não aparece no plano, no `rollback.steps` nem no ensaio.
Correção: declarar que releases com mudança de `schemaVersion` não têm rollback por revert; exigir antes delas a exportação da pessoa, corrigir por nova versão (roll-forward) e incluir no ensaio de D-55 o caso "revert após migração" (ou registrar a limitação). Reavaliar D-50 sob esse ângulo.

**G3. Ativar o GitHub Pages não está na lista de ações restritas.**
A tabela "Proteção do repositório e secrets" cobre repositório, `main`, ambiente `github-pages`, secret scanning e 2FA, mas não **ativar o Pages** (fonte "GitHub Actions"), que é o ato que publica o app e expõe a origem compartilhada, nem ajustes de Actions do repositório (permissão padrão do token somente leitura, exigir SHA nas ações). D-24 autoriza configurar "o que for necessário", mas o plano manda registrar ação, alvo, aprovador, riscos e rollback para cada ação, e esta falta. O rollback "tirar o Pages do ar" existe, mas sem a ação de ativação correspondente.
Correção: acrescentar as linhas à tabela, com propósito e rollback, e ligá-las ao "deploy de ensaio" de G1.

## Problemas menores

**M1.** A criação do repositório aparece como item do checklist do primeiro deploy, mas o checklist também exige "varredura local antes do primeiro push" e `/saas-deploy check` limpo (que exige repositório Git local, não o remoto). Separar o que precede o **push** (repositório remoto, varredura) do que precede o **deploy**.

**M2.** "Um único artefato, promovido do build testado para produção sem recompilar" vale no `pages.yml` (build e deploy no mesmo run). Já o `ci.yml` em PR gera outro build; o testado no PR não é byte a byte o publicado na `main` (merge pode mudar). Dizer isso ou aceitar que o pacote testado é o do job `build` do `pages.yml`. Também: reexecutar um run antigo depende de o artefato ainda existir (retenção; não verificado) e de `pages.yml` não ter `workflow_dispatch` hoje; considerar `workflow_dispatch` como segundo caminho de republicação e testar no ensaio.

**M3.** Não há tempo-alvo de recuperação de publicação ruim. O revert passa por PR + build completo com E2E (duração desconhecida) e, sem toque do usuário, o SW não atualiza (RN-74). Registrar como hipótese a medir no ensaio (tempo do revert até o ar) e que o `pages.yml` falhado deixa a versão anterior no ar.

**M4.** `deploy.json`: `artifacts[0].build` é só `npm run build`; o plano exige `npm ci --ignore-scripts` antes e o `.npmrc`. Documentar que a instalação é etapa do workflow, não do `build` (o script da Factory só confere a lista). Também `healthcheck.note` fala em "service worker registrar", o que nenhum script checa; deixar como passo manual no checklist (já está no plano, item 3 do Deploy).

**M5.** Plano usa "hipótese" para a URL e o subcaminho; coerente. Mas a aprovação da pessoa para `base: './'` e o `scope` do SW sob `/rotina-facil/` dependem do nome do repositório: se o nome mudar, o healthcheck e o manifesto quebram. Registrar a dependência no `deploy.json` (`note`) ou fixar o nome por decisão.

**M6.** Matriz RF -> teste: todos os RFs têm linha, mas RF-16 (editar/remover, telas 10/11), RF-17 (desfazer), RF-21 e RF-28 (configurações) só têm N1/N4/N7, sem fluxo E2E em E-01..E-10, embora sejam Must/Should com risco de perda de dados (RF-16). Acrescentar um E-11 (editar/remover e desfazer, com "todas"/"só esta ocorrência") ou justificar. As linhas de RF-12 e RF-18 dependem de D-49/D-50 pendentes: marcado, mas a matriz não diz qual caso fica "a confirmar".

**M7.** Portões: G1 cita "lint", mas não há ferramenta de lint nas decisões (D-42) nem suíte `lint` em `test-commands.json` previsto; ou tirar o lint ou aprovar a dependência. G6 (rastreabilidade) e a checagem de `pull_request_target`/`uses:` sem SHA/`.npmrc` (SEC-18..23, seção 7) são "bloqueantes" mas não pertencem a nenhum comando previsto da seção 11 (`static` lista camadas, sinks, ícones, dependências, CSP); incluir no `check:static` ou nomear o script. O `ci.yml` do plano também não lista essas verificações. Realista fora isso: G7/G9/G10 informativos e sem cobrir UI são coerentes com D-56.

**M8.** TEST_STRATEGY 11 diz que `/saas-test` roda no local e "o CI repete as mesmas suítes"; mas o N5/E2E exige browsers do Playwright (download, "sim" de D-42) e o `e2e` é suíte obrigatória: o `/saas-test` na máquina da pessoa falha por ambiente se os browsers não estiverem instalados. Registrar o pré-requisito e que a falha por ambiente é relatada como tal, não como defeito.

**M9.** Decisões: não há colisão de ID (D-54..D-57 únicos). Porém o plano e o handoff (linha de infra) listam como pendentes só D-54/D-55; D-56 (portões) e D-57 (aparelhos) aparecem apenas na seção de testes e o checklist do primeiro deploy cita V1-V9 sem referir D-57. Referenciar D-56 e D-57 no checklist e em "Pendências".

**M10.** Ensaio de rollback e V1-V9 em Pages real escrevem service worker e IndexedDB na origem `joaorodriguesz.github.io` do aparelho da pessoa. Orientar a usar um perfil/navegador separado para o ensaio e apagar os dados do site depois, para não misturar com dados reais (V3 e V8 usam "uso real").

**M11.** Observabilidade/SLO: sem SLO e sem alerta, coerente com uso pessoal, e foi dito. Só falta dizer quem recebe a falha do workflow (e-mail da conta, hipótese) e que, sem alerta, a falha do `pages.yml` fica no ar silenciosa se a notificação estiver desligada; incluir "conferir o e-mail de falha do Actions" no checklist.

## Tabela dos graves
| ID | Status | Resumo |
|---|---|---|
| G1 | Resolvido | Plano: nova seção "Deploy de ensaio" (alvo, conteúdo, limites, riscos, aprovação, saída; D-62 pendente) e checklist em 3 fases (push, ensaio, valendo) com ensaio de rollback, V1-V3, V8, V9 dentro do ensaio; `configured` só vira true após a fase 2; TEST_STRATEGY 8 e 9 reordenados |
| G2 | Resolvido | Plano (Rollback 3): sem rollback por revert após mudança de `schemaVersion`, procedimento "corrigir para a frente" com exportação prévia, tempo-alvo marcado como hipótese; caso entra no ensaio; `deploy.json` avisa; D-63 pendente (reavalia D-50) |
| G3 | Resolvido | Tabela de ações restritas ganhou "ativar o Pages", "permissões de Actions" e "permissões do ambiente github-pages", cada uma com propósito, rollback e confirmação na hora; ligadas ao deploy de ensaio |

Menores tratados: M1 (checklist por fases), M2, M3, M4, M5, M6 (E-11, E-12 e linha "a confirmar" na matriz), M7 (lint fora do plano; G6 com `check:trace`; verificações de workflow em `check:static` e `ci.yml`), M8, M9 (D-56/D-57 citados), M10, M11. Em aberto: M8/M2 dependem de medição no ensaio.
