# T-035 — Revisão de QA (cadastro e edição manual por formulário)

Revisor: `qa-testing` (não é o dono). Alvo: `git diff main...HEAD` em `task/t-035-cadastro-e-edicao-manual-por-formulario-` (até 328e6bd).

Veredito: aprovado

## Verificado
- `npm run typecheck`, `build`, `check:static`: sem erros. `test:unit`: 38 arquivos, 1348 testes verdes. `test:e2e`: 30 verdes (inclui `review.spec.ts`: a extração para `ItemFields` não quebrou a revisão).
- Critérios da linha T-035: passos de 15 min; erro por campo; duração 15 min a 8 h; fim 24:00; aviso de sobreposição e confirmação de repetido (RN-05); E2E de criação. Sem interpretador e sem rede.
- Par noturno: editar e remover por qualquer metade age no par; par para bloco único e volta, com IDs mantidos; dom+outro dia tem teste (RN-66a, dias `[4,6]`, e o salvar por cima em "formulário (app/items)"). Sonda no navegador com dom+qua, criar e editar: `[2,6]` e `[0,3]`, corretos.
- Limite 60: virar par no 60º não grava nada (unitário). Limite 40: E2E.
- Remover atividade: uma transação; semana passada bloqueia tudo; semanas atual e futuras perdem as sessões; inverso devolve atividades e semanas iguais (unitário).
- Nome invisível (U+3164, U+200B) e com 81 caracteres: recusados. SEC-01: nome com marcação aparece como texto (E2E).
- Duplo clique real: grava uma vez (sonda). Sondas temporárias removidas; árvore sem alteração além deste arquivo.
- Não verificado: aparelho real (toque), leitor de tela, quota cheia na tela.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: `saveItem`/`removeItem` sem trava síncrona. Dois `click()` no mesmo ciclo gravam 2 fixos (sonda); o duplo clique real grava 1. Sugestão: `useRef` de "gravando". | — |
| M2 | menor: sair da tela durante a gravação (voltar ou barra) grava uma vez, mas ao terminar `toList()` puxa a pessoa de volta para "Meus itens" (sonda). Só redirecionar se o formulário ainda estiver montado. | — |
| M3 | menor: confirmação de remover fixo diz "de todas as semanas", mas a `fixedCopy` das semanas atual e futuras já gravadas não é renovada (RN-65). Hoje nenhuma tela grava semana; T-047 precisa renovar, marcar "precisa reajustar" (RN-62) e valer também para os casos de uso desta tarefa. Registrar no critério de T-047. | — |
| M4 | menor: atividade com sessão em semana passada nunca pode ser removida (`REFERENCED_BY_PAST_WEEK`). Sem efeito hoje; vira bloqueio de RN-63/RF-16 assim que houver semanas gravadas. O critério de T-047 não cobre: acrescentar (decidir arquivar ou aceitar referência congelada, com `business-product` e modelo de dados). | — |
| M5 | menor: `updateActivityUseCase` usa duas transações (grava, depois lê), contra o comentário "Cada `run` é UMA transação"; se a leitura falhar, a tela diz que falhou com o dado já gravado. | — |
| M6 | menor: janela fora dos três períodos aparece como "Qualquer horário" e não pode ser limpa (voltar a "Qualquer horário" restaura a antiga). Só alcançável por importação (T-057). | — |
| M7 | menor: sem teste de: remover atividade com falha no meio da transação; virar par no 60º pela tela; duplo clique; `otherFixed` (editar o par não avisa contra si mesmo). | — |

## Parecer nas dúvidas do dono
1. Virada D-73: aceitar; o formulário usa a mesma regra da revisão e a mensagem explica; turnos fora dela (ex.: 16h-01h) exigem dois itens, e a D-73 foi escrita para o interpretador, então registrar com `business-product`.
2. Sem total semanal: aceitar; o modelo grava só vezes e duração (RN-11, RN-14 é da leitura de texto); o mockup 12 cita o total, anotar a divergência.
3. Atividade de semana passada não removível: aceitável só nesta tarefa; resolver em T-047 (M4).
4. Cópia das semanas não renovada (RN-62): aceitar e levar a T-047; não está no critério de T-035 (M3).
5. Sobreposição com T-047/048: aceitável; T-047 deve estender estes casos de uso ("só esta ocorrência", cópia, reajuste) e T-048 reutilizar a tela, sem duplicar.
6. Sair descarta sem avisar: aceitar; formulário curto e nenhum requisito pede aviso.
7. Mockup: divergências aceitáveis (seletor de tipo no lugar de chips, vai para "Meus itens" e não à Semana, sem "Desfazer" até T-082); mensagem por campo atende o critério.
