# T-065 — Revisão de Engenharia

> Branch `task/t-065-e2e-offline-completo-com-servidor-que-re` (commit `17b999e`), `git diff main...HEAD`: só testes e documentação.
> Aceite: linha T-065 de `docs/planning/TASK_BACKLOG.md`. Data: 2026-12-23. Nenhum código alterado, nenhum commit.

## Evidência
- Suíte não repetida. `.factory/test-runs/2026-12-23T20-18-23Z.json`: mesmo commit, árvore limpa, `passed: true`, E2E 162/162 em 2,2 min (limite da suíte: 300 s).
- Sonda da rede (script temporário fora do repositório; Playwright 1.66.1, Edge, Windows), com o servidor **ligado** e `setOffline(true)`: um `fetch` feito de dentro do service worker falhou, e o pedido apareceu no `context.on('request')`. O corte alcança o service worker, e o `outside` o enxerga.
- **Não verificado:** execução em Linux/Chrome (a avaliação é por leitura), CI no GitHub, aparelho real, HTTPS.

## Conferências pedidas
| Ponto | Resultado |
|---|---|
| Rede cortada de fato | Sim. `server.stop()` fecha servidor e conexões, a falha de um pedido fora do pré-cache é afirmada antes do `setOffline(true)`, e há a sonda acima |
| Testes afirmam dados | Sim no principal: nomes acessíveis com dia e horário, contagens, ordem das tarefas, texto de "Não coube", comparação do Cache Storage. Lacunas em M1 e M2 |
| Tempo e fonte no Linux | Nada que eu espere quebrar: relógio fixo, datas vindas do próprio app, ações por teclado, sem medida de tela nem captura. O `addFixed` trocou clique no texto por `Space` no checkbox |
| SW sem `eval` | Conferido sobre o `sw.js` publicado |
| Faixa registrada | `TEST_STRATEGY.md` seção 5.1, com o que não é coberto |

O M1 da revisão da T-064 (uso do app só com navegação) fica resolvido: `pwa-flows` compara o cache depois de gravar dados.

## Graves
Nenhum.

## Menores
- **M1 — Parte do que se grava não é reconferida depois de recarregar.** O cabeçalho de `pwa-flows.spec.ts` diz que o gravado continua depois de recarregar e de outra janela. No segundo fluxo, depois disso só se conferem o tipo "Idiomas" e a tarefa "Comprar caderno". Não são relidos: a edição do fixo "Inglês" para 08:00, a remoção só daquela ocorrência e "Pagar boleto" concluída. Também não se afirma que "Inglês" ficou com o tipo "Idiomas". Sugestão: após o `reopen`, ir à semana e conferir a ocorrência ausente na atual e presente na seguinte.
- **M2 — O comentário promete gravação na segunda janela que não ocorre.** "fechada a primeira, vê tudo e grava" (`pwa-flows.spec.ts`, bloco RF-18): o teste vê o aviso de só leitura sumir e lê "Idiomas", mas não grava nada. Criar uma tarefa na segunda janela e conferi-la, ou tirar "e grava".
- **M3 — Fluxos entregues sem passagem pelo service worker.** Renomear e remover tipo, "Todas" em editar/remover e armazenamento cheio ficam só nos E2E com rede cortada. Está declarado em 5.1; fica o registro de que o aceite ("fluxos já entregues") é atendido com essas exceções. Em "Meu uso" só se afirmam título e estado da proteção.

## Tabela de resolução
| Achado | Situação | Destino |
|---|---|---|
| M1 | Aberto (sem bloqueio) | T-065, antes da mesclagem, ou próxima tarefa que tocar o spec |
| M2 | Aberto (sem bloqueio) | idem |
| M3 | Aceito como limitação documentada | — |

Veredito: aprovado
