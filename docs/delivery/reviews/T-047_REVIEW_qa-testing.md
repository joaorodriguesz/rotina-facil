# Revisão de QA — T-047 (commit 2747245)

- **Revisor:** qa-testing
- **Data:** 2026-12-23
- **Escopo:** `git diff main..HEAD` contra a linha T-047 do TASK_BACKLOG, RF-16, RF-17 e RN-60..66, com foco em perda ou alteração indevida de dados (semanas passadas, par noturno, desfazer de cada caso, aba somente leitura).
- **Método:** leitura do código e dos testes, mais uma sonda temporária em Vitest (arquivo removido depois; `git status` limpo antes deste relatório). Suíte E2E e suíte completa não executadas (o orquestrador já havia rodado). Nada verificado em navegador ou aparelho real.

## Veredito

Veredito: aprovado

**Reavaliação do commit 1a9a45e (`git diff 2747245..1a9a45e`): G1 e G2 corrigidos.** A primeira avaliação (2747245) reprovou a tarefa; o texto de "Graves" e "Conferido" abaixo descreve aquele commit. Conferido por leitura do diff; rodei `tests/unit/item-occurrence.test.ts` e `tests/unit/item-usecases.test.ts` (50 passando) e `tsc --noEmit` (sem erros). Os E2E não foram executados nesta reavaliação. M1 a M4 seguem abertos, sem bloquear.

## Graves

- **G1. "Remover todas" não funciona para atividade com sessão em semana passada.** `removeActivityIn` recusa tudo com `REFERENCED_BY_PAST_WEEK`: a atividade continua no cadastro e as sessões da semana atual e das futuras ficam.
  - Reprodução: criar atividade, ter uma sessão dela numa semana que já passou e tentar remover. Esperado: sai da semana atual e das futuras, passadas intactas. Obtido: nada muda (teste "RN-65a" em `tests/unit/item-usecases.test.ts`).
  - Por que descumpre: o critério pede "todas (atual e futuras; passadas intactas)" para item recorrente, a atividade é item recorrente (RN-60) e RF-16 (Must) exige que seja removível. Basta uma semana de uso para o caso ser o comum.
  - A recusa é segura (não há perda de dado), mas a revisão de QA da T-035 (M4) só a aceitou naquela tarefa e mandou resolver na T-047; a revisão de segurança da T-029 (M1) também pediu a decisão.
  - Há conflito de documentos a decidir: RN-63 e I-03 dizem "todas as sessões" / "em todas as semanas"; RF-16 e RN-65 dizem que passadas não mudam. Apagar sessões passadas não é saída. A saída coerente é arquivar a atividade (fica para o histórico, sai da lista, da proposta e das semanas atual e futuras), o que mexe em modelo de dados, decodificador, limite de 40 (RN-73) e exportação.
  - Para aprovar sem implementar agora, é preciso decisão de uma pessoa registrada (D-xx), com o critério ajustado e uma tarefa dona antes da entrega.

- **G2. O inverso de editar ou remover "todas" sobrescreve, sem avisar, mudanças posteriores.** `restoreManaged` regrava toda semana não passada que difira do retrato anterior e não confere se ela mudou depois. Os demais inversos (semana, tarefas, "só esta ocorrência") recusam com `UNDO_CONFLICT`.
  - Reprodução (sonda): editar o título de uma atividade (ou remover um fixo), mover uma sessão da semana atual de 18:00 para 20:00, executar o inverso guardado. Obtido: a sessão volta para 18:00. Na edição de atividade isso ocorre mesmo sem o passo ter tocado em semana alguma.
  - O retrato vem do estado que o chamador passa (`inverse(before)`), não do banco. Por leitura: se esse estado estiver desatualizado, o desfazer perde mudanças feitas antes do passo, mesmo em ordem de pilha, e `restoreItemsIn` apaga fixos e atividades criados nesse intervalo.
  - Hoje nenhuma tela oferece esse desfazer; T-082 herdaria a falha. O código de `restoreManaged` é anterior a esta tarefa, mas o critério pede o inverso de cada caso.
  - Sugestão: usar o mesmo padrão de `restoreWeeks`, guardando antes e depois lidos dentro da transação, só dos registros tocados, e recusar com `UNDO_CONFLICT`. Acrescentar o teste "mudança no meio" para editar e "todas".

## Conferido por leitura e testes existentes

- Semanas passadas: `refreshSavedWeeksIn` as pula; "só esta ocorrência" recusa data passada (`WEEK_FROZEN`) e deixa intacta a metade do par que cai nela; inversos não as regravam. Na virada da semana, o inverso de editar devolve o cadastro e mantém a semana que passou como estava.
- "Só esta ocorrência": grava só a semana exibida (duas, no par que cruza a semana); a seguinte continua derivada do cadastro. O inverso apaga a semana que o passo criou e recusa se ela mudou.
- Par noturno: editar e remover agem nas duas metades; a supressão leva a mesma noite.
- "Precisa reajustar": marca sem mover nem apagar; sai quando o fixo deixa de cobrir ou a ocorrência é suprimida.
- Atomicidade: mudança no cadastro e nas semanas na mesma transação.
- Aba somente leitura: toda gravação passa pelo banco com o bloqueio; testados suprimir, remover e editar fixo. `removeActivity` e os inversos foram conferidos só por leitura.

## Menores

- **M1. Fixo simples suprimido que vira par ganha a madrugada seguinte.** Suprimir quarta (18-23) e editar para 22h-06h mantém a quarta suprimida, mas mostra a quinta 00:00-06:00 da mesma noite (sonda). Sem perda de dado.
- **M2. Faltam testes** de aba somente leitura para `removeActivity` e inversos, e de inverso depois da virada da semana.
- **M3. Atividade arquivada mantém o tipo "em uso".** Remover o tipo pede destino mesmo sem nenhum item visível dele (por leitura). Sem perda de dado.
- **M4. RN-63 ficou desatualizada.** Ainda diz que remover atividade remove todas as sessões; o DATA_MODEL e o código preservam as de semanas passadas. Alinhar com `business-product`.

## O que a T-048 precisa saber

- "Todas" de atividade funciona também com histórico: o registro fica `archived`. Telas de cadastro e de escolha usam `listActivities` (só ativas); só a exibição do histórico usa `listAllActivities`.
- "Só esta ocorrência": fixo usa `removeFixedOccurrenceUseCase(deps, id, data exibida)`; atividade usa `removeSavedSession`, que conta como ajuste (`adjustDelta` 1, RN-28).
- Em semana passada, não oferecer "só esta ocorrência".
- O desfazer pode recusar com `UNDO_CONFLICT`, `WEEK_FROZEN` ou `LIMIT_REACHED`: mostrar mensagem.
- Para a T-057 (exportar e importar): as arquivadas não contam no limite de 40, então o total de registros pode passar de 40.

## Resolução

| Item | Decisão | Evidência |
|---|---|---|
| G1 | Resolvido | Atividade com sessão em semana passada é arquivada (`archived`), sem apagar a passada; atual e futuras ficam sem ela; desfazer devolve. Testes "remover \"todas\" de atividade com sessão em semana passada" em `tests/unit/item-occurrence.test.ts` |
| G2 | Resolvido | O inverso lê antes e depois dentro da transação, devolve só o tocado e recusa com `UNDO_CONFLICT`. Testes "desfazer não sobrescreve mudança posterior" no mesmo arquivo |
| M1 | Em aberto | - |
| M2 | Em aberto | - |
| M3 | Em aberto | - |
| M4 | Em aberto | - |
