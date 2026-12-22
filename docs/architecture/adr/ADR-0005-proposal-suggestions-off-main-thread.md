# ADR-0005 — Sugestões de "Não coube" calculadas só ao abrir a ajuda; sem Web Worker no MVP

- **Status:** Proposto (aguarda a pessoa, D-57/R-13)
- **Data:** 2026-12-22
- **Departamento:** `qa-testing` (medição), para `software-architecture` revisar
- Evidência: `docs/quality/PROPOSAL_PERFORMANCE.md` (T-028); ARCHITECTURE seção 7 ("Custo (M6)") e R9.

## Contexto
A ARCHITECTURE previa mover a proposta a um Web Worker ou podar candidatos se a hipótese de 1 s (NFR-02) falhasse. Medido nesta máquina, com CPU limitada a 4x e 6x no Edge (referência hipotética; aparelho real desconhecido, R-13): `propose`, `explainProposal` sem sugestões e `reproposeWeek` (até 10 sementes) ficaram abaixo de 1 s de mediana nos quatro cenários (pior: 485 ms, `repropose`, 6x). `explainProposal` **com sugestões** passou de 1 s nos dois cenários mais pesados (1762 ms e 5075 ms a 4x; 2770 ms e 8242 ms a 6x). Causa lida no código: para cada atividade que não coube, `suggest` refaz `propose` várias vezes para provar cada sugestão (RN-22).

**Critério declarado na medição:** mediana acima de 1 s com CPU a 4x ou 6x no pior caso = Web Worker ou poda entra no plano para a operação.

## O que o domínio permite hoje (fato)
`explainProposal(entrada, semente, { suggestions })` só aceita ligar ou desligar as sugestões de **todas** as atividades que não couberam; `suggest` não é exportada. **Não há como calcular as sugestões de uma atividade só.**

## Decisão (proposta)
1. **Sem Web Worker e sem poda para `propose` e `reproposeWeek` no MVP.** Decorre do critério de 1 s.
2. **Sugestões, com o que existe hoje (sem mudar o domínio):** a lista, os selos e as contagens usam `{ suggestions: false }`; as sugestões de **todas** as atividades são calculadas de uma vez só quando a pessoa abre a ajuda de "Não coube" (D-76, item 5), depois de a lista já estar pintada e fora do caminho de pintura, com cache por (entrada, semente). Isso é contrato para a tela (T-039).
3. **Isto se afasta do critério.** Para `explainProposal` com sugestões o critério manda pôr Worker ou poda no plano, e esta decisão não põe nenhum dos dois agora. O cálculo continua na thread principal: no pior cenário medido, **a tela fica sem responder por cerca de 5 s (4x) a 8 s (6x)** depois de abrir a ajuda. Adiar o cálculo não o encurta.
4. **Por que mesmo assim:** (a) o pior caso é uma semana artificial (60 fixos longos, 279 sessões sem lugar); o cenário de NFR-02, com as 30 sessões colocadas, leva menos de 10 ms; (b) a lentidão é CPU limitada por software, não um aparelho; (c) a tela ainda não existe e o custo de um Worker (empacotamento, CSP, mensagens) não foi medido. São argumentos para adiar, não prova de que o aparelho real ficará abaixo de 1 s.
5. **Gatilho para rever:** T-039 (tela) e T-072 (aparelho real). Se abrir a ajuda passar de 1 s, o Worker ou a poda entra, como o critério manda.

## O que exigiria mudança (não feito)
- **Sugestões por atividade sob demanda:** função nova no domínio (por exemplo, sugestões para um `activityId`, reaproveitando `suggest` e a mesma proposta de partida), com testes de que devolve o mesmo que `explainProposal`. Candidata à tarefa de UI (T-039) ou a uma tarefa própria. **O tempo por atividade NÃO foi medido**; que caiba em 1 s é hipótese.
- **Web Worker chamando `explainProposal` inteiro:** não muda o domínio (função pura) e evita o travamento, mas não reduz a espera. Também não implementado nem medido.

## Relação com a meta de 100 ms
NFR (seção "Desempenho") tem a hipótese de não travar a interface por mais de 100 ms contínuos e, se travar, usar Web Worker. No cenário `lotado`, `repropose` levou 299 ms (4x) e 485 ms (6x), e as sugestões levam segundos: **essa hipótese não é atendida** no pior caso, inclusive para `repropose`, que a decisão 1 mantém sem Worker. Fica para a pessoa decidir junto com este ADR.

## As 8 perguntas (resumo)
Problema: tela travada por mais de 1 s no pior caso. Custo agora: nenhum no domínio (opção `suggestions` já existe) e uma regra para a tela. Complexidade: nenhuma nova até haver tela e aparelho real para medir. Alternativas mais simples: não fazer nada (calcular as sugestões junto com a lista), descartada porque atrasaria a própria lista em segundos no pior caso.

## Consequências
- O domínio não muda nesta tarefa; a tela "Não coube" (T-039) herda a regra da decisão 2.
- Risco aceito, se a pessoa aprovar: travamento de vários segundos ao abrir a ajuda no pior caso.
- Pendente no backlog (não editado nesta tarefa): registrar em T-039, ou em tarefa nova, a regra da decisão 2 e a eventual API por atividade.

## Alternativas descartadas
- Worker já para `propose`: sem travamento acima de 1 s medido.
- Poda de candidatos agora: custo de prova de equivalência sem medição em aparelho real.
