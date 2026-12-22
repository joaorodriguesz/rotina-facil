# ADR-0005 — Sugestões de "Não coube" fora do caminho síncrono; sem Web Worker para `propose`

- **Status:** Proposto (aguarda a pessoa, D-57/R-13)
- **Data:** 2026-12-22
- **Departamento:** `qa-testing` (medição), para `software-architecture` revisar
- Evidência: `docs/quality/PROPOSAL_PERFORMANCE.md` (T-028); ARCHITECTURE seção 7 ("Custo (M6)") e R9.

## Contexto
A ARCHITECTURE previa mover a proposta a um Web Worker ou podar candidatos se a hipótese de 1 s (NFR-02) falhasse. Medido nesta máquina, com CPU limitada a 4x e 6x no Edge (referência hipotética; aparelho real desconhecido, R-13): `propose`, `explainProposal` sem sugestões e `reproposeWeek` (até 10 sementes) ficaram abaixo de 1 s de mediana nos quatro cenários (pior: 481 ms, `repropose`, 6x). `explainProposal` **com sugestões** passou de 1 s nos dois cenários mais pesados (1714 ms e 5071 ms a 4x; 2753 ms e 7986 ms a 6x), porque cada atividade que não coube refaz `propose` para provar cada sugestão (RN-22).

## Decisão (proposta)
1. **Sem Web Worker e sem poda para `propose` e `reproposeWeek` no MVP.** A arquitetura da seção 7 não muda.
2. **As sugestões de `explainProposal` não rodam de forma síncrona para todas as atividades de uma vez.** A tela "Não coube" (tarefa futura) pede `explainProposal(..., { suggestions: false })` para a lista e calcula as sugestões por atividade, sob demanda. Se, medido de novo no aparelho real, ainda passar de 1 s, move-se essa função (pura) a um Web Worker. Não se implementa o Worker agora.
3. Reavaliar tudo com o aparelho real (T-072). A poda (melhor início por dia-alvo) só entra se a medição real a exigir e com teste de equivalência.

## As 8 perguntas (resumo)
Problema: tela travada por mais de 1 s no pior caso. Custo: nenhum agora (só uma opção já existente, `suggestions: false`, e uma regra para a tela). Complexidade: nenhuma nova até haver medição que a justifique (Worker evitado). Alternativa de menor custo: não fazer nada, descartada porque a medição mostra 2 a 8 s no pior caso com CPU limitada.

## Consequências
- Mudança de comportamento só na tela futura; o domínio não muda nesta tarefa.
- Risco aceito: o valor depende de uma limitação de CPU por software, não de aparelho real.

## Alternativas descartadas
- Worker já para `propose`: sem evidência de necessidade.
- Poda de candidatos agora: custo de prova de equivalência sem necessidade medida.
