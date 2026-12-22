Veredito: aprovado

# Revisão T-011: proteção da `main` (security-privacy)

> Data: 2026-12-22. Branch `task/t-011-pessoa-proteger-a-main-inclusive-adminis`, commit `7a8ec27`. Dono da tarefa: `devops-platform`.
> Somente leitura (`gh api` com GET, `git`). Nenhuma configuração alterada; sem commit, push ou merge. Este arquivo é a única escrita.

## Verificado
| Item (backlog, SEC-22, SEC-25, D-30) | Estado lido | Resultado |
|---|---|---|
| `main` exige PR | `required_approving_review_count: 0` | Atende (D-30) |
| Vale para administradores | `enforce_admins: true` | Atende |
| Force push e exclusão da `main` | `false` e `false` | Atende |
| Secret scanning e push protection | `enabled` e `enabled` | Atende (SEC-25) |
| `GITHUB_TOKEN` | `default_workflow_permissions: read`; Actions não aprova PR | Atende |
| Outros caminhos de escrita | 1 colaborador (o dono); 0 deploy keys, webhooks, secrets e environments; 0 rulesets | Sem achado |
| Pages | `has_pages: false` | Confere com o registro |
| Check `build` obrigatório (SEC-22) | ausente | Pendente, ver M1 |

O registro `docs/infrastructure/REPOSITORY_PROTECTION_T-011.md` confere com as leituras. Não houve teste de recusa de push direto, force push ou exclusão (o registro declara isso). O estado anterior à aplicação e o "sim" de João não são verificáveis por leitura; constam como relatados. A tarefa não trata dados pessoais.

**Rollback:** `gh api -X DELETE repos/joaorodriguesz/rotina-facil/branches/main/protection` é o endpoint correto e remove toda a proteção (não foi executado). Secret scanning, push protection e token não mudaram, então não há o que reverter neles. Ver M2.

**Check `build` ausente:** não é grave agora. O `main` remoto (`3e50869`) tem só documentação, não há workflow no remoto, houve 0 execuções de Actions e o Pages está desligado. O critério de aceite da T-011 não exige o check, e a pendência está registrada. Passa a ser grave se algum PR com código for mesclado, ou algo for publicado por `pages.yml`, sem o check obrigatório.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: check `build` ainda não é obrigatório (SEC-22). Ligar com "sim" na hora depois da primeira execução verde no PR que envia o código e antes de mesclá-lo, vinculado ao app GitHub Actions. | — |
| M2 | menor: o rollback não traz o comando para reaplicar a proteção (PUT com o corpo usado) nem a alternativa parcial (ex.: só `enforce_admins`). Anotar os dois. | — |
| M3 | menor: o `main` local (`ab8d570`) está à frente do remoto e o push direto será recusado; o envio deve ser por branch e PR, com nova varredura de segredos dos commits posteriores à da T-010 (SEC-25). O registro não diz isso. | — |
| M4 | menor: a seção "Riscos" não diz quais foram aceitos por quem aprovou (AUTONOMY pede "riscos aceitos"). | — |
| M5 | menor: alertas de vulnerabilidade e Dependabot security updates estão desligados. SEC-20 prevê Dependabot ligado; o critério da T-011 não inclui. Tratar com "sim" próprio antes do primeiro deploy. | — |
| M6 | menor: Actions permite qualquer ação (`allowed_actions: all`, `sha_pinning_required: false`). O `ci.yml` local já fixa SHAs; avaliar exigir SHA no repositório. | — |
| M7 | menor: o comentário em `.github/workflows/ci.yml` atribui o check obrigatório à T-011, e o registro e `TASK_DEPENDENCIES.md` ao passo manual da T-009. Alinhar. | — |
