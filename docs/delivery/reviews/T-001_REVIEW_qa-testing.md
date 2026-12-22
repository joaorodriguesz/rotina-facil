# T-001 — Revisão de qa-testing (dono da tarefa: engineering)

> Revisão de 2026-12-20 sobre `git diff main...HEAD` da branch `task/t-001-esqueleto-do-projeto-vite-preact-e-types` (4 commits, 20 arquivos), contra os critérios de aceite de T-001 em `docs/planning/TASK_BACKLOG.md`, ARCHITECTURE seções 3, 4 e 10, ADR-0001..0003 e SEC-01..05, 19, 24..27.

Veredito: aprovado

## O que foi verificado (evidência)
Executado por mim, no commit `d72055b`, com Node v26.13.0 e npm 11.20.0 (Windows):
- `npm ci --ignore-scripts`: `added 19 packages, and audited 20 packages in 2s ... found 0 vulnerabilities`. Passou.
- `npm run typecheck` (`tsc --noEmit`): sem saída de erro, código 0. Passou.
- `npm run build` (`tsc --noEmit && vite build`): `vite v8.4.4 ... 7 modules transformed ... dist/index.html 0.32 kB ... dist/assets/index-DJ_SGqps.js 11.55 kB (gzip 4.96 kB) ... built in 61ms`. Passou. `git status` limpo depois (dist/ e node_modules/ ignorados).
- Dependências: `package.json` tem só `preact 11.3.0` (produção), `typescript 7.1.2` e `vite 8.4.4` (dev), todas com versão exata. O lockfile tem 20 entradas, todas de `registry.npmjs.org`, com `integrity`, sem `http://`. As demais são transitivas de vite/rolldown e de typescript (binários por plataforma, lightningcss, postcss etc.). Só `fsevents` (somente macOS) tem script de instalação, bloqueado por `ignore-scripts=true`.
- Estrutura: existem `src/domain`, `interpreter`, `persistence`, `platform`, `app`, `pwa`, `ui` (cada uma só com `export {}`), `src/main.tsx` e `public/`. `src/ui/App.tsx` retorna `<div />`: nenhuma tela nem regra de negócio.
- Rede, CDN e segredos: busca por `http(s)://`, `cdn`, `fetch(`, `token` e `secret` em `index.html`, `src/` e `vite.config.ts` não achou nada. Nenhum arquivo `.env` ou chave no diff. Os `.gitignore` e `.npmrc` foram conferidos com `git check-ignore`: `.env.local` e `rotinafacil-raw-*.json` ignorados, `tests/fixtures/rotinafacil-a.json` liberado.
- `base: './'` em `vite.config.ts` (ARCHITECTURE seção 3). TypeScript estrito, com `noUncheckedIndexedAccess` e `verbatimModuleSyntax`.
- Scripts: `dev`, `build`, `typecheck`. `docs/quality/test-commands.json` declara as suítes `typecheck` e `build`, com comandos reais e formato aceito por `scripts/lib/saas-test.mjs` (não exige `unit`). O `required` é explícito.
- README e CHANGELOG descrevem o estado real (versões e licenças batem com o lockfile para os 3 pacotes). Nenhuma menção a funcionalidade inexistente.
- Sem testes de unidade nesta tarefa: o critério de aceite não os pede e o Vitest está em T-005. Os portões de T-001 são typecheck e build, e ambos passaram.

Não verificado: o "sim" da pessoa para cada dependência (não há registro no repositório; o orquestrador deve conferir no chat), a versão e a licença no registro npm online (só o lockfile foi lido), Node 22 e npm 10 (mínimo declarado em `engines`; testei só com Node 26).

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: o `.gitignore` não tem `local/`. ARCHITECTURE seção 4 e SEC-26 exigem `.env*`, `local/`, `rotinafacil-*.json` (exceto `tests/fixtures/**`), `test-results/` e `playwright-report/`; o critério de T-001 pede `.gitignore` conforme a seção 4 e nada de segredo (SEC-24..27). Confirmado com `git check-ignore -v local/x.txt`, que não casa nenhuma regra. Pasta `local/` guarda frases e exportações reais (SEC-27, D-24) e o repositório é público. Correção: acrescentar a linha `local/` ao bloco "RotinaFácil" do `.gitignore` e repetir a conferência. | Resolvido: commit d0862fa acrescentou `local/` ao `.gitignore`; `git check-ignore -v local/x.txt` agora casa `.gitignore:33:local/`; npm ci, typecheck e build repetidos, todos verdes |
| M1 | menor: `docs/quality/TEST_STRATEGY.md` seção 11 (linha 172) ainda diz que `test-commands.json` está vazio "de propósito" e que `unit` é obrigatória. Agora há `typecheck` e `build`, e a `unit` só chega em T-005. Atualizar o texto (tarefa de qa-testing, não de código) para evitar documento fora de sincronia (regra 13). | — |
| M2 | menor: o README lista só as 3 dependências diretas. Entre as transitivas há `lightningcss` (MPL-2.0, licença diferente das demais, só em desenvolvimento). Registrar a licença no README ou na revisão de licenças antes do primeiro release. | — |
| M3 | menor: `engines` declara Node >=22 e npm >=10, mas `.npmrc` não tem `engine-strict=true`, então a exigência é só aviso. Testado apenas com Node 26. Rodar o CI em Node 22 (T-008/CI) ou ajustar o mínimo. | — |
| M4 | menor: o `vite.config.ts` já usa `oxc.jsx` (específico do Vite 8). Está correto e o build passou, mas fica registrado como ponto de atenção em upgrades de Vite (Dependabot, ARCHITECTURE seção 13). | — |

## Resolução
Reavaliação no commit d0862fa: G1 resolvido e verificado; nenhum grave aberto. Veredito `aprovado`. M1..M4 não bloqueiam.
