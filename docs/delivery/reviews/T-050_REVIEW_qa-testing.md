# Revisão de QA — T-050 (commit 101d409, reavaliado em 8ace60a)

- **Revisor:** qa-testing
- **Data:** 2026-12-23
- **Escopo:** `git diff main...HEAD` contra a linha T-050 do TASK_BACKLOG, RF-25, RN-77, RN-78, D-49 e I-02/I-08 do DATA_MODEL. Foco em desfazer, atomicidade, perda de dados e validação.
- **Método:** leitura do código e dos testes. Os cenários de G1, M1, M2 e M3 foram reproduzidos com um teste temporário (Vitest + `fake-indexeddb`) numa cópia de `src/` e `tests/` fora do repositório. A suíte do projeto não foi reexecutada (o orquestrador já a tinha rodado). Nada verificado em navegador real. Nenhum código alterado.

## Veredito

Veredito: aprovado

**Reavaliação do commit 8ace60a (`git diff 101d409 8ace60a`): G1, M1, M2 e M3 corrigidos; M4 aceito e adiado para a T-051** (informado pelo coordenador). A primeira avaliação (101d409) reprovou a tarefa; as seções "Graves" e "Menores" abaixo descrevem aquele commit. Reavaliado só o que foi apontado:

- **G1:** `removeType` registra em `moved` os itens movidos, lidos na própria transação, e o desfazer usa só esses, com origem e destino renumerados por `placeItems`. Reproduções repetidas: em A, o tipo 3 volta como `b`, `a`, `c` e o tipo 5 fica com `x`; em B, o tipo 3 volta com `a`, `b` e o tipo 5 fica `y` (1), `x` (2), sem posição repetida.
- **M1:** o desfazer de "adicionar" fora de ordem agora é recusado (`CHANGED`).
- **M2:** o desfazer de "criar tipo" com item é recusado (`TYPE_REFERENCED`) e o tipo permanece; o refazer da remoção é coberto pelo teste novo.
- **M3:** tipo inexistente devolve `TYPE_NOT_FOUND`.

Evidência: `subroutine-usecases.test.ts` e `types-usecases.test.ts` com 35 testes passando; `tsc --noEmit` sem erros; cenários de A, B, M1, M2 e M3 repetidos com o teste temporário numa cópia fora do repositório (o de M1 agora termina em recusa, como esperado). Suíte completa e E2E não reexecutados nesta reavaliação.

## Graves

- **G1. Desfazer "remover tipo" restaura a subrotina a partir de um retrato desatualizado.** `restoreTypes(deps, before)` usa o estado da store de tipos, e a subrotina é alterada por outra store (`Store<Items>`), que não atualiza esse retrato. `restoreTypesState` devolve `typeId`, `position` e `updatedAt` do retrato e não confere o resultado (`src/persistence/repositories/types-repository.ts`, laço "Subrotina").
  - **Reprodução A (desfazer em ordem de pilha):** tipo 5 com `x`; tipo 3 com `a`, `b`. Carregar a store de tipos. Subir `b` e adicionar `c` no tipo 3. Remover o tipo 3 com destino 5 e desfazer em seguida.
    - Esperado: tipo 3 = `b`, `a`, `c`; tipo 5 = `x`.
    - Obtido: tipo 3 = `a`, `b`; tipo 5 = `x` (posição 1), `c` (posição 4).
    - A reordenação da pessoa se perde, `c` não volta para o tipo de origem e o destino fica com lacuna.
  - **Reprodução B (mexer no destino antes de desfazer):** tipo 5 com `x`; tipo 3 com `a`, `b`. Remover o tipo 3 com destino 5, adicionar `y` ao tipo 5, subir `y` até o topo e desfazer.
    - Obtido: `x` e `y`, ambos na posição 1 do tipo 5. Viola I-08 (regra dura). Pela regra de I-08, a importação rejeitaria um arquivo exportado nesse estado (inferência: exportação e importação ainda não existem).
    - B está fora da premissa de pilha documentada em `removeTypeUseCase`; A não está.
  - **Correção sugerida:** fazer `removeType` devolver os itens movidos, lidos dentro da própria transação (como já faz `replaced` para as cópias de semana), e desfazer a partir deles. Ao repor, renumerar origem e destino em 1..n, ou recusar como o inverso dos itens faz. Cobrir A e B em teste. O teste atual de D-49 só desfaz com o retrato recém-carregado e sem mudança intermediária.

## Menores

- **M1. Desfazer "adicionar" fora de ordem deixa lacuna.** Adicionar `a`, adicionar `b`, desfazer a primeira adição: sobra `b` na posição 2. `canRestore` só confere tipos com registro reposto e posições repetidas, não a sequência 1..n, embora o cabeçalho do arquivo diga que recusa o que quebraria a ordem (I-08). Adicionar, remover ou reordenar depois renumera. Sugestão: recusar ou renumerar também quando o passo só apaga.
- **M2. Desfazer "criar tipo" deixa item órfão.** Criar tipo, adicionar item a ele pela store da subrotina e desfazer a criação: o tipo é apagado e o item continua apontando para ele (I-02). O mesmo vale para refazer uma remoção depois de adicionar item ao tipo restaurado. Só ocorre fora da ordem de pilha, mas os casos de uso desta tarefa tornam o cenário possível para a subrotina. Sugestão: `restoreTypesState` recusar apagar tipo que ainda tem item.
- **M3. Tipo inexistente vira erro de armazenamento.** `addSubroutineItemUseCase(deps, 99, 'z')` lança `code: 'STORAGE'` (o `error` traz `DANGLING_REF` em `typeId`). `requireType` devolve `Result` de falha e `commit` converte toda falha em `STORAGE`. A T-051 mostraria "não consegui salvar" para um tipo removido. O teste confere só `error.issues`, não o `code`.
- **M4. "Desmarcar todos" (RN-78) sem tarefa.** A regra pede a ação manual com confirmação. O README diz que falta, mas as linhas T-050 e T-051 do backlog não a citam. Não é falha do aceite da T-050; registrar na T-051 ou numa tarefa própria.

## Conferido sem achado

- Limite de 30: o 31º é recusado sem gravar; remover tipo confere o espaço antes de qualquer gravação; 30 exatos cabem.
- Atomicidade: cada ação e a remoção de tipo rodam numa só transação; erro de regra ou de banco aborta tudo.
- Validação: vazio, só invisível e 81 pontos de código dão erro no campo `text`; 80 é aceito.
- Virada de semana: o item não tem chave de semana; estado e ordem persistem ao reabrir o banco.
- Sem duração nem cronômetro no registro; sem mudança de esquema do banco.
- Remover e reordenar renumeram 1..n; o inverso dos itens recusa se o item mudou depois ou se passaria de 30.

## Resolução

| ID | Severidade | Situação | Ação esperada |
|---|---|---|---|
| G1 | Grave | Resolvido | `removeType` devolve os itens movidos lidos na transação; o desfazer e o refazer usam só eles e deixam origem e destino em 1..n; testes das reproduções A e B |
| M1 | Menor | Resolvido | O inverso recusa (`CHANGED`) se a lista não ficar em 1..n, também quando só apaga; com teste |
| M2 | Menor | Resolvido | `restoreTypesState` recusa (`TYPE_REFERENCED`) apagar tipo com item, sem gravar nada; teste de desfazer "criar" e de refazer remoção |
| M3 | Menor | Resolvido | Código `TYPE_NOT_FOUND`; com teste |
| M4 | Menor | Aceito | Fora desta correção e do aceite da T-050; o README já diz que falta. Pendente: registrar na T-051 ou em tarefa própria |
