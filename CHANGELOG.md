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
- T-005: Vitest 5.1.2 (MIT, versão exata, instalado com `--ignore-scripts`, autorizado por João no chat) com `vitest.config.ts` (ambiente node) e `npm run test:unit`; `engines.node` apertado para `>=22.18`; `npm run check:trace` (G6, D-56) com `scripts/lib/trace.mjs`, lista `docs/quality/trace-pending.json` (49 RN confirmadas ainda sem teste; T-088 falha se não estiver vazia), fixtures em `tests/fixtures/static/trace/` no self-test e chamada em `check:static`; `docs/quality/test-commands.json` ganha `unit` e `trace`. Os testes `node --test` seguem em `test:unit-node` (agora só `*.test.mjs`). Nenhuma outra dependência.
- T-014: domínio puro em `src/domain/`: tipos do DATA_MODEL (`model/types.ts`), calendário próprio (`time/calendar.ts`: bissextos, soma de dias, dia da semana, virada de ano, 1970..2100, semana com `weekStart` padrão segunda), grade de 15 min e 24 h (`time/grid.ts`: arredondamento com aviso, rejeição fora da grade), `time/week.ts` e `limits.ts` (RN-73, D-48). Testes Vitest cobrem RN-01, RN-02, RN-08 e RN-73 (saem de `trace-pending.json`: 46 pendentes). Nenhuma dependência nova.
- T-006: `@vitest/coverage-v8` 5.1.2 (MIT, versão exata, `--ignore-scripts`, autorizado por João no chat; 11 pacotes transitivos novos, todos MIT, nenhum com script de instalação) e `npm run test:coverage` (`vitest run --coverage`): mede `domain`, `interpreter` e `persistence`, não mede UI/app/pwa/platform; relatório em texto e `coverage/coverage-summary.json`; alvo de 80% de linhas (G7) como registro, sem limite que falhe; suíte `coverage` (`required: false`) em `test-commands.json`.
