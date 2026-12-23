# T-064 — Revisão de QA e Testes

> Branch `task/t-064-teste-do-cache-storage-e-pacote-sob-subc`, `git diff main...HEAD` (testes, configuração do Playwright, CHANGELOG, backlog e a revisão da T-063).
> Aceite: linha T-064 do `TASK_BACKLOG.md`. Data: 2026-12-23. Nenhum código do repositório alterado, nenhum commit.

## Evidência executada
- `npx tsc --noEmit -p .`: sem erros.
- `npx playwright test --project=chromium pwa-package pwa-offline install`: 8/8 passaram.
- `npx playwright test --project=webkit --list`: nenhum `pwa-*` nem `install.spec` listado.
- Mutações, em cópia no diretório temporário da sessão, sobre o `dist` existente (controle: 2/2 passaram):
  - arquivo no `dist` fora do pré-cache: `pwa-package` falhou nos dois subcaminhos;
  - manifesto preso em `/rotina-facil/` (com o hash ajustado no `sw.js`): falhou só em `/outra/pasta/`, como esperado;
  - imagem externa injetada na segunda janela do `pwa-offline`: reprovou com `CSP img-src`.
- **Não verificado:** suíte E2E inteira e demais suítes; novo `npm run build` (usado o `dist` presente); aparelho real; HTTPS.

## Aceite
| Item | Resultado |
|---|---|
| `build-precache.mjs` passou para T-094 (D-81) | Confere; não foi alterado nesta branch |
| Cache Storage só com os arquivos da lista | Atendido: um único cache, igual aos arquivos do `dist` lidos do disco (menos `sw.js` e ocultos), antes e depois de navegar |
| Pacote sob subcaminho: `base: './'`, manifesto, `scope` (N8) | Atendido em `/rotina-facil/` e `/outra/pasta/`: manifesto, `start_url`, `scope`, ícones, escopo do service worker, nenhum pedido fora da pasta nem com erro, reabertura com o servidor desligado |

A opção `base` em `pwa.ts` e `startServer(base)` mantém o padrão anterior; `install.spec.ts` passou sem mudança.

## Graves
Nenhum.

## Menores
- **M1 — "Depois de usar o app" é só navegação.** `pwa-package.spec.ts` abre e recarrega quatro rotas, sem gravar nem exportar. O caso com dados gravados e exportados está coberto pela comparação de cache do `pwa-offline.spec.ts`, então não há lacuna de cobertura; só o texto do CHANGELOG sugere mais do que este spec faz.

## Tabela de resolução
| Achado | Situação | Destino |
|---|---|---|
| M1 | Aberto (sem ação obrigatória) | T-065 |

O M1 da revisão da T-063 está resolvido, conforme a mutação da segunda janela acima.

Veredito: aprovado
