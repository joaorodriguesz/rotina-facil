# T-082 — revisão (qa-testing)

Data: 2026-12-24. Commit: 24772a1 (`git diff main...HEAD`). Base: T-082, RF-17, RN-28, RN-64, SEC-31, D-87.
Método: somente leitura do código. A suíte e o Playwright não foram executados nesta revisão; os cenários abaixo não foram reproduzidos em execução.

## Verificado por leitura, sem achado
- Desconto do ajuste: o inverso da semana devolve o registro inteiro anterior (`adjustments`, `accepted`, `adjustmentsAtAcceptance`).
- Semana de transição (D-87): o inverso devolve o registro com o mesmo `createdAt`; semanas posteriores são passos posteriores, desfeitos antes (pilha).
- Remoções: os passos de item conferem o que tocaram antes de gravar; tarefas e subrotina também.
- "Apagar tudo" e importação recarregam a página; `clearHistory` roda se o estado de início deixa de ser `ok`. Aba somente leitura não grava, logo não cria passo.
- SEC-31: a pilha é só memória.
- Não achei caminho em que o desfazer apague uma mudança posterior pela pilha normal.

## Graves

### G1. Telas que mostram dados não releem depois de desfazer
Só `DayScreen`, `ItemsScreen`, `SheetSteps`, `SubroutineScreen`, `TasksScreen` e `WeekScreen` assinam `onUndone`. `TypesScreen`, `HomeScreen` e `TypeFormScreen` não assinam, e o aviso geral aparece nelas.
- Caso 1: Mais > Tipos > Novo tipo > Salvar. Na lista, tocar em "Desfazer". Esperado: o tipo sai da lista. Previsto pelo código: o aviso diz "Desfeito." e o tipo continua listado, junto de "Tipo gravado". Vale também para remover tipo (o tipo não reaparece).
- Caso 2: concluir uma tarefa em Tarefas, ir para Início e tocar em "Desfazer". Início continua mostrando o estado anterior ao desfazer.
- Risco: a pessoa conclui que o desfazer falhou e toca de novo por "Mais", desfazendo um passo que não queria (não há refazer).
- Correção sugerida: assinar `onUndone` nessas telas (ou remontar a tela no desfazer) e limpar a mensagem de sucesso. E2E para os dois casos.

## Menores

- M1. Os textos "Dá para desfazer enquanto o app estiver aberto." (`items.confirmFixed`, `confirmActivity`, `scopeOneFixed`, `scopeAllFixed`, `scopeAllActivity`, `editAllFixed`) prometem mais que o entregue: são 20 passos (marcar 20 passos da subrotina já descarta a remoção), uma recusa esvazia a pilha e a semana que vira passada recusa. Sugestão: "Dá para desfazer em Mais (últimos 20 passos)". `scopeOneSession` ainda diz "por 10 segundos", incoerente com o histórico.
- M2. "Montar semana" sem mudança em sessões e semente não cria passo, mas pode regravar a semana (cópia dos fixos renovada, `week-build.ts`). Ex.: montar, cadastrar um fixo que não cobre sessão, montar de novo, desfazer o cadastro e desfazer a primeira montagem: recusa `UNDO_CONFLICT` e a pilha inteira some. No mesmo caso, a cópia da semana fica com o fixo desfeito até a próxima gravação (se a semana passar antes, ele fica no histórico).
- M3. Tipos (`routine-types.ts`): a conferência compara o cadastro inteiro, inclusive lembretes e tarefas. Mudar um lembrete em Configurações (não é passo) ou a limpeza automática de tarefas faz o desfazer do tipo ser recusado, com o texto "a semana mudou depois" (errado para este caso) e a pilha esvaziada sem avisar. O mesmo texto aparece para itens.
- M4. O `before` do desfazer de tipo é o estado carregado pela tela (`types.state`), não o lido na transação do passo, e a conferência só olha o depois. Com o formulário aberto e um "Desfazer" no aviso, o estado fica velho (ligado a G1). Não achei sequência que restaure dado errado hoje, mas convém ler o `before` do banco, como nos itens.
- M5. O inverso de "confirmar revisão" (`restoreItemsState`) restaura o cadastro inteiro sem conferir conflito. A proteção é só a ordem da pilha; um escritor futuro fora da pilha seria sobrescrito. Sugestão: restaurar só os registros criados, com conferência.
- M6. Passos sem mudança entram na pilha (renomear passo da subrotina com o mesmo texto, por exemplo): "Desfeito." sem efeito e um dos 20 lugares gasto.
- M7. Em "Mais", o botão "Desfazer a última ação" continua no mesmo lugar: um toque duplo pode desfazer 2 passos, sem refazer. Não há guarda de toque local; conferir se a global cobre.
- M8. Em Dia e Semana, a mensagem "Removido" (`removedText` / `done`) continua na tela depois do desfazer.
- M9. Cobertura: o título do E2E diz "remover e editar", mas não há edição desfeita; faltam testes de desfazer para confirmar revisão com vários itens (aceite: 8 itens = 1 passo), "só esta ocorrência" em unidade, subrotina e semana de transição.
- M10. `scroll.spec.ts` e `week.spec.ts` passaram a medir sem o aviso (recarga e troca de tela). O motivo está comentado, mas falta uma verificação de que o aviso geral não cobre conteúdo com texto grande ou tela deitada.

## Reavaliação (commit 8492264)

Somente leitura do diff; a suíte e o Playwright não foram executados nesta revisão. O veredito pressupõe a suíte verde (unitários e E2E, inclusive os novos) no commit a mesclar.

- G1, M1 a M5 e M7 a M10: correções conferidas no código. M6: aceitação adequada (sem perda de dado).
- M3: a nova conferência continua recusando mudança em tipos, fixos, atividades, subrotina e tarefas alteradas ou criadas; a tolerância vale só para lembretes e tarefas apagadas, que o desfazer não regrava nem recria.
- M5: a nova conferência não recusa a sequência normal da pilha.
- Novo, menor: M11. Quando "Montar semana" só renova a cópia dos fixos, o aviso diz "Sessões colocadas na semana." e o desfazer não muda nada visível.

## Resolução

| ID | Situação | Observação |
|---|---|---|
| G1 | Resolvido | Início, Tipos, formulários de tipo e de item, Não coube, Configurações, Exportar e a contagem de lembretes releem no desfazer; mensagens de sucesso saem. No formulário, o que a pessoa digitou fica. E2E: os dois casos. A rota oculta de texto (D-81) não assina: "Confirmar" já relê os tipos. |
| M1 | Resolvido | Textos dizem "Dá para desfazer em Mais (últimos 20 passos)." |
| M2 | Resolvido | "Montar semana" cria passo sempre que o registro gravado muda, inclusive só a cópia dos fixos. Teste unitário. |
| M3 | Resolvido | Lembretes e limpeza de tarefas não são conflito; o desfazer só recupera os lembretes dos tipos removidos. Texto do conflito neutro e avisa que o histórico foi limpo. Testes unitários. |
| M4 | Resolvido | O `before` do desfazer de tipo é lido do banco. |
| M5 | Resolvido | O desfazer de "confirmar revisão" recusa se o cadastro mudou depois do passo. Teste unitário. |
| M6 | Aceito | O passo corresponde a uma ação confirmada (RN-64) e regrava o carimbo; detectar igualdade exigiria regra por caso de uso. Efeito: um "Desfeito." sem diferença visível. |
| M7 | Resolvido | Guarda de toque duplo no botão de "Mais" a cada mudança de passo. |
| M8 | Resolvido | Dia e Semana limpam a mensagem no desfazer. |
| M9 | Resolvido | E2E de edição desfeita; unitários de revisão com 8 itens (1 passo), só esta ocorrência, subrotina e semana de transição. |
| M10 | Resolvido | E2E em tela deitada (640x360) e texto a 200%: o fim do conteúdo não fica sob o aviso geral. Não substitui a conferência em aparelho real. |
| M11 | Aceito | Só o texto do aviso, em caso raro; o passo é necessário para o histórico não ser recusado (M2). |

Veredito: aprovado
