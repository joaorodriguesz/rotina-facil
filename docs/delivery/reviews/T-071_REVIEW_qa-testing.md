# T-071: revisão de qualidade

- Data: 2026-12-25
- Revisor: qa-testing
- Escopo: `docs/infrastructure/ROLLBACK_REHEARSAL_T-071.md` contra o aceite da linha T-071 do `TASK_BACKLOG.md` e contra `origin/main` (PRs 30 e 31).
- Método: leitura do documento e do repositório, `git log` e `git diff` da cópia local de `origin/main` (sem `fetch`), consultas de leitura ao GitHub (`gh pr view`, `gh run list`, `gh run view`, `gh repo view`) e um `HEAD` no `sw.js` publicado. Nenhum teste rodado, nenhum código alterado, nenhum commit.

## Conferido e confirmado

- PRs 30 e 31 mesclados às 14:35:26 e 14:46:05 UTC; PR 30 aberto às 14:25:36 e PR 31 às 14:38:25.
- `git diff 64cd05d a811d81` (depois do PR 28 e depois do PR 30) e `git diff 89a7264 9589dca` (depois do PR 29 e depois do PR 31): ambos vazios.
- Jobs de CI dos PRs: 7 min 16 s (PR 30) e 6 min 47 s (PR 31), com sucesso.
- `Pages app (manual)`: 34 s (terminou às 14:36:02) e 37 s (14:46:45), com sucesso.
- `Cache-Control: max-age=600` no `sw.js` publicado.
- `scripts/app-version.mjs` leva o commit na versão; `EXPORT_SCHEMA_VERSION = 1`; o E2E `D-63` existe em `tests/e2e/migration.spec.ts` (não executado nesta revisão).

## Não verificável pelo repositório

O "sim" no chat; o usuário de teste (1 atividade, 5 tipos, "Atualizar", dados mantidos); app abrindo sem internet; o 404 no console. São relatos da execução, sem captura ou registro anexo.

## Critérios de aceite

| Critério | Situação |
|---|---|
| "Sim" na hora | Registrado no documento (ver M3) |
| Voltar por revert, medir o tempo e republicar a atual | Atendido (ver M1) |
| Revert após migração executado ou limitação registrada | Atendido: limitação registrada, com "exportar antes e corrigir para a frente" |
| `Cache-Control` do `sw.js` conferido (V9) | Atendido |
| Minutos de Actions conferidos (V9) | Não atendido por completo (G1) |
| Resultado em `docs/infrastructure/` | Atendido |

## Graves

- **G1. Minutos de Actions sem conferência registrada.** O aceite exige "minutos de Actions conferidos (V9)". O documento lista o consumo "além da duração das execuções" em "Não executado". Correção curta: registrar as execuções do ensaio (CI dos PRs 7 min 16 s e 6 min 47 s, CI da `main` após cada mesclagem, publicações 34 s e 37 s) e que o repositório é público (conferido nesta revisão), onde os runners padrão não são cobrados (`COST_ESTIMATION.md`, fonte consultada em 2026-12-20). Se a tela de consumo da conta não for olhada, dizer isso. Alternativa: a pessoa aceitar a lacuna.

## Menores

- **M1. Total da republicação.** Do PR aberto (14:38:25) até o ar (14:46:45) são 8 min 20 s, não "cerca de 9 min". Corrigir ou informar o início real, hoje só "~14:38".
- **M2. Conclusão mais ampla que o ensaio.** Foi ensaiada a volta entre duas versões com `sw.js` e banco v1. Voltar para um build sem `sw.js` (anterior à T-094) não remove a versão no aparelho (`F0V_PAGES_RUNBOOK.md`, "Reverter uma versão do app"). Acrescentar essa condição à conclusão.
- **M3. Registro da aprovação incompleto.** `AUTONOMY_AND_APPROVALS.md` pede também riscos aceitos e plano de rollback.
- **M4. Publicação antes do CI da `main`.** As duas publicações foram disparadas 2 s e 3 s depois da mesclagem, com o CI da `main` ainda em execução; o sinal verde usado foi o do CI do PR. Registrar, porque o tempo medido não inclui o CI da `main`. A execução do PR 31 na `main` (51801916571) seguia em andamento na consulta.
- **M5. "No ar" é o fim do workflow.** O documento não diz se o horário em que o app trocou de versão foi observado. Com `max-age=600`, dizer como 14:36:02 e 14:46:45 foram obtidos.

## Resolução

| Item | Gravidade | Estado |
|---|---|---|
| G1 | Grave | Resolvido |
| M1 | Menor | Resolvido |
| M2 | Menor | Resolvido |
| M3 | Menor | Resolvido |
| M4 | Menor | Resolvido |
| M5 | Menor | Resolvido |

## Reavaliação (commit `c847f33`)

G1 e M1 a M5 conferidos no documento ajustado. As seções acima descrevem a versão anterior (`ace83ad`). A execução do CI da `main` após o PR 31 (51801916571) ainda aparecia em andamento nesta consulta, e o documento a declara como não terminada; o resultado dela não faz parte desta aprovação.

Veredito: aprovado
