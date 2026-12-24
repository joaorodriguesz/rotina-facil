# T-078 — Revisão de qa-testing

Veredito: reprovado

## Verificado
- Branch `task/t-078-driver-de-lembretes-e-faixa-no-topo-23-a` (ba59f50), `git diff main...HEAD`, contra a linha T-078 do backlog, RN-80 a RN-82, NFR-19 e M5/M6 da revisão da T-077.
- `npx vitest run tests/unit/reminder-driver.test.ts`: 7 de 7. `npx tsc --noEmit`: sem erro.
- Sonda fora do repositório: o `decodeDevice` de `main` lê um registro com `reminderState` (mesmo vazio) e devolve `UNKNOWN_KEY`. O `npx` baixou `vite-node@6.0.0` para o cache do npm para rodá-la; o repositório não mudou.
- M5 (texto) e M6 (par noturno de domingo para segunda, fixo suprimido): atendidos.
- Sem permissão pedida diretamente pela tarefa e sem notificação do sistema (ver M2 para o efeito indireto).
- Por leitura do código: a faixa está no fluxo (não cobre edição nem a barra inferior).
- Não executado: suíte inteira e Playwright (inclusive `tests/e2e/reminders.spec.ts`). A largura de 320 px e o axe não foram conferidos por mim.

## Compatibilidade do registro `kv/device`
| Cenário | Resultado |
|---|---|
| App antigo antes do toque em "Atualizar" | Sem efeito: o código novo ainda não roda |
| Aba antiga que ficou aberta depois da troca (somente leitura) | Afetada (G1) |
| Reversão da versão publicada | Afetada, de forma permanente (G1) |
| Despejo bruto e cópia de segurança (por leitura) | Sem efeito: não decodificam `kv/device` |
| Importação no código novo | Zera as marcas |
| Importação no código antigo | Conclui, mas deixa o registro ilegível como está |

## Achados graves
| ID | Achado | Resolução |
|---|---|---|
| G1 | A chave nova `reminderState` em `kv/device` torna o registro inteiro ilegível para a versão publicada (`main`). Reprodução: abrir a versão nova dentro de um bloco com item pendente (grava a marca), depois voltar ao código de `main` no mesmo perfil. No código antigo: o Início esconde em silêncio a seção de tarefas de hoje e o aviso de limpeza; o lembrete de exportar some; a data da exportação não é anotada; o resultado do armazenamento persistente dá erro (tela 18 / Meu uso); importar não conserta, e a única saída na tela é "apagar tudo". O plano de infraestrutura (Rollback, item 1) conta com reversão por PR para releases sem mudança de esquema, e esta quebra essa premissa. Não há perda de dado gravado. Sugestão: guardar as marcas em chave própria (`kv/reminders`), apagada ao importar e em "apagar tudo", sem tocar em `kv/device`; confirmar que exportação, cópia, migração e despejo de `main` ignoram a chave. Alternativa: aceite explícito de uma pessoa, com o rollback passando a ser "corrigir para a frente", registrado no plano | Aberto |

## Achados menores
| ID | Achado | Resolução |
|---|---|---|
| M1 | "Fechar" não tira a faixa quando há edição marcada. Reprodução: com a faixa visível em Tarefas, digitar no campo de tarefa nova, esperar um tique (30 s) e tocar em "Fechar". A marca é gravada, mas o ouvinte ignora a mudança porque `store.isEditing()` continua ligado; a faixa fica até a edição acabar e haver novo tique (com o rascunho mantido, não sai). O toque explícito em "Fechar" deve valer. Sem teste | Aberto |
| M2 | A gravação das marcas acontece ao abrir o app, sem gesto, e passa por `afterWrite`, que chama `askPersistence` (`navigator.storage.persist()`). No Firefox isso pode abrir um pedido de permissão na abertura (hipótese: não testado em navegador). Antes, o pedido só vinha depois de uma gravação feita pela pessoa na maioria dos fluxos (SEC-32). Gravar as marcas sem disparar o pedido | Aberto |
| M3 | A marca `editing` é lida antes e depois de `refresh()`, mas o estado é publicado entre as duas leituras: se a pessoa focar um campo durante a avaliação, a faixa ainda pode ser inserida. Janela de milissegundos | Aberto |
| M4 | Faltam testes para M1 e para a compatibilidade do registro com a versão anterior (G1) | Aberto |

## Tabela de resolução
| Achado | Severidade | Situação | Commit / evidência |
|---|---|---|---|
| G1 | Grave | Resolvido | marcas em `kv/reminders`; `decodeDevice` igual ao de `main`; `reminder-driver.test.ts` (G1) |
| M1 | Menor | Resolvido | `ReminderBanner` fecha na hora; E2E "Fechar vale mesmo com o formulário em edição" |
| M2 | Menor | Resolvido | gravação `automatic`, sem `afterWrite` (logo sem `persist()`); `reminder-driver.test.ts` (M2). Firefox não testado |
| M3 | Menor | Resolvido | o ouvinte confere o foco ao publicar (`ReminderBanner`); sem teste próprio (janela de milissegundos) |
| M4 | Menor | Resolvido | testes de M1 e G1 acima |
