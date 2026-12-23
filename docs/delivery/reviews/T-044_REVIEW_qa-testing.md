# Revisão de QA — T-044 (commit 332c7c4)

- **Revisor:** qa-testing
- **Data:** 2026-12-23
- **Escopo:** `git diff main..HEAD` contra a linha T-044 do TASK_BACKLOG, RN-75, RN-76 e SEC-32, com foco em perda de dados e app travado.
- **Método:** leitura do código e dos testes. Nenhum teste foi executado nesta revisão (o orquestrador já havia rodado). Nada foi verificado em aparelho real.

## Veredito

Veredito: aprovado

**Aprovado com ressalvas. Nenhum grave.** M1 é uma parte do critério de aceite que só se completa quando a exportação existir.

## Conferido por leitura

- Toda gravação passa por `runTransaction` com os ganchos de `appDb`, que espera o papel de escritora antes de abrir o banco. `openDb` não tem outro chamador no app.
- Aba somente leitura: a transação `readwrite` é recusada antes de ser aberta. Os formulários mantêm o que foi digitado.
- Fechar ou recarregar solta o lock com a página; a espera de 500 ms cobre o recarregamento.
- Service worker sem `skipWaiting`: este diff não cria troca de versão com abas abertas.
- Falta de espaço: a transação aborta inteira, nada é apagado, o aviso aparece.

## Graves

Nenhum.

## Menores

- **M1. "Oferecer exportar" ainda não é cumprido.** `StorageNotice` tem `onExport`, mas `App.tsx` não passa nada; o texto informa isso com honestidade. As linhas T-054 e T-058 do backlog não mencionam ligar esse gancho. Sugestão: acrescentar ao critério de T-058 e registrar o critério de T-044 como parcial.
- **M2. Falso "somente leitura" com uma só aba (hipótese, não reproduzida).** Em `single-writer.ts`, se o temporizador de 500 ms vencer antes de o lock livre ser concedido (aparelho lento, thread principal ocupada na abertura), o pedido é abortado. Recarregar recupera; não há perda. Sugestão: antes de desistir, conferir `navigator.locks.query()` ou pedir primeiro com `ifAvailable`.
- **M3. App instalado com a aba do navegador ainda aberta.** No Android é esperado que os dois compartilhem o lock (não verificado em aparelho): o app recém-instalado abre somente leitura se a aba ficou em segundo plano. Segue RN-75, mas o texto fala só em "outra aba" e a pessoa pode não associar ao Chrome. Sugestão: "outra aba ou janela (inclusive no navegador)" e incluir o caso no roteiro de aparelho real.
- **M4. "Recarregar" descarta o que foi digitado.** Na aba somente leitura é possível preencher formulário ou revisão inteiros; o botão do aviso recarrega sem confirmar e o rascunho em memória se perde, mesmo que a outra aba continue aberta.
- **M5. `persist()` é disparado por abrir uma tela.** `seedInitialTypes` usa `readwrite` mesmo sem gravar; com itens já existentes, abrir Tipos chama `afterWrite` e daí `persist()`. Há uso real, então SEC-32 não é violado no Chrome e no Safari, mas não há gesto; no Firefox (só desenvolvimento, D-31) pode surgir pedido ao abrir e repetir a cada sessão enquanto negado. O E2E não cobre abertura com itens já gravados.
- **M6. Mensagem genérica fora dos três formulários.** Semana, ajuste, itens (remover) e desfazer não tratam `READ_ONLY` nem `STORAGE_FULL` de forma específica: mostram falha genérica, e o aviso correto fica no topo, possivelmente fora da área visível.
- **M7. Alternativa sem Web Locks é frágil.** Duas abas abertas ao mesmo tempo (restauração de sessão) viram ambas escritoras, assim como quando a escritora está congelada e não responde. Os navegadores de D-31 devem usar Web Locks (suporte não verificado hoje). As mensagens `writer-query` e `writer-present` usam o canal `rf-channel` fora da lista fechada de `persistence/channel.ts` (SEC-07).

## Resolução

| Item | Decisão | Evidência |
|---|---|---|
| M1 | | |
| M2 | Corrigido: a resposta do próprio lock decide (`ifAvailable`); a espera só existe com o lock ocupado e termina em nova pergunta ao lock | `tests/unit/storage-status.test.ts`, lock lento |
| M3 | | |
| M4 | | |
| M5 | | |
| M6 | | |
| M7 | | |
