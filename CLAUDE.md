# RotinaFácil — instruções para o Claude Code

Este é o repositório oficial do SaaS **RotinaFácil** (`rotina-facil`), criado pela
Micro-SaaS Engineering Factory v0.4.1 em 2026-12-20.
Idioma de trabalho: **português (pt-BR)**. Nomes de arquivos, comandos e código em inglês.

## Regras herdadas da Factory (não podem ser sobrescritas)
@governance/ABSOLUTE_RULES.md
@governance/AUTONOMY_AND_APPROVALS.md

Nenhum documento deste produto pode alterar, relaxar ou contradizer essas regras. Para mudá-las,
proponha a mudança na Factory: não edite `governance/` aqui.

## Estado do produto
O estado oficial está em `.factory/product.json`: estágio, resultado do Readiness Gate e
aprovações humanas. **Leia esse arquivo antes de qualquer trabalho.**

| Estágio | O que é permitido |
|---|---|
| `discovery` | Documentos de produto, requisitos, UX, arquitetura, segurança e infraestrutura |
| `readiness` | Avaliar o gate em `docs/readiness/readiness.json` e corrigir pendências |
| `planning` | Gate aprovado por humano: criar e revisar o plano em `docs/planning/` |
| `development` | Plano aprovado por humano: implementar por tarefa, em branch, com PR |

**Desenvolvimento funcional** (código de backend, frontend, banco, CI/CD ou infraestrutura) só é
permitido no estágio `development`, com as aprovações `readiness-gate` e `execution-plan`
registradas em `.factory/product.json`. Protótipos isolados, só a pedido explícito, ficam em
`prototype/` e nunca viram produto sem passar pelo gate.

## Onde está cada coisa
| Preciso de… | Arquivo |
|---|---|
| Contexto para assumir o projeto | `PROJECT_CONTEXT.md` (nunca confie só nele: confira código, docs, ADRs e Git) |
| Produto e negócio | `docs/discovery/` |
| Requisitos e regras | `docs/requirements/` |
| Arquitetura e ADRs | `docs/architecture/` |
| Banco e APIs | `docs/data/`, `docs/api/` |
| Segurança e LGPD | `docs/security/` |
| Testes | `docs/quality/` |
| Infraestrutura e ambientes | `docs/infrastructure/` |
| Readiness Gate | `docs/readiness/` |
| Plano, backlog e riscos | `docs/planning/` |
| Integrações e MCPs | `docs/integrations/MCP_INTEGRATIONS.md` |

## Agentes
Um por departamento, em `.claude/agents/`, copiados da Factory v0.4.1. Delegue o
trabalho do departamento passando o caminho exato do documento e as restrições do estágio atual.

## Como trabalhar aqui
1. **Verifique antes de afirmar.** Separe fato, hipótese e desconhecido em todo documento.
2. **Git:** trunk-based, branches `feature/`, `fix/`, `docs/`, `chore/`; Conventional Commits.
3. **Toda entrega** atualiza `CHANGELOG.md` (Keep a Changelog) e usa o template de PR.
4. **Antes de remover a marca de modelo** (`<!-- factory:template ... -->`) de um documento,
   ele precisa ter conteúdo real. O gate só aceita como evidência documentos sem essa marca.
5. **Nunca** grave secrets em arquivos versionados. Use `.env` (ignorado) a partir de `.env.example`.
6. **Diagramas em draw.io** (`docs/<área>/diagrams/*.drawio`, XML sem compressão), não Mermaid.
   Mockups de tela são HTML estático em `docs/ux/mockups/`, só para validação.
7. **Abra a sessão na raiz deste repositório.** As proteções de `.claude/settings.json`
   (`.env`, `governance/` e `.factory/`) são relativas à raiz. Não altere `.factory/product.json`
   por shell: o estado só muda pelos scripts da Factory.
