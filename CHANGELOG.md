# Changelog

Todas as mudanças relevantes deste produto são registradas aqui.
Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versionamento:
[SemVer](https://semver.org/lang/pt-BR/).

## [Unreleased]

### Adicionado
- Estrutura inicial de documentação gerada pela Micro-SaaS Engineering Factory v0.4.1 em 2026-12-20.
- T-001: esqueleto do projeto com Vite 8.4.4 (MIT), Preact 11.3.0 (MIT) e TypeScript 7.1.2 (Apache-2.0), camadas vazias em `src/`, scripts `dev`, `build` e `typecheck`, `.npmrc` e `.gitignore`.
- T-002: verificações estáticas sem dependências novas: `scripts/check-layers.mjs` (direção das dependências entre camadas; `ui` só com `import type` do domínio), `scripts/check-sinks.mjs` (SEC-01..05: `innerHTML`, `eval`, `href`/`src` montados de dado etc.), `npm run check:static`, `npm run check:static:selftest` e fixtures de violação/limpas em `tests/fixtures/static/`.
- T-004: ícones Font Awesome Free 6.7.2 (solid, CC BY 4.0) embutidos como dados em `src/ui/icons/` com `ATTRIBUTION` e `approved-icons.json`; catálogo fechado de `colorId`/`iconId` em `src/domain/model/type-catalog.ts` e paleta em `src/ui/styles/type-palette.ts` com contraste WCAG calculado; `scripts/check-icons.mjs` (`npm run check:icons`, incluído em `check:static` e no selftest) e testes Node puros (`npm run test:unit-node`). Nenhuma dependência nova.
