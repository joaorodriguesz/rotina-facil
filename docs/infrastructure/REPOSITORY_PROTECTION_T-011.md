# T-011: proteção do repositório remoto

## Ação restrita

| Campo | Registro |
|---|---|
| Ação | Proteger a `main`; conferir secret scanning, push protection e permissões do `GITHUB_TOKEN` |
| Alvo | `github.com/joaorodriguesz/rotina-facil`, branch `main` (repositório público) |
| Quem aprovou | João, "Sim" no chat |
| Data | 2026-12-22 |
| Proposta aprovada | Varrer, enviar o código e publicar no Pages, incluindo proteger a `main` antes e testar com página vazia |
| Quem executou | O orquestrador aplicou a proteção; o agente `devops-platform` só conferiu, por leitura |

A aprovação está registrada conforme repassada pelo orquestrador. Este documento registra só a
T-011: o envio do código e a publicação no Pages não foram feitos nem conferidos aqui.

## Estado lido

Leitura em 2026-12-22, 12:36 (-03:00), com `gh api` (somente GET):

- `repos/joaorodriguesz/rotina-facil`
- `repos/joaorodriguesz/rotina-facil/branches/main/protection`
- `repos/joaorodriguesz/rotina-facil/actions/permissions/workflow`
- `repos/joaorodriguesz/rotina-facil/rulesets`

| Configuração | Estado lido | Origem |
|---|---|---|
| Visibilidade e branch padrão | público; `main` | já existia |
| PR obrigatório para a `main` | sim, `required_approving_review_count: 0` | aplicado na T-011 |
| Vale para administradores (`enforce_admins`) | ligado | aplicado na T-011 |
| Force push (`allow_force_pushes`) | não permitido | aplicado na T-011 |
| Exclusão da `main` (`allow_deletions`) | não permitida | aplicado na T-011 |
| Secret scanning | ligado | já estava ligado |
| Push protection | ligada | já estava ligada |
| Permissão padrão do `GITHUB_TOKEN` | `read` | já era somente leitura |
| Actions pode aprovar PR | não | lido |
| Check de status obrigatório | **não configurado** | ver "Pendências" |
| Commits assinados, histórico linear, resolução de conversas | desligados | fora do critério da T-011 |
| Rulesets | nenhum | lido |
| Pages (`has_pages`) | `false` | lido |
| Dependabot security updates; padrões não ligados a provedor; validação de segredos | desligados | fora do critério da T-011 |

A leitura mostra a configuração. Não foi feito teste de push direto, force push nem exclusão
para ver a recusa.

## Pendências

- **Check `build` obrigatório (SEC-22):** ainda não está na proteção. É o passo manual da T-009,
  depois da T-011, com "sim" na hora. Até lá, o GitHub não impede mesclar um PR sem testes verdes;
  testes e revisão antes do merge (D-30) dependem do processo.

## Riscos

- **0 aprovações:** há um só mantenedor e o autor não aprova o próprio PR. O GitHub não exige
  revisão; a revisão por outro agente é convenção do processo (R-16).
- Quem é administrador ainda pode alterar ou remover a proteção.
- Secret scanning e push protection cobrem padrões reconhecidos, não todo tipo de segredo nem
  dado pessoal (R-09).

## Rollback

Remover a proteção da `main` (**não executado**; é ação restrita e pede novo "sim" na hora):

```sh
gh api -X DELETE repos/joaorodriguesz/rotina-facil/branches/main/protection
```

Secret scanning, push protection e a permissão do `GITHUB_TOKEN` não mudaram nesta tarefa, então
não há o que reverter neles.
