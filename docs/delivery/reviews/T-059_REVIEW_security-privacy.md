# T-059: revisão de segurança e privacidade

- Data: 2026-12-23
- Revisor: security-privacy
- Escopo: `git diff main...HEAD` (commit `f1be2ed`), com foco em abertura e perda de dados de quem já usa o banco v1, e em cópia que sobra.
- Referências: linha T-059 de `docs/planning/TASK_BACKLOG.md`; `docs/data/DATA_MODEL.md`, "Cópia de segurança: retenção" e "Estratégia de migração".

## Verificações feitas

- `npx vitest run`: 58 arquivos, 1707 testes, todos passaram.
- `npx tsc --noEmit`: sem erros.
- E2E e navegador real não foram executados (pedido da revisão; `blocked`, morte no meio e abas são da T-060).

## Banco v1 publicado (`DB_VERSION` 1, `MIGRATIONS` vazio)

Não encontrei, por leitura do código, caminho que apague, reescreva ou impeça a abertura do banco v1.

| Caso | Resultado |
|---|---|
| Banco v1 existente | `openCurrent` abre sem versão, fecha, e `openDb` reabre na versão 1. Sem upgrade, sem cópia. |
| Banco inexistente | `openCurrent` aborta a criação (o banco não fica criado) e `openDb` cria o v1 como antes. |
| Aba somente leitura | Abre como antes; nada é migrado nem apagado. |
| Várias chamadas a `appDb` | Uma abertura por vez; falha não fica guardada. |
| Banco mais novo | `NEWER_SCHEMA`, sem alteração. |
| `openDb` com `tx.abort()` | Só alcançável com upgrade de banco existente, que a v1 não dispara. |
| Cópia pendente de descarte | Continua sendo tratada por `retryPendingDiscard`, com a mesma regra. |

Cópia que sobra: no sucesso ela é apagada (ou marcada `discard`); sem espaço, etapa ausente ou somente leitura não há cópia com dados. Em falha de upgrade ou de verificação ela fica, como manda o DATA_MODEL; na produção atual esse caminho não é alcançável.

## Graves

Nenhum.

## Menores

Os três não afetam o app publicado. M1 e M2 só valem quando houver uma etapa real, e devem ser resolvidos antes de publicá-la.

- **M1. Nova versão pode sobrescrever a cópia de uma migração não verificada** (`persistence/migration.ts`, `migrate`; `persistence/backup.ts`, `createBackup`). Cenário: v1 para v2 confirma, a verificação falha e a cópia v1 fica. A versão seguinte traz v2 para v3: `current.version < target` chama `createBackup`, que grava por cima da cópia v1 o conteúdo v2 possivelmente defeituoso. Se a v3 passar na verificação, a cópia é apagada e o original se perde. Sugestão: antes de copiar, se houver cópia de migração não verificada, preservá-la (recusar, ou verificar primeiro).
- **M2. Cópia pode ser apagada sem verificação** (`openMigrated`). `hasUnverifiedCopy` devolve `false` quando a leitura da cópia ou de `kv/replaced` falha. O fluxo cai em `retryPendingDiscard`, que relê e, se o `id` bater, apaga sem rodar a verificação. Exige uma falha transitória (por exemplo, tempo esgotado ao abrir o banco de cópia) logo seguida de sucesso. Sugestão: tratar falha de leitura como "não sei" e não chamar o descarte nessa abertura quando `target > 1`.
- **M3. `openCurrent` reduz todo erro de abertura a `DB_UNAVAILABLE`**. Antes, `openDb` passava o erro por `mapIdbError` (`STORAGE_FULL`, `TRANSACTION_FAILED` com o nome). Nada é perdido; muda apenas o diagnóstico e, no caso de falta de espaço, a mensagem. Sugestão: usar `mapIdbError(request.error)`.

## Limitações

- `MIGRATION_FAILED` ainda não tem tela de recuperação nem "Descartar cópia"; é preciso tê-las antes da primeira etapa real.
- A abertura em dois passos foi testada só com `fake-indexeddb`. Como ela passa a valer para todos os usuários, vale incluir na T-060 (ou antes de publicar) a abertura de um banco v1 existente e de um banco inexistente em navegador real.

## Resolução

| Achado | Severidade | Situação | Quando |
|---|---|---|---|
| M1 | Menor | Corrigido na T-060: a migração recusa (`unverified_copy` ou `copy_unreadable`) em vez de sobrescrever a cópia | Antes da primeira etapa real de migração |
| M2 | Menor | Corrigido na T-060: falha de leitura vira "não sei" e a cópia não é tocada nessa abertura | Antes da primeira etapa real de migração |
| M3 | Menor | Corrigido na T-060: `openCurrent` usa `mapIdbError` | Quando houver conveniência |

Veredito: aprovado
