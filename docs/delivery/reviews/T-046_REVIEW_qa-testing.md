# Revisão de QA — T-046 (commit 997facf)

- **Revisor:** qa-testing
- **Data:** 2026-12-23
- **Escopo:** `git diff main..HEAD` contra a linha T-046 do TASK_BACKLOG, RN-50..54 e RN-61, com foco em perda de dados (limpeza de 90 dias, mover para hoje, desfazer, aba somente leitura), datas na virada do dia e a mudança no teste de teclado de `tests/e2e/shell.spec.ts`.
- **Método:** leitura do código e dos testes, mais uma sonda temporária em Vitest para o inverso da criação (arquivo removido depois; `git status` limpo antes deste relatório). Suíte E2E e suíte completa não executadas (o orquestrador já havia rodado). Nada verificado em navegador ou aparelho real.

## Veredito

Veredito: aprovado

**Reavaliação do commit d87838b (`git diff 997facf..d87838b`): G1, M1, M2 e M3 corrigidos.** A primeira avaliação (997facf) reprovou a tarefa por G1; o texto abaixo descreve aquele commit. Conferido por leitura do diff; rodei só `tests/unit/tasks.test.ts` (12 passando) e `tsc --noEmit` (sem erros). Os E2E não foram executados nesta reavaliação. M4 a M7 seguem abertos, sem bloquear.

## Graves

- **G1. O inverso de "criar tarefa" sempre recusa.** `restore` compara os registros com `JSON.stringify` (`src/app/usecases/task-use-cases.ts`, `same`). Na criação, `after` é montado em outra ordem de chaves (`title`, `date`, `start`, `minutes`, `id`, ...) que a do registro decodificado do banco (`id`, `title`, `date`, `typeId`, ...), então a comparação nunca bate.
  - Reprodução: `const r = await saveTask(null, {title:'x', date:'2025-12-20', start:null, minutes:null}, opt); await r.undo();` sem nenhuma outra mudança. Esperado: `'undone'` e nenhuma tarefa. Obtido: `'NO_CHANGE'` e a tarefa continua.
  - Impacto: o critério "casos de uso devolvem o inverso" não é atendido para a criação (RF-17) e T-082 herdaria a falha. A tela atual não oferece desfazer na criação, então hoje não há perda de dado nem efeito visível.
  - Por que passou: o único teste que chama esse inverso ("o inverso recusa se a tarefa mudou depois") espera a recusa, que aconteceria de qualquer forma.
  - Sugestão: em `commit`, guardar como `after` o valor devolvido por `tx.put` (já decodificado), ou comparar sem depender da ordem das chaves. Acrescentar o teste "criar e desfazer sem mudança no meio".

## Conferido por leitura

- Limpeza (RN-53): nada é apagado sem aviso gravado há 7 dias; só o lote avisado, concluído há 90 dias ou mais; pendente nunca entra; desmarcar tira do lote. A transação de apagar relê tarefas e aviso. Relógio atrasado só adia a remoção.
- Aba somente leitura: `appDb` espera o papel de escritora antes de abrir o banco, e toda gravação passa pelos ganchos. Não achei caminho que grave ou apague.
- `askPersistence` passou a ler e regravar `kv/device` na mesma transação, sem apagar `cleanup`.
- Mover para hoje: mantém o horário se livre de fixos, senão retira e avisa; vai para o fim da ordem; tem inverso. Não migra sozinho.
- Remover, descartar, editar, concluir e reordenar: o inverso repõe o registro e recusa se ele mudou depois. RN-61 (sem confirmação, com "Desfazer") atendida.
- **Teclado em `shell.spec.ts`: não enfraqueceu.** O `main` inerte equivale à tela vazia que o teste usava antes: continuam provados a ordem dos cinco destinos, o foco visível e o Enter. O teste não provava, antes nem agora, a passagem do Tab pelo conteúdo.

## Menores

- **M1. Aviso gravado sem ter sido visto.** `loadHomeTasks` grava o prazo antes de o Início desenhar, e a seção só aparece se a semana também carregar (`view && day`). Com falha persistente ao ler a semana, as concluídas são apagadas 7 dias depois sem o aviso ter aparecido. Sugestão: gravar o aviso quando ele for de fato desenhado. É o menor com risco de perda de dado.
- **M2. Virada do dia descarta o texto digitado.** `<TaskForm key={date}>` remonta o formulário quando "hoje" muda, inclusive ao voltar o app à frente no dia seguinte.
- **M3. Até 30 s depois da meia-noite, a tela ainda usa ontem** (`useNow`): uma tarefa criada nesse intervalo nasce na véspera e cai em "Pendentes". Sugestão: quando `viewed` é nulo, usar `localNow().date` ao salvar.
- **M4. Início pode mostrar aviso já cumprido.** A leitura do Início começa antes de `purgeDoneTasks`; no dia da remoção pode aparecer "será apagada em 1 dia(s)" até a próxima releitura (por leitura, não reproduzido).
- **M5. "Mover para hoje" não avisa quando o horário mantido cai sobre uma sessão** (RN-51 permite "com aviso").
- **M6. Horário digitado pela metade** vira vazio no campo `time`, e a tarefa é salva sem horário, sem mensagem (por leitura).
- **M7. Texto do aviso sem "exporte se quiser"** (RN-53). Coerente enquanto não há exportação; incluir em T-058.

## Resolução

| Item | Decisão | Evidência |
|---|---|---|
| G1 | Corrigido: o passo guarda como `after` o registro devolvido pela gravação | Teste "criar e desfazer sem mudança no meio remove a tarefa" (`tests/unit/tasks.test.ts`): falhou antes (`NO_CHANGE`) e passa depois |
| M1 | Corrigido: a leitura não grava; o aviso é gravado (`markCleanupShown`) quando o Início o desenha, com a página visível | Teste "aviso lido mas não desenhado não conta prazo" e E2E "concluídas com 90 dias" |
| M2 | Corrigido: o formulário de hoje não remonta na virada do dia | E2E "virada do dia com a tela aberta" |
| M3 | Corrigido: com "hoje" na tela, a data é resolvida ao salvar | E2E "virada do dia com a tela aberta" |
| M4 | Não corrigido: só exibição, sem risco de dados | - |
| M5 | Não corrigido: só falta um aviso, sem risco de dados | - |
| M6 | Não corrigido: a correção precisa de validação e mensagem próprias no campo | Em aberto |
| M7 | Adiado para a T-058, com a exportação | - |
