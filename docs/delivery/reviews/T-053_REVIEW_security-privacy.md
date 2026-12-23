# T-053: revisão de segurança e privacidade

- Data: 2026-12-23
- Branch: `task/t-053-backup-ts-copia-temporaria-e-substituica`, commit `63ba833` (`git diff main...HEAD`)
- Método: leitura do diff, de `persistence/backup.ts`, `persistence/exchange/index.ts`, `persistence/db.ts`, da ligação em `app/review.ts`, dos testes de unidade e dos requisitos (SEC-11, SEC-34, DATA_MODEL, ARCHITECTURE 8). Nenhum teste foi executado nesta revisão; suíte e E2E foram informados como já aprovados por quem pediu a revisão. Os cenários abaixo vêm da leitura do código, sem reprodução.

## Conferido sem achado

- `replaceAll` usa uma transação só. Registro inválido, ID repetido, contador atrasado, referência de lembrete inexistente, quota ou exceção abortam e o estado anterior fica.
- A cópia é um registro único, gravado numa transação. Falha ao gravar mantém a cópia anterior e o banco principal.
- A remoção é verificada (`oldVersion === 0`) e, em `blocked`, o código não afirma que apagou.
- Cópia `ready` não é apagada na abertura. Cópia refeita volta a `ready`.
- A abertura chama `retryPendingDiscard` depois de resolvido o papel de escritora, com `canWrite`.
- Nenhum log nem mensagem com conteúdo dos dados. Sem dependência nova.

## Achados graves

### G1: app encerrado depois da substituição e antes do descarte deixa a cópia para sempre

`retryPendingDiscard` só apaga cópia com `status: 'discard'`, e a marca só é gravada dentro de `discard()`. Sequência: `createBackup` (`ready`), `replaceAll` confirma, a aba é fechada ou morta antes de `discardBackup` marcar o registro. Na abertura seguinte a cópia continua `ready`, igual à de uma importação que falhou, e nada a apaga.

- Efeito: a agenda anterior inteira, inclusive itens que a pessoa já tinha apagado, fica duplicada sem prazo. Hoje também não há tela com "Descartar cópia".
- Requisito: SEC-11, caso (c) ("substituição concluída e cópia sobra, apagada na verificação ou na abertura seguinte") e caso (d); SEC-34.
- Por que é desta tarefa: nada no banco principal diz se a substituição foi confirmada. Essa prova só pode ser gravada dentro da transação de `replaceAll`, e T-053 é dono único de `backup.ts` e `exchange`.
- Alcance hoje: ainda não há quem chame (T-057 e T-059 estão pendentes), então nenhum usuário está exposto.
- Sugestão: `replaceAll` grava na mesma transação um identificador da cópia consumida (por exemplo, em `kv/device`). Na abertura, se a cópia `ready` tiver esse identificador, ela é descartada. Para a migração (T-059), a versão do banco igual a `targetVersion`, com leitura íntegra, serve de prova. Teste: cópia, substituição, sem chamar o descarte, reabrir, o banco de cópia não existe.

## Achados menores

- **M1:** em `discardBackup`, `canWrite` é opcional e a ausência permite apagar. Quem chamar sem o gancho, numa aba somente leitura, apaga a cópia da escritora (RN-75). Tornar obrigatório.
- **M2:** `openBackup` não tem tempo limite. Depois de um `blocked`, o `deleteDatabase` continua na fila do navegador e o próximo `open` espera atrás dele. Com uma conexão que não fecha (aba congelada, outra página da mesma origem), `createBackup`, `readBackup` e `discardBackup` ficam sem resposta e travam a fila do módulo.
- **M3:** se a gravação da marca `discard` falhar (sem espaço) e a remoção também, a cópia fica `ready` e nunca é tentada de novo, embora o comentário e o `BACKUP_DISCARD_FAILED` digam que fica pendente.
- **M4:** `replaceAll` preserva todo o `kv/device` por espalhamento, menos `cleanup`. O DATA_MODEL exige `reminderState` zerado após importar. O campo ainda não existe em `DeviceState`; quando existir, sobreviverá sem aviso. Registrar em T-057 ou na tarefa dos lembretes, com `lastExportAt` (D-45).
- **M5:** faltam testes da ligação em `appDb` (abrir o app apaga a cópia marcada), do ramo `not_verified` e da quota no `commit` (hoje só `put` que lança).
- **M6:** banco de cópia estranho (versão maior que 1, ou versão 1 sem o store, possível na origem compartilhada) faz `createBackup` falhar sempre, no primeiro caso com `NEWER_SCHEMA`, que induz a erro. O retorno de `retryPendingDiscard` é ignorado. T-057 precisa oferecer o descarte nesses casos.

## Reavaliação (commit `9eccf1b`)

Os achados acima descrevem o commit `63ba833`. Reavaliados só G1, M1, M2 e M3, por leitura do diff; rodados apenas `tests/unit/backup.test.ts` e `tests/unit/storage-keys.test.ts` (41 testes, todos passaram). M4 a M6 foram aceitos pela Engenharia com o motivo na tabela e, sendo menores, não bloqueiam.

- **G1:** resolvido. A prova (`kv/replaced`) só existe se a transação da substituição confirmar; falha em qualquer gravação mantém a cópia; a prova antiga não apaga cópia nova; aba somente leitura não apaga. T-057 precisa passar o `id` de `createBackup` a `replaceAll` (o parâmetro é obrigatório, mas aceita `null`), e T-059 precisa gravar `kv/replaced` no upgrade.
- **M1, M2, M3:** resolvidos. Observação sem ação obrigatória: se o tempo se esgotar na reabertura de verificação de `discard`, o erro sai como `TRANSACTION_FAILED` e não `BACKUP_DISCARD_FAILED`.

## Resolução

| ID | Severidade | Situação | Responsável | Observação |
|---|---|---|---|---|
| G1 | Grave | Resolvido | Engenharia (T-053) | `replaceAll` grava o `id` da cópia em `kv/replaced` na mesma transação; a abertura apaga a cópia com esse `id`. Testes "G1" em `backup.test.ts`. A prova da migração fica para a T-059 (registrado em DATA_MODEL) |
| M1 | Menor | Resolvido | Engenharia (T-053) | `canWrite` obrigatório no tipo (`DiscardOptions`) de `discardBackup` e `retryPendingDiscard`; conferido pelo typecheck e pelo teste de aba somente leitura |
| M2 | Menor | Resolvido | Engenharia | Abertura do banco de cópia com tempo limite; abertura tardia não cria nada. Teste "M2" |
| M3 | Menor | Resolvido | Engenharia | Se a marca falha, o registro da cópia é apagado antes da remoção do banco. Teste "M3" |
| M4 | Menor | Aceito | Engenharia (T-057) | `reminderState` ainda não existe em `DeviceState`; zerá-lo (e gravar `lastExportAt`, D-45) é da T-057 ou da tarefa dos lembretes, que devem tratar isso ao criar o campo |
| M5 | Menor | Aceito | Engenharia | Lacunas de teste sem defeito conhecido; a ligação em `appDb` e `not_verified` exigem dublês do navegador, e a T-060 exercita a cópia em Chromium real |
| M6 | Menor | Aceito | Engenharia (T-057) | Exige a oferta de descarte na tela de importação (T-057); ainda não há quem chame a cópia |

Veredito: aprovado
