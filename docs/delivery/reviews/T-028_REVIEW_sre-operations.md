# Revisão T-028 — Medição de desempenho da proposta (sre-operations)

Veredito: aprovado

Aprovado na reavaliação: G1 e os menores foram corrigidos (516d91f, 9d7bd65, 9484bfc, d62ed59). Fica uma pendência para a pessoa: levar a regra ao backlog (ver "Reavaliação"). Esta revisão não aprova o ADR-0005, que segue "Proposto".

- **Data:** 2026-12-22
- **Revisor:** `sre-operations` (dono da tarefa: `qa-testing`)
- **Objeto:** `git diff main...HEAD` na branch `task/t-028-medicao-de-desempenho-da-proposta-fixtur` (commits b4219cd a 89ccd8e)

## O que foi verificado
- **Comandos (rodados nesta revisão):** `npm run typecheck` ok; `npm run build` ok; `npm run test:unit` 31 arquivos e 1202 testes passaram; `npm run check:static` ok (aviso já existente: 39 RN sem teste).
- **Rodada própria:** `npm run measure:proposal -- --n 7`, mesma máquina, Edge 159. Árvore git limpa depois.

| Medida (mediana, ms) | Documento | Esta revisão |
|---|---|---|
| `explain` com sugestões, janelas, 4x / 6x | 1714 / 2753 | 1770 / 2764 |
| `explain` com sugestões, lotado, 4x / 6x | 5071 / 7986 | 4862 / 8112 |
| `repropose`, lotado, 6x | 481 | 487 |
| `propose`, lotado, 6x | 43 | 42 |

  Os valores conferem, e os mesmos 4 casos passam de 1 s.
- **Throttling:** `Emulation.setCPUThrottlingRate` é enviado antes de cada `evaluate` e tem efeito (lotado: 883 ms em 1x, 4862 em 4x, 8112 em 6x). Em operações de poucos ms a resolução do relógio domina.
- **Fixture:** 60 fixos e 40 atividades (limites de `src/domain/limits.ts`), 30 sessões pedidas com 15 fixos e 10 atividades. Gerador determinístico, sem título, nome ou texto de pessoa: não há dado real. O teto teórico de ~1,25 milhão de candidatos não é alcançado por causa do limite de 100 sessões, e o documento diz isso. Sondei à parte, no Node, três variações (60 fixos empilhados; 0 fixos com 100 colocadas; cenário de 30 com todas cabendo): nenhuma foi mais pesada que `lotado`. É sondagem, não prova de pior caso.
- **Script:** 1 aquecimento, nenhum `exit` por tempo, `build` do Vite com `write: false` e `configFile: false` (não grava nem toca o build do produto), sem dependência nova. Ressalvas em M1 e M2.
- **ADR:** 0005 não colide (existem 0001 a 0004), o índice tem título, status e data corretos, e o status é "Proposto".
- **NFR-01/NFR-02, R-13, R9:** meta tratada como informativa; aparelho real declarado desconhecido; nenhum número de Android inventado.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: a decisão 2 do ADR-0005 (e o documento de desempenho) manda calcular as sugestões "por atividade, sob demanda", mas a API não permite. `explainProposal` só aceita `suggestions: true/false` para todas as atividades, e `suggest` não é exportada. O ADR afirma "custo: nenhum", "só uma opção já existente" e que a mudança é só na tela. Falta uma função nova no domínio, e o tempo por atividade não foi medido. Além disso, o critério declarado diz "Worker ou poda entra no plano" quando passa de 1 s, e a decisão adota uma terceira saída (sob demanda, Worker só depois) sem dizer que se afasta do critério. A decisão para `propose`/`repropose` decorre do critério; a de sugestões, não como está escrita. Corrigir: declarar a mudança de API necessária e quem a faz (T-039 ou nova tarefa, registrada no backlog), dizer que o tempo por atividade é hipótese não medida, e ajustar o critério ou justificar o desvio. | Resolvido: ADR-0005 e PROPOSAL_PERFORMANCE dizem que só se ligam ou desligam as sugestões de todas as atividades (confere com `explain.ts`: `ExplainOptions` só tem `suggestions`, `suggest` não é exportada), que o cálculo trava a tela, que o tempo por atividade não foi medido e que a decisão se afasta do critério. O registro no backlog está declarado como pendente. |
| M1 | menor (corrigir de preferência junto): se o navegador abrir e a medição falhar depois (CDP ou `evaluate`), `report.browser` já existe, `over` fica vazio e o script imprime "nenhum caso acima da meta" sem ter medido 4x/6x. Só imprimir o veredito se `rates[4]` e `rates[6]` existirem. Visto por leitura do código; não afeta os números registrados. | Resolvido: sem 4x e 6x o script imprime "NÃO MEDIDO ... sem veredito" (conferido com `--no-browser`; a falha no meio da medição, por leitura do código). |
| M2 | menor: com N até 20, o p95 calculado é sempre igual ao máximo; com n par a "mediana" é o valor central de baixo (com n=2, o menor). O documento só ressalva n de 2 a 6. Dizer que p95 = máximo, ou retirar a coluna. | Resolvido: o documento declara p95 = máximo com n até 20 e a mediana inferior com n par. |
| M3 | menor: o cenário de NFR-02 pede 30 sessões, mas só 14 são colocadas (16 não cabem), então não representa "montar uma semana com 30 sessões". Na sondagem, uma variação com as 30 colocadas levou 1,5 ms no Node, sem mudar a conclusão. Ajustar os fixos ou declarar isso na seção "Cenários". | Resolvido: fixos em até 3 dias; 30 de 30 colocadas (conferido no Node). |
| M4 | menor: ARCHITECTURE seção 7 ainda diz "Hipótese... não medido". Acrescentar referência a `PROPOSAL_PERFORMANCE.md` e ao ADR-0005 (ou registrar para `software-architecture`). | Resolvido: ARCHITECTURE seção 7 e R9 apontam para a medição e o ADR-0005. |
| M5 | menor: a linha T-028 do backlog cita "meta de 1 s (NFR-01)"; a meta de 1 s é a NFR-02 (NFR-01 é interpretar frase, menos de 200 ms). Erro anterior a esta branch; os documentos novos usam NFR-02. | Resolvido: divergência registrada em PROPOSAL_PERFORMANCE; o backlog aprovado não foi editado, a correção fica para a pessoa. |

## Reavaliação (2026-12-22, commits 89ccd8e..d62ed59)
Os itens acima em "O que foi verificado" e na tabela de medidas são da primeira passada.
- `typecheck` ok; `test:unit` 1202 passaram; `check:static` ok; `measure:proposal -- --no-browser --n 7` ok. Não repeti a rodada no navegador: os valores de 4x/6x remedidos no documento não foram reconferidos por mim. Nos cenários inalterados, têm a mesma ordem de grandeza da minha rodada anterior; os do cenário de 30 sessões corrigido só foram conferidos no Node.
- **Pendência de backlog:** anotada de forma honesta no ADR-0005 ("Consequências"): a regra da decisão 2 e a eventual API por atividade ainda não constam de T-039 nem de tarefa nova. Como a linha T-039 não as menciona, podem se perder; levar à pessoa junto com o pedido de aprovação do ADR.
- **Observação, não bloqueia:** D-76, item 5, diz que as sugestões são calculadas "ao abrir Não coube"; o ADR diz "quando a pessoa abre a ajuda de Não coube", com a lista já pintada. Confirmar na T-039 que é o mesmo momento.

## Limites desta revisão
Uma rodada no navegador, uma máquina, sem aparelho Android real. `test:e2e` não foi pedido nem executado. Nada além deste arquivo foi editado; sem commit.
