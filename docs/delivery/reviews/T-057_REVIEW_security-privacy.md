# T-057 — revisão de segurança e privacidade

- Data: 2026-12-23
- Revisor: security-privacy
- Escopo: `git diff main...HEAD` (até `5c73f3a`), contra a linha T-057 de `docs/planning/TASK_BACKLOG.md` e `docs/api/API_CONTRACTS.md`
- Verificado: leitura do código e `npx vitest run tests/unit/exchange-usecases.test.ts` (16 de 16 passaram)
- Não verificado: E2E, navegador real, demais suítes, se todo estado gravável pelo app gera arquivo que a importação aceita

## Resultado

Nenhum achado grave. Nos caminhos revistos não há perda de dados não pedida:

- Falha na leitura, na validação, na cópia ou na substituição: o banco principal fica como estava (a substituição é uma transação só, com releitura antes de confirmar).
- Aba somente leitura: recusada com `READ_ONLY` antes da cópia; `createBackup`, `replaceAll` e `discardBackup` conferem de novo. Como só a escritora grava, outra aba não altera os dados entre a prévia e a confirmação.
- Arquivo exportado: a serialização é por lista de permissão. `kv/device` (`lastExportAt`, `persist`, `cleanup`) e `kv/replaced` ficam fora. O cabeçalho leva só data com fuso (D-45) e versão mais commit.
- Erros novos não carregam conteúdo do arquivo nem dos registros.

## Graves

Nenhum.

## Menores

- **M1 — `STALE_PREVIEW` não detecta mudança de dados.** `basedOnDbVersion` é `idb.version`, a versão do esquema (hoje sempre 1). Gravações feitas na própria aba entre a prévia e a confirmação são substituídas sem aviso, e a cópia é apagada em seguida. Atende à letra do contrato, e a pessoa pediu para substituir tudo, mas o código de erro é praticamente inalcançável (o teste usa `basedOnDbVersion: 0`). Se o esquema mudar em outra aba, a conexão fecha, `idb.version` mantém o valor antigo e o erro que sai é `TRANSACTION_FAILED`. Sugestão: T-058 não deixar gravar entre a prévia e a confirmação, ou documentar o limite no contrato.
- **M2 — Cópia preservada após `IMPORT_NOT_VERIFIED` pode ser perdida.** (a) `confirmImport` de novo refaz a cópia por cima da original, já com os dados substituídos. (b) O resultado de `putReplacedBackup('')` é ignorado; se essa gravação falhar, a abertura seguinte apaga a cópia. (c) Se a página fechar entre o commit e a conferência, a cópia também é apagada na abertura (nesse caso já houve a releitura dentro da transação). Sugestão: na T-058, a mensagem desse erro não pode dizer que nada mudou nem oferecer "tentar de novo"; avaliar marcar a cópia como consumida só depois da conferência.
- **M3 — Falso `IMPORT_NOT_VERIFIED`.** A conferência lê em outra transação. Uma gravação da própria aba no intervalo (por exemplo, o contador de uso) faz a comparação divergir, e a cópia fica guardada sem necessidade.
- **M4 — Cópia que sobra quando a substituição falha.** É o comportamento previsto (DATA_MODEL, retenção, item 3), mas ainda não há tela para "Descartar cópia". Ela duplica os dados pessoais, ocupa espaço justamente quando a falha foi `STORAGE_FULL`, e guarda o que a pessoa apagar depois, até a próxima importação concluída. A T-060 cita o descarte só em cenários de migração: garantir que a cópia deixada por importação também apareça, antes de publicar.
- **M5 — Estado em memória e outras abas depois de importar.** Só `setEntry` é limpo; outros estados de módulo (`prefill`, alvos de edição, cache de explicação) e eventuais "Desfazer" pendentes continuam com dados antigos. `data-changed` é enviado, mas nenhum código fora de `channel.ts` chama `listenChannel`, então uma aba somente leitura continua mostrando os dados antigos. Sugestão: T-058 recarregar a página após o sucesso e ligar o aviso de recarregar.

## Resolução

| Achado | Situação | Destino sugerido |
|---|---|---|
| M1 | Aberto | T-058 ou nota no contrato |
| M2 | Aberto | T-057 ou T-058 (mensagem) |
| M3 | Aberto | Aceitar ou T-058 |
| M4 | Aberto | T-058 / T-060 |
| M5 | Aberto | T-058 |

Veredito: aprovado
