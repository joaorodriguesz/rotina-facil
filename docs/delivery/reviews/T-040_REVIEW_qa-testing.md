# Revisão T-040 — qa-testing

Veredito: aprovado

## Verificado
- `git diff main...HEAD` contra a linha T-040, RF-10, RF-17, RN-04..07, RN-28 e D-25.
- Rodados em 2026-12-22: `typecheck` OK; `build` OK (check:bundle 0 achados); `test:unit` 1431/1431 em 42 arquivos; `check:static` OK (o aviso informa 35 RN confirmadas ainda sem teste, pendência conhecida da T-088).
- Critérios: mover, duração (grade de 15 min, 15 min a 8 h), remover e adicionar com validação, inverso e contagem 1. Sobre fixo bloqueia; sobre sessão e fora do dia pedem confirmação; intervalo mínimo é aviso em `assessSessionPlacement`.
- Desfazer: fora de ordem, outra escrita na semana (equivale a duas abas), semana apagada, atividade removida, fixo novo no lugar antigo e passo sem gravação são recusados ou inócuos (testes). Semana passada = `WEEK_FROZEN`; o inverso só age na semana do passo (lido no código).
- Contagem: desfazer desconta, porque restaura `adjustments` anterior; antes da primeira proposta não conta.
- Entradas hostis: NaN, Infinity, negativos, texto, nulo e ids inexistentes recusados sem mudar estado.
- Virada de noite: sessão não passa de 24:00; o intervalo só vale no mesmo dia (limitação já aceita em D-75).
- Segurança e dados pessoais: erros levam só códigos; testes com dados fictícios; sem dependência nova.

## Achados
Nenhum grave. M2 e M3 vêm da leitura do código, sem teste que os reproduza.

| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: `validatePlacement` (`src/app/usecases/week-use-cases.ts:166`) ficou sem uso e duplica a checagem de `assessSessionPlacement`; remover. | — |
| M2 | menor (T-041): com duas abas, o passo aplica o `sessionId` da tela antiga sobre o banco atual; "Propor de novo" reaproveita ids, então pode mover ou remover outra sessão da mesma atividade. Reproduzir: abrir duas abas, propor de novo na A, mover a sessão na B. A T-041 deve recarregar a semana ao voltar o foco. | — |
| M3 | menor: `confirmed` vale por tipo, não pela sessão vista; se o banco mudou, a confirmação cobre uma sobreposição que a pessoa não viu. | — |
| M4 | menor (T-041): o aviso `min_gap` não volta na execução; a tela precisa chamar `assessSessionPlacement` com o contexto de `loadWeekContext`. | — |

## Decisões sugeridas
1. Horário já passado no ajuste manual: aceitar (gesto explícito da pessoa) e registrar em D-78, cujo item 2 pode ser lido como proibição.
2. Mudar a duração de sessão já sobreposta: manter a reconfirmação, mesmo ao encurtar (simples e seguro).
