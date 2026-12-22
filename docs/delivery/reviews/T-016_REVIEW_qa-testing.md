# T-016 — Revisão de qa-testing

Veredito: aprovado

Revisor: qa-testing (não é o dono; dono: engineering). Branch `task/t-016-forma-do-caso-de-uso-execucao-inverso-co`, `git diff main...HEAD` (7 arquivos: use-case.ts, store.ts, index.ts, app-store.test.ts, README, CHANGELOG, backlog).

## O que foi verificado
- Interface `UseCase` (`run`, `inverse`, `adjustDelta`, uma ação = um passo) e `createStore` (`subscribe` com cancelamento idempotente, `editing`, `execute`): conforme o critério de T-016, D-25, RF-17 e NFR-19. Erro em `run` não muda o estado nem notifica (teste do dono e teste meu). Sem `-0` no inverso. Sem pilha de desfazer nem UI.
- Camadas: `app` só importa `app`; `check:static` verde (check-layers, sinks, icons, trace). Sem `package.json`/lock alterados: nenhuma dependência nova.
- Rastreabilidade: o diff não cita RN-64 nos testes; RN-64 segue em `docs/quality/trace-pending.json`. Correto. O README exige inverso e `adjustDelta` em todo caso de uso futuro (T-019, T-024, T-029, T-040, T-046, T-047).
- Execução real (`npm ci --ignore-scripts`: 0 vulnerabilidades): `typecheck` ok; `build` ok; `test:unit` 9 arquivos, 158 testes passando; `test:unit-node` 19 passando; `check:static` ok (22 arquivos, 0 violações; check-trace: 43 RN pendentes, aviso esperado); `check:static:selftest` ok (76 verificações em 17 regras); `check:ux` ok (24 frases).
- Tentei quebrar o store com testes meus em arquivo temporário (copiado para `tests/unit/` só para rodar e removido; `git status` limpo). Resultado: dois defeitos reais (G1, G2).

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: dois `execute` assíncronos simultâneos perdem atualização. Reproduzido: estado 0; A (`+1`, 20 ms) e B (`+10`, 5 ms) disparados juntos terminam com estado 1 (esperado 11), porque cada um calcula `run(before)` sobre o estado capturado na chamada e o último a terminar sobrescreve o outro. O `inverse` de cada um também é calculado sobre o `before` velho, então desfazer B restaura um estado que nunca existiu em ordem. O relato diz que não há fila e deixa para T-082, mas o risco é real e já nasce na T-019/T-024: `run` grava no IndexedDB (assíncrono) e dois toques rápidos (mover, duração) bastam. Viola "uma ação = um passo" e o inverso correto de RF-17; T-082 só liga a pilha e depende de o store já ser correto. Correção pequena e local: serializar `execute` numa cadeia de promessas (lê `state` só quando chega a vez) e teste de dois `execute` simultâneos com ordem e estado final; se preferir recusar em vez de enfileirar, documentar e testar. | Resolvido: commit 5a49139 serializa `execute` em fila de promessas. Reavaliado: cenário 0, +1 lento, +10 rápido termina em 11 e o inverso de B volta a 1; falha no meio da fila rejeita só aquela e as demais cumprem, ouvinte avisado 2 vezes; 3 `execute` chamados de dentro de ouvinte e 5000 em sequência terminam corretos |
| G2 | grave: ouvinte que lança quebra `execute` e `setEditing`. Reproduzido: com um ouvinte que lança e outro depois dele, o estado muda (e o `run` já gravou), mas `execute` rejeita com o erro do ouvinte, o chamador perde o `inverse` (a ação ocorreu e não pode ser desfeita) e o segundo ouvinte nunca é avisado. Um erro de interface passa por falha de gravação. Correção: isolar cada ouvinte (try/catch por ouvinte, repassar o erro de forma assíncrona ou a um gancho de diagnóstico sem dado pessoal) e testar que `execute` resolve e os demais ouvintes recebem o aviso. | Resolvido: commit 5a49139 isola cada ouvinte com try/catch e `onListenerError` (gancho que também lançando não quebra a store). Reavaliado: `execute` e `setEditing` resolvem, o 2º ouvinte é avisado, o gancho é chamado |
| M1 | menor: `inverse(before)` roda antes de `run`; se lançar, `execute` rejeita sem mudar nada (correto), mas isso não tem teste nem está dito no comentário da interface. Acrescentar teste. | Tratado em 5a49139 (testes M1..M4; 167 testes passam) |
| M2 | menor: notificação por reentrância (ouvinte que chama `execute` ou `setEditing` dentro do aviso) funciona por snapshot da lista, mas os ouvintes seguintes podem receber estados fora de ordem (o aninhado antes do atual). Não há teste; definir e testar a ordem (ex.: entregar sempre o estado mais recente) junto com a correção de G1. | Tratado em 5a49139 (testes M1..M4; 167 testes passam) |
| M3 | menor: `run` que devolve `undefined` (erro de tipo em JS) grava `undefined` no estado sem erro. Só TypeScript protege; aceitável, vale registrar. | Tratado em 5a49139 (testes M1..M4; 167 testes passam) |
| M4 | menor: os testes do dono não cobrem `Promise` rejeitada de `run` assíncrono (só `throw` síncrono) nem o cancelamento dentro do aviso para um ouvinte já passado. Acrescentar o caso assíncrono. | Tratado em 5a49139 (testes M1..M4; 167 testes passam) |

## Tabela de resolução
| Item | Estado | Exigência para aprovar |
|---|---|---|
| G1 | Resolvido | Fila verificada de forma independente |
| G2 | Resolvido | Ouvintes isolados verificados de forma independente |
| M1..M4 | Opcional | Podem ir para T-082 ou para a próxima tarefa de `app` |

Reavaliação após 5a49139: `typecheck`, `test:unit` (9 arquivos, 167 testes), `check:static` e `build` passam. Testes meus temporários (removidos; repo limpo): ok.

- M5 (menor, novo): se o `run` de um caso de uso aguardar `execute` da mesma store, há deadlock (a fila espera por si mesma; reproduzido, 300 ms sem terminar). É consequência inerente da fila, mas não está documentado em `UseCase`/README. Documentar que um caso de uso nunca chama `execute` da mesma store (composição vai dentro de um único `run`), ou tratar em T-082. Não bloqueia.

Aprovado: G1 e G2 resolvidos; forma, camadas, RN-64 pendente, sem dependência e README seguem atendidos.
