# T-066: revisão de segurança e privacidade

- Data: 2026-12-23. Revisor: security-privacy. Commit: `b6a7fa1` (`git diff main...HEAD`).
- Critérios: linha T-066 do `TASK_BACKLOG.md` e SEC-13 (com a regra de mensagens de SEC-12).
- Foco: atualização de quem já usa o service worker anterior sem travar, perder dados ou prender a pessoa.
- Executado: `npm run build`; `vitest` de `update` e `storage-keys` (6 testes, todos passaram); `playwright test tests/e2e/pwa-update.spec.ts` (5 testes, todos passaram, só Chromium). A suíte inteira não foi repetida.
- Não verificado: aparelho real, Safari/iOS e WebKit (ficam para o ensaio, T-072 em diante).

## Conferido

- Não há `skipWaiting` automático. A única mensagem aceita é exatamente `{ type: 'SKIP_WAITING' }`, de janela dentro do escopo.
- Passagem do service worker anterior (T-094) para o atual: o novo espera, ativa ao fechar todas as janelas e o que foi gravado continua lá (E2E). Sem mudança no banco.
- `updateViaCache: 'none'` no registro. Pré-cache com conferência de hash inalterado; só os caches `rf-` do escopo são apagados.
- Aba aposentada não grava (`canWrite` falso e papel de escritora negado).
- Sem dado pessoal novo, sem rede nova, sem dependência nova. O lock `rf-unsaved` não carrega conteúdo.

## Graves

Nenhum.

## Menores

- **M1. "Atualizando" sem nova tentativa.** Em `applying` não há botão nem prazo (`UpdateNotice.tsx`). Se o service worker tocado virar `redundant` (terceira versão chegando no mesmo instante) ou a mensagem for ignorada, `offerUpdate` mantém `applying`. A pessoa não fica presa: o texto manda fechar e abrir, e recarregar a página volta a mostrar o botão. Sugestão: devolver o botão após alguns segundos. Não reproduzido.
- **M2. "Apagar tudo" em andamento não segura a troca.** `EraseProgress` não usa `useUnsaved`, e as outras abas (tela "elsewhere") mostram "Atualizar". O toque recarrega a aba no meio do apagar. O apagar já confirmado está marcado como pendente (`markPending`) e deve ser retomado na abertura (não testado nesta combinação). Sugestão: `useUnsaved(true)` em `EraseProgress`.
- **M3. Aba aposentada continua com o lock `rf-writer`.** Se ela era a escritora, as abas já na versão nova abrem só para leitura até ela ser recarregada ou fechada, e depois precisam ser recarregadas. Só ocorre quando a troca passa por fora da checagem de "sem salvar". Sem perda de dados. Sugestão: soltar o lock em `retireForUpdate` ou avisar para recarregar as outras janelas.
- **M4. Texto impreciso em aba sem nada a perder.** Aba não controlada (primeira visita ou recarga forçada) em que outra aba fez a troca recebe `switched(false)` e mostra "Para não perder o que você não salvou...", mesmo sem haver nada. O botão "Recarregar" resolve.
- **M5 (hipótese). Primeira abertura da versão nova sem rede.** Como o modo `updateViaCache` muda em relação ao registro antigo, `register()` pode tentar buscar o `sw.js` e rejeitar offline; o `catch` então não liga `watchRegistration` nessa sessão. O app funciona e a detecção volta na próxima abertura com rede. Sugestão: no `catch`, usar `getRegistration()`. Conferir no ensaio.

## Tabela de resolução

| Item | Severidade | Situação | Bloqueia a T-066 |
|---|---|---|---|
| M1 | Menor | Aberto | Não |
| M2 | Menor | Aberto | Não |
| M3 | Menor | Aberto | Não |
| M4 | Menor | Aberto | Não |
| M5 | Menor (hipótese) | Aberto, conferir em T-072 | Não |

Fora do escopo desta tarefa: `recover.ts` e "Reparar o app", parte de SEC-13 que fica em T-067 (build que não inicia).

Veredito: aprovado
