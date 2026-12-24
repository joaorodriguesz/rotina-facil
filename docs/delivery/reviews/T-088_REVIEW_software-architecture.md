# Revisão da T-088: software-architecture

Data: 2026-12-24. Revisor: software-architecture (não é o dono). Base: linha T-088 do `TASK_BACKLOG.md`, D-56, D-81 e `docs/quality/GATES_REPORT.md`.

Método: leitura estática do código, dos testes e dos documentos na árvore da branch. Nenhum teste ou script foi executado, portanto as contagens, os tempos e a cobertura do relatório **não foram reproduzidos**. O `git diff` não foi executado (revisor sem shell).

## O que confere

- **Testes das RN não são fachada.** Os 17 testes de `business-rules-closure.test.ts` passam por `app`, `domain`, `persistence` e `interpreter`, com asserções de comportamento. Só o que não existe no navegador é simulado (rede, registro do service worker).
- **G6:** `trace-pending.json` está vazio. Não há `skip`, `todo` ou `only` em `tests/**/*.test.{ts,mjs}`. O limite "o ID no título não prova cada cláusula" está declarado.
- **Portões:** bloqueantes e informativos seguem D-56 (confirmada). G10 aparece como falho, com 12 falhas sem causa analisada. CI e aparelho real aparecem como não verificados.
- **Contas:** 3046/3080 (98,89% truncado), 465035 B = 454,14 KB, 156101 B = 152,44 KB e 165 + 59 + 15 = 239 conferem.
- **RF Must:** a lista bate com a prioridade do PRD (RF-11 é Should).
- **Foco:** `BlockSheet` e `EraseConfirm` usam `useLayoutEffect`, e as demais confirmações com "Cancelar" ou "Voltar" conferidas também. O teste de `edit-remove.spec.ts` observa o foco no instante em que o `alertdialog` entra no DOM. Ele não depende de tempo e falharia com `useEffect`.

## Graves

Nenhum.

## Menores

- **M1. Lacunas do D-81 incompletas.** RN-40 ("tipo por palavra-chave ou Outros") só existe pelo interpretador e pela revisão, fora da interface, e não está na lista. O mesmo vale para as cláusulas de interpretador de RN-10 (sobe para 15 com aviso), RN-11 (total semanal) e RN-02 (arredondamento com aviso). Acrescentar em "Adiado por D-81".
- **M2. Frase sobre RF incorreta.** "Sem tarefa concluída apenas RF-01 e RF-03 a RF-05" não procede: T-021, T-022 e T-033, por exemplo, estão Concluídas. O fato é que esses RF foram implementados no código e adiados na interface por D-81.
- **M3. README desatualizado.** O item "Lista a cobrir" ainda diz "hoje 37 de 49 confirmadas" e cita RN pendentes. O correto é 49 de 49 e lista vazia.
- **M4. Medições sem origem rastreável.** O G9 traz 1,39 ms e 1,00 ms e as faixas 1,8 a 5,2 s e 2,9 a 8,5 s, e remete a `PROPOSAL_PERFORMANCE.md`, que registra a rodada de 2026-12-22 com 1,45 ms, 1,30 ms, 1,76 a 5,08 s e 2,77 a 8,24 s. Dizer que são de uma rodada nova, não registrada lá, ou atualizar o documento. O relatório também não informa o commit medido nem se as execuções são posteriores à correção de foco.
- **M5. Títulos prometem mais que as asserções.** RN-10 diz "sobe com aviso" sem conferir o aviso. RN-07 diz "só avisa" sem conferir `min_gap` (coberto em `week-adjust.test.ts`). RN-25 diz "nada é recalculado sozinho" sem um cenário próprio. RN-77 diz "1 a 80" sem testar o vazio nem o 80.
- **M6. Achado antigo do portão segue aberto.** `scripts/lib/trace.mjs` ainda conta `it.skip` e `it.todo` como cobertura (M1 da T-005, com prazo "antes de T-088"). Hoje não há nenhum caso. Corrigir, ou declarar o limite no G6.
- **M7. Foco em "apagar tudo" sem regressão.** A correção em `EraseConfirm` não tem teste equivalente ao de `edit-remove.spec.ts`.

## Resolução

| Item | Situação | Como |
|---|---|---|
| M1 | Resolvido | No commit que inclui este relatório: RN-40, RN-02, RN-10 e RN-11 acrescentadas em "Adiado por D-81" do `GATES_REPORT.md` |
| M2 | Resolvido | No commit que inclui este relatório: frase dos RF Must reescrita no `GATES_REPORT.md` |
| M3 | Resolvido | No commit que inclui este relatório: item "Lista a cobrir" do README atualizado para 49 de 49 e lista vazia |
| M4 | Aceito | Portão informativo, o resultado não muda. As medições não foram refeitas nesta correção; fica a limitação de que o G9 difere de `PROPOSAL_PERFORMANCE.md` e não informa o commit medido |
| M5 | Resolvido | No commit que inclui este relatório: títulos de RN-10, RN-07, RN-25 e RN-77 reduzidos ao que as asserções conferem |
| M6 | Aceito | Hoje não há `skip` nem `todo`. Mudar `scripts/lib/trace.mjs` fica fora desta correção; o limite segue aberto e passou do prazo "antes de T-088" |
| M7 | Aceito | `EraseConfirm` recebeu a mesma troca para `useLayoutEffect` que o teste de `edit-remove.spec.ts` cobre em remover. Fica o risco de regressão sem teste próprio em "apagar tudo" |

O dono preenche com "Resolvido" (com o commit) ou "Aceito" (com o motivo).

Veredito: aprovado
