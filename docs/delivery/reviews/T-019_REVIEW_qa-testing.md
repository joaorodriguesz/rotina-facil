# T-019 — Revisão de qa-testing

Veredito: aprovado

Revisor: `qa-testing` (não é o dono; dono = `engineering`). Branch `task/t-019-tipos-de-rotina-dominio-e-persistencia-i`, `git diff main...HEAD` (14 arquivos, sem `package.json` nem lockfile alterados: nenhuma dependência nova). Data: 2026-12-21.

## O que foi verificado (evidência real desta sessão)
| Comando | Resultado |
|---|---|
| `npm ci --ignore-scripts` | ok, 0 vulnerabilidades |
| `npm run typecheck` / `npm run build` | ok (CSP injetada em `dist\index.html`) |
| `npm run test:unit` | 17 arquivos, 354 testes passando |
| `npm run test:unit-node` | 19 passando, 0 falhas |
| `npm run check:static` | exit 0: `check-layers` OK (42 arquivos, 0 violações), `check-sinks` OK, `check-icons` OK, `check-trace` OK (42 pendentes, RN-41 saiu da lista) |
| `npm run check:static:selftest` | OK (76 verificações em 17 regras) |
| `npm run check:ux` | ok, 24 frases |
| `npm run test:coverage` | linhas 98,93%, branches 90,26%; `routine-types.ts` 100% linhas; `types-repository.ts` 100% linhas, 73% branches (registro, sem limite) |

Critério de T-019 contra o código:
- Cinco iniciais do catálogo de T-004 e um único "Outros" `isDefault`; I-12 conferida na leitura (`INCONSISTENT_RECORD`). OK.
- Máximo 10: o 10º passa e o 11º dá `LIMIT_REACHED` (unitário e pelo repositório). OK.
- Nome 1..30 pontos de código (emoji x30 passa, x31 falha), NFC e aparado exigidos, unicidade sem caixa. Testes meus (arquivo fora do repositório) confirmaram: `IDIOMAS`/`Idiomas`, `ÁRVORE`/`árvore`, emoji repetido = `DUPLICATE_NAME`; ` x` e NFD recusados. Acento diferente conta como nome diferente (correto para RN-41, só caixa).
- Janelas: até 4, grade de 15, em ordem, encostar vale, sobrepor não. Testado. OK.
- Remoção: "Outros" protegido; em uso exige destino; destino inexistente ou igual ao removido = `DESTINATION_INVALID`; reatribui fixos e atividades e limpa o lembrete do removido (M8 de T-018) na mesma transação. Meu teste: com 4 removíveis removidos, sobra só "Outros" e ele não sai; não existe como remover o último tipo.
- Atomicidade: sabotei uma atividade (`createdAt` futuro) para forçar falha DEPOIS de o fixo já ter sido regravado; resultado `INVALID_RECORD`, o fixo continuou no tipo antigo e os 5 tipos intactos. Rollback correto.
- Inverso: `restoreTypesState` volta registro a registro com os mesmos carimbos; meu teste de `restore(before)` devolveu estado `toEqual` ao anterior, e o ID do tipo desfeito não é reutilizado (próximo criado = 7).
- Camadas: `app` -> `persistence`/`domain`, sem DOM; `check-layers` limpo.
- Rastreabilidade: RN-41 cobre todas as alíneas da regra com títulos próprios (criar, renomear, recolorir/ícone, máximo 10 com o 11º, nomes únicos sem caixa); a retirada de RN-41 de `trace-pending.json` é honesta. `RN-12a`, `RN-40a`, `RN-42a` são parciais e assim ficam; nenhum título cita RN-12/40/42/43 sem alínea. Sem citação falsa.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: **nenhuma tarefa do backlog é dona da reatribuição de `tasks.typeId`.** DATA_MODEL "Remover tipo" passo 4 e I-02 incluem `tasks`; o README e o CHANGELOG deixam só semanas (T-029) e subrotina (T-050) como extensões, e T-046 (tarefas do dia) não menciona remoção de tipo. Hoje `removeType` responde `TYPE_REFERENCED` para tarefa com o tipo. Quando T-046 existir, a pessoa com uma tarefa daquele tipo nunca conseguirá remover o tipo, mesmo escolhendo destino (beco sem saída, contra RN-42/RF-12). O `Tx` e o store `tasks` já existem, então reatribuir aqui custa poucas linhas (`reassignType` já é genérico em tipo de item; tarefa tem `typeId` nulo, tratar). | Resolvido (commits 6e3c048 e 059b619): `removeType` reatribui `tasks.typeId` (tarefa sem tipo não é tocada), `TypesState` inclui `tasks` e o inverso as restaura. Reavaliado: 5 tarefas (do tipo, sem tipo, de outro tipo) só mudam as do tipo; inverso e refazer dão `toEqual`; só tarefa em uso exige destino. |
| M1 | menor: relógio atrás do carimbo. Meu teste: remover tipo com `now` menor que o `createdAt` de um fixo em uso falha com `INVALID_RECORD`/`INCONSISTENT_FIELDS` em `updatedAt` (I-13) e bloqueia a remoção. Acontece se a pessoa corrigir a hora do aparelho para trás. Sugestão: `updatedAt = max(now, item.updatedAt)` na reatribuição. | Resolvido (6e3c048): `updatedAt = max(now, anterior)`. Reavaliado com `now` 1000 s atrás: remoção ok e `updatedAt >= createdAt` |
| M2 | menor, dúvida 2 (`updatedAt` na reatribuição): manter. Reatribuir é edição do item, I-13 pede `createdAt <= updatedAt` e o carimbo novo é o que a UI usa para "alterado". Só as cópias congeladas das semanas NÃO tocam `updatedAt` (D-49), o que o README já diz. Registrar a decisão num comentário. | — |
| M3 | menor, dúvida 3 (`adjustDelta` 0): correto. D-25 diz que editar tipo e fixo não conta como ajuste, e o inverso devolve `0 - 0` sem `-0` (testado). | — |
| M4 | menor, dúvida 4 (nomes pt-BR em constante): aceitável. `INITIAL_NAMES` é dado gravado e editável, não texto de interface; o teste cobre os nomes. Quando T-030 trouxer i18n, estes cinco continuam dado da pessoa. Registrar isso no comentário para ninguém "traduzir" a constante. | — |
| M5 | menor, dúvida 1 e `TYPE_REFERENCED` para semanas e subrotina: aceitável agora. Nada grava `weeks` nem `subroutine_items` antes de T-029 e T-050 (ambas dependem de T-019 e já trazem a extensão no critério), a recusa é segura (nada muda, I-02 preservada) e é testada nos três stores. Para tarefas, ver G1. | — |
| M6 | menor: `restoreTypesState` apaga os tipos que não estavam no `before` sem checar referências; só é seguro com desfazer em ordem inversa (pilha, RF-17). Um desfazer fora de ordem poderia deixar fixo apontando para tipo apagado. Registrar a premissa na documentação do caso de uso (T-029/T-024 também usarão a pilha). | — |
| M7 | menor: nome com espaço nas pontas ou NFD é recusado, não normalizado. Correto para a camada de dados, mas T-036 precisa aparar/normalizar antes de chamar o caso de uso, senão "Idiomas " vira erro para a pessoa. Anotar em T-036. | — |

## Tabela de resolução
| Item | Quem | Situação |
|---|---|---|
| G1 | engineering | Resolvido e reavaliado |
| M1 | engineering | Resolvido e reavaliado |
| M2..M7 | engineering | Informativos; M6 e M7 virar nota na doc/T-036 |

Reavaliação após os commits 6e3c048 e 059b619: `typecheck`, `build`, `test:unit` (356 passando) e `check:static` (exit 0) verdes. Não consegui forçar uma falha de gravação só na etapa das tarefas (leitura corrompida aborta antes); a atomicidade segue provada pelo teste anterior com atividade e pelo `abort` de `runTransaction`.
