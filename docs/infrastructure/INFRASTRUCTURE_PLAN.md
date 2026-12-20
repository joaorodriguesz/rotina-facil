<!-- factory:template — apague esta linha quando o documento tiver conteúdo real e revisado -->
# Plano de infraestrutura e DevOps — RotinaFácil

> Departamentos: `network-infrastructure`, `devops-platform` e `sre-operations` · Criado em 2026-12-20
> Planejar não é provisionar. Criar VPS, DNS, firewall ou qualquer recurso com custo exige aprovação explícita.

## Ambientes
| Ambiente | Onde roda | Dados | Quem acessa | Promoção |
|---|---|---|---|---|
| Local | Docker Compose | Fictícios | Dev | — |
| Staging | | Fictícios | | |
| Produção | | Reais | | aprovação humana |

## Rede e exposição
_Somente 80/443 públicos; banco nunca exposto; SSH só por chave. Recursos do provedor só depois de confirmados na documentação oficial._

## CI/CD
_Pipeline planejado. Ele é criado junto com o primeiro código, não antes._

## Observabilidade, backup e recuperação

## Custos mensais estimados
Ver `docs/planning/COST_ESTIMATION.md`.
