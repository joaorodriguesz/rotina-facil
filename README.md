# RotinaFácil

> SaaS criado pela Micro-SaaS Engineering Factory v0.4.1 em 2026-12-20.

**Estado:** desenvolvimento iniciado (T-001). Existe só o **esqueleto**: Vite, Preact e TypeScript
compilando, com as pastas das camadas em `src/`. Não há tela, regra de negócio nem testes ainda
(o Vitest chega na T-005).

## Como rodar
Requisitos: Node 22 ou superior e npm 10 ou superior.

```
npm ci --ignore-scripts   # instala as dependências exatas do package-lock.json
npm run dev               # servidor local de desenvolvimento
npm run build             # verificação de tipos e build em dist/
npm run typecheck         # só a verificação de tipos
```

## Dependências (versões exatas, conferidas no registro npm em 2026-12-20)
| Pacote | Versão | Licença | Uso |
|---|---|---|---|
| `preact` | 11.3.0 | MIT | produção (UI) |
| `typescript` | 7.1.2 | Apache-2.0 | desenvolvimento |
| `vite` | 8.4.4 | MIT | desenvolvimento |

O `.npmrc` usa `ignore-scripts=true` e `save-exact=true`. Nenhuma outra dependência foi aprovada nesta etapa.

## Documentação
- [Contexto do projeto](PROJECT_CONTEXT.md)
- [Product Brief](docs/discovery/PRODUCT_BRIEF.md) · [PRD](docs/discovery/PRD.md) · [Roadmap](docs/discovery/PRODUCT_ROADMAP.md)
- [Arquitetura](docs/architecture/ARCHITECTURE.md) · [ADRs](docs/architecture/adr/README.md)
- [Readiness Gate](docs/readiness/README.md)
- [Changelog](CHANGELOG.md)

Este README é atualizado conforme o produto evolui. Ele nunca deve anunciar funcionalidade que
ainda não existe.
