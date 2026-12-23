# T-063 — Revisão de QA e Testes

> Branch `task/t-063-pwa-conferencia-da-instalacao-com-export`, `git diff main...HEAD` (testes, configuração do Playwright, CHANGELOG e backlog).
> Aceite: linha T-063 do `TASK_BACKLOG.md`. Data: 2026-12-23. Nenhum código do repositório alterado, nenhum commit.

## Evidência executada
- `npm run build`: passou. `npx tsc --noEmit -p .`: sem erros.
- `npx playwright test --project=chromium pwa-offline install`: 6/6 passaram.
- `npx playwright test --project=chromium pwa-offline --repeat-each=10`: 20/20 passaram.
- Mutações, em cópia no diretório temporário da sessão (controle: 2/2 passaram):
  - `dist/sw.js` sem o tratador de `fetch`: 2/2 falharam (um com `net::ERR_CONNECTION_REFUSED` no recarregamento).
  - Spec sem o `server.stop()`: 2/2 falharam na prova de queda (esperado "falhou", recebido "respondeu").
- **Não verificado:** suíte E2E inteira; WebKit (o spec é ignorado nele); app instalado em janela própria; aparelho real; HTTPS.

## Corte de rede
Real. O servidor próprio é fechado com `closeAllConnections()`, o service worker está no controle (conferido em `openControlled`), o teste prova a queda com um pedido fora do pré-cache e os recarregamentos são de documento inteiro. As duas mutações mostram que o teste falha sem o service worker e sem o corte.

## Aceite
| Item | Resultado |
|---|---|
| Exportar sem rede | Atendido pelo download ("Baixar arquivo") |
| "Apagar todos os meus dados" sem rede | Atendido |
| Lembrete de exportar sem rede | Atendido (aparece, "Depois", "Exportar agora", some) |
| Apagar não quebra a abertura offline | Atendido (página nova, dois endereços), com a ressalva M3 |
| No app instalado em `localhost` | Parcial: aba do Chromium com o mesmo pacote; limitação declarada no cabeçalho do spec (M2) |
| SEC-12 e SEC-13 com essas telas | Atendido para a lista do cache e o mesmo service worker ativo (ver M4) |
| CSP só pelo script de T-007 | Atendido (nada mudou) |

A extração de `tests/e2e/pwa.ts` manteve o comportamento de `install.spec.ts` (4/4).

## Graves
Nenhum.

## Menores
- **M1 — A segunda janela é pouco vigiada.** Em `pwa-offline.spec.ts`, a página `next` só registra `pageerror`. Sem o ouvinte de `console` e de `securitypolicyviolation`, erro de console ou violação de CSP na reabertura após apagar e na importação não reprova o teste, apesar do `expect(problems).toEqual([])` no fim. Sugestão: registrar os ouvintes no contexto (`app.on('console')` e `app.addInitScript`).
- **M2 — "App instalado" não é exercitado.** Não há janela em modo standalone. Conferir no roteiro de aparelho e registrar a ressalva na entrega.
- **M3 — A reabertura não reinicia o navegador.** A página nova nasce no mesmo contexto, com o mesmo processo. Fechar o contexto e reabrir o mesmo perfil cobriria o "abrir o app de novo no dia seguinte".
- **M4 — SEC-13 quase não tem o que falhar aqui.** Com o servidor desligado não chega versão nova, então `waiting === null` é esperado de qualquer forma. A atualização continua para T-066.
- **M5 — Lacunas.** Sem rede não são cobertos "Copiar o texto" seguido de "Já guardei o texto", nem a ausência do lembrete no app recém-apagado.

## Tabela de resolução
| Achado | Situação | Destino |
|---|---|---|
| M1 | Resolvido na T-064 (ouvintes de console, CSP e exceção no contexto; conferido com violação de CSP injetada na segunda janela) | `tests/e2e/pwa-offline.spec.ts`, `tests/e2e/pwa.ts` |
| M2 | Aberto | Roteiro de aparelho (T-070, T-072) |
| M3 | Aberto | T-065 |
| M4 | Aberto | T-066 |
| M5 | Aberto | T-065 |

Veredito: aprovado
