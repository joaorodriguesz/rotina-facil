# Revisão do plano de execução — qa-testing

> Escopo: `docs/planning/TASK_BACKLOG.md` (69 tarefas). Referências: PRD (RF-01..29), BUSINESS_RULES, TEST_STRATEGY, SECURITY_REQUIREMENTS, USER_DECISIONS. O plano **não foi editado**. Leitura documental; nenhum teste foi executado (não há código).

## Resultado do checklist
| Item | Resultado |
|---|---|
| Critério testável com RF/RN/SEC em cada tarefa | Quase: T-003, T-008..T-011, T-025, T-058 e T-062..T-069 têm critério verificável por leitura/registro, não por teste automático (aceitável por serem documentais ou manuais). Lacunas de citação em M1..M4 e G2. |
| Todos os RF cobertos | Sim, 29 de 29 têm tarefa (matriz abaixo). Há cobertura parcial de critérios de RF em G3, M3, M5, M6, M7. |
| Testes junto de cada tarefa | Sim (regra do cabeçalho e DoD). Exceção: G7 (cobertura) sem ferramenta aprovada. |
| Tarefas só da pessoa marcadas | Parcial (G5). |
| Portões G1..G10 cobertos | Parcial: G7 e G10 sem tarefa de preparação (G4, G6); G5/G8 com problema de ordem (G1). |

## Matriz RF para tarefa
| RF | Tarefas | Observação |
|---|---|---|
| RF-01 | T-026, T-017 | ok |
| RF-02 | T-051 | ok |
| RF-03 | T-016, T-017 | ok |
| RF-04 | T-018 | ok |
| RF-05 | T-020, T-027 | ok |
| RF-06 | T-028, T-027 | ok |
| RF-07 | T-014 | tela em T-032/T-033 |
| RF-08 | T-021, T-030 | critérios de T-021 incompletos (G3) |
| RF-09 | T-022, T-030 | ok |
| RF-10 | T-031 | ok |
| RF-11 | T-023, T-031 | ok |
| RF-12 | T-015, T-029 | filtro por tipo sem visão para filtrar (M3) |
| RF-13 | T-032 | faltam "Não coube", "fora da preferência", horas livres (M3) |
| RF-14 | T-033 | ok |
| RF-15 | T-035 | falta editar/remover tarefa (M4) |
| RF-16 | T-036 | ok (editar/remover tarefa e tipo: M4) |
| RF-17 | T-057 | ok |
| RF-18 | T-034, T-012 | ok |
| RF-19 | T-041, T-042, T-043 | ok |
| RF-20 | T-047, T-048 | instruções de instalação no Android (M5) |
| RF-21 | T-056 | ok |
| RF-22 | T-050 | ok |
| RF-23 | T-027, T-037 | T-037 é Could e RF-23 é C: coerente |
| RF-24 | T-046 | ok |
| RF-25 | T-038, T-039 | ok |
| RF-26 | T-040, T-052 | ok |
| RF-27 | T-053 | ok |
| RF-28 | T-055 | ok |
| RF-29 | T-054 | ok |

Lacunas de RF inteiras: nenhuma. Lacunas de critério dentro de RF: ver M3, M4, M5.

## Problemas graves

**G1. Axe nas 24 telas (G8) roda antes de duas telas existirem.** T-059 depende de T-049, T-054, T-056, T-057, T-058, e nenhuma dessas tem T-051 (voz, tela 04) ou T-040/T-052 (tela 22) como antecessora. O portão G8 e E-10 ("24 telas") ficariam verdes sem cobrir essas telas. Correção: acrescentar T-040 e T-051 às dependências de T-059, ou exigir reexecução do axe em T-061 para toda tela criada depois de T-059.

**G2. Portão G7 (cobertura >= 80%) sem ferramenta aprovada nem tarefa.** D-42 lista Vitest, Playwright, axe-core e fake-indexeddb; não lista provedor de cobertura (por exemplo `@vitest/coverage-v8`). T-061 manda "medir e registrar" sem dependência autorizada nem configuração prévia. Correção: incluir em T-005 a configuração de cobertura e o pedido de "sim" para a dependência (ou registrar que G7 fica "não medido").

**G3. T-021 (proposta) não cita nem testa várias regras que RF-08 exige.** O critério cobre determinismo, oráculo, fixo e sobreposição, mas não janelas preferidas/restritivas (RN-12, RN-13), duração (RN-10), intervalo mínimo (RN-07), limites do dia (RN-06), prioridade (RN-15) nem a regra de lacunas (RN-09, RN-20). RN-20 só aparece nas referências de bloco, não no critério. G6 só verifica citação de ID, então a lacuna passaria. Correção: listar esses RN nos critérios de T-021 com um teste de tabela por regra.

**G4. G10 (WebKit) sem preparação.** Só T-061 menciona WebKit, e nenhuma tarefa configura o projeto WebKit do Playwright nem trata a instalação do navegador (T-006 só prevê Chromium). Correção: acrescentar a configuração WebKit informativa em T-006 ou T-047, com falha de ambiente relatada como tal.

**G5. Tarefas que dependem de decisão ou ação da pessoa sem marcação.**
- T-058 usa texto de privacidade D-52, que o TEST_STRATEGY lista como pendente.
- T-005, T-059 e T-061 dependem de D-56 (portões bloqueantes e cobertura) e T-065/T-066 de D-57 (aparelhos), ambas "a confirmar" na estratégia.
- T-007 e T-062/T-068 incluem passos com "sim" na hora dentro de tarefas não marcadas.
Correção: marcar a decisão pendente no título ou na dependência ("[Pessoa: decidir D-52]", "[Pessoa: D-56]") e fixar quem informa os aparelhos antes de T-065.

**G6. Lista de pré-requisitos do primeiro deploy (T-068) omite itens bloqueantes de SEC.** A lista cita SEC-01..05, 08..11, 12, 13, 15..17, 18..23, 24..27, 28 e 29. Ficam de fora SEC-07, SEC-30, SEC-31, SEC-32 (itens "B" que bloqueiam o primeiro deploy) e, a verificar contra a coluna de tipo, SEC-33, SEC-34 e SEC-35. Nenhuma tarefa de F0..F8 cita SEC-07 (decodificador e `BroadcastChannel`), SEC-14 (mensagens sem eco do valor), SEC-30 (sem telemetria) nem SEC-32 (permissão só por gesto) nos critérios. SEC-05 (E2E em iframe) e SEC-06 (verificação manual da origem compartilhada) também não aparecem em tarefa. Correção: acrescentar esses SEC a T-012 (SEC-07), T-042 (SEC-14), T-006/T-059 (SEC-04/05/30), T-051/T-055 (SEC-32) e a T-068.

## Problemas menores

**M1.** T-025 cita RF-13 e RF-14, que pertencem a T-032 e T-033; trocar por NFR/UX do shell.
**M2.** T-010 ("sem JavaScript de terceiros") e T-003 não têm verificação automática descrita; indicar o comando (busca no pacote, lista fixa de frases do SEC-29/35).
**M3.** RF-12 exige filtro da visão por tipo, mas T-029 vem antes da grade. RF-13 exige marcas "Não coube", "fora da preferência" e horas livres visíveis; T-032 não os lista. Mover o filtro para T-032 ou T-033 e completar os critérios.
**M4.** RF-15 e RF-16 exigem editar e remover tarefa do dia e editar tipo; T-035 só lista criar, concluir, reordenar; T-036 cita confirmação "exceto tarefa" sem testar editar/remover tarefa. Incluir os casos.
**M5.** RF-20 pede instruções de instalação na tela para Android e iPhone; T-050 cobre só o convite do iPhone.
**M6.** RN-84 (subrotina em exportação e em "apagar tudo"): T-045 não cita subrotinas nem RN-84; incluir no teste de verificação dos bancos.
**M7.** T-030 e T-031 usam a estimativa G e E2E extensos; T-031 sem desfazer é aceito, mas E-03 completo depende de "Não coube" de T-030. Sem ação, apenas atenção ao tamanho de PR revisável.
**M8.** T-005 inicia `check:trace` com lista "a cobrir" até T-061: definir onde essa lista fica e que T-061 falha se ela não estiver vazia, para não esconder lacunas.
**M9.** TEST_STRATEGY exige N5 e E-08 verdes antes do ensaio; T-062 não cita N5/E-08/axe/itens B como pré-condição (a estratégia exige a parte automatizada). Incluir.
**M10.** T-026 e T-027 testam "modo avião"; T-047 só entrega offline real depois. Registrar que o E2E offline antes de T-047 simula a rede cortada, não o service worker.

## Tabela final
> IDs nesta tabela referem-se ao backlog **renumerado** (92 tarefas). Resolução feita por `project-delivery`.

| ID | Estado | Resumo |
|---|---|---|
| G1 | Resolvido | Reestruturado, porque Must não pode depender de Should: T-085 (Must) consolida o axe nas telas Must e T-086 (Should) cobre as telas 04 e 22 (depende de T-075 e T-052); T-085 lista as 24 telas e a tela ausente quando um Should é cortado; o axe já roda nos E2E de cada tela desde T-030. Ver DÚVIDAS do plano |
| G2 | Resolvido | T-006 configura a cobertura com o provedor proposto `@vitest/coverage-v8`, dependência fora de D-42 que só entra com "sim" próprio (decisão marcada); sem o "sim", G7 fica "não medido" em T-088 (R-26) |
| G3 | Resolvido | T-025 lista um teste de tabela por RN: RN-06, RN-07, RN-09, RN-10, RN-12, RN-13, RN-15, RN-20, RN-21 (e RN-03..05) |
| G4 | Resolvido | T-008 prepara o projeto WebKit informativo; sem o "sim" de instalação ou com falha de ambiente, G10 fica "não executado" |
| G5 | Resolvido | Marcações nos títulos: "[Sim da pessoa: ...]" (T-001, T-005, T-006, T-007, T-008, T-017, T-030), "[Ação restrita: ...]" (T-011, T-013, T-070, T-074, T-089, T-090, T-092), "[Pessoa: decidir D-52]" (T-084), "[Pessoa: confirmar D-56]" (T-005, T-085, T-088) e "[Pessoa: informar o aparelho, D-57]" (T-072); aparelho informado: Android com Chrome, sem iPhone |
| G6 | Resolvido | SEC-05 em T-030 e T-085; SEC-06 em T-012, T-013 e T-091; SEC-07 em T-017 e T-056; SEC-14 em T-033 e T-056; SEC-30 em T-007, T-018 e T-085; SEC-31 em T-075 e T-082; SEC-32 em T-044, T-075, T-079, T-080 e T-085; SEC-33 em T-084; T-091 lista SEC-01..35 bloqueantes com o tipo B ou R conferido |
| M1 | Resolvido | T-030 (shell) cita NFR e UX e remete RF-13 e RF-14 a T-037 e T-043 |
| M2 | Resolvido | T-003 verifica frases fixas nos arquivos de spec; T-012 verifica por busca no pacote que não há script nem URL de outra origem |
| M3 | Resolvido | Filtro por tipo e marcas "Não coube", fora da preferência e horas livres em T-038 (grade) |
| M4 | Resolvido | T-046 cobre criar, editar e remover tarefa; T-048 cobre editar item, tarefa e tipo |
| M5 | Resolvido | Instruções de instalação para Android e iPhone em T-084 (Must) e T-068 |
| M6 | Resolvido | T-061 cobre subrotinas e RN-84 na verificação dos bancos |
| M7 | Resolvido | A lista provisória deixou de existir (grade T-037 antes do ajuste); ajuste dividido em T-040, T-041 e T-042, e montar em T-039; cada uma é um PR revisável |
| M8 | Resolvido | `docs/quality/trace-pending.json` (dono `qa-testing`) criado em T-005; T-088 falha se não estiver vazio |
| M9 | Resolvido | T-069 exige N5, E-08, N8, axe dos E2E existentes e os itens B de SEC verificáveis como pré-condição do ensaio |
| M10 | Resolvido | T-032 e T-033 declaram que o E2E simula rede cortada pelo navegador e que o offline real com service worker é de T-065 |
