# Product & Architecture Readiness Gate — RotinaFácil

O gate decide se o produto pode passar para o planejamento de execução (seção 9 do prompt mestre).

## Como funciona
1. Os agentes avaliam cada área em `readiness.json`. Para cada área, registram o estado, os
   documentos de evidência, notas e bloqueadores.
2. A Factory recalcula tudo com o script do gate. Ele produz
   `PRODUCT_ARCHITECTURE_READINESS_REPORT.md` e atualiza `.factory/product.json`.
3. O gate só passa quando todas estas condições valem:
   - score ≥ 90%;
   - áreas críticas (requisitos, arquitetura, segurança e privacidade) em **Validado**;
   - todas as outras áreas em **Definido** ou acima;
   - nenhum bloqueador crítico;
   - evidência de pagamentos, quando o produto envolve pagamentos.
4. Passar tecnicamente não basta. Uma **pessoa** precisa aprovar produto e arquitetura, e essa
   aprovação fica registrada em `.factory/product.json`.

## Estados por área
| Estado (`status`) | Rótulo | Peso no score |
|---|---|---|
| `not-started` | Não iniciado | 0 |
| `in-analysis` | Em análise | 0,2 |
| `partially-defined` | Parcialmente definido | 0,5 |
| `defined` | Definido | 0,8 |
| `validated` | Validado | 1,0 |
| `blocked` | Bloqueado | 0 |

Documento existente não significa área validada. O script rebaixa para "Em análise" toda área cuja
evidência não exista ou ainda tenha a marca de modelo.

## Bloqueadores
Cada área pode listar bloqueadores em `blockers`, no formato
`{ "id": "B-01", "description": "...", "severity": "critical" | "major" | "minor" }`.
Um bloqueador `critical` reprova o gate, qualquer que seja o score.
