# T-054: revisão de QA

- **Revisor:** `qa-testing`
- **Commits:** `aae9b0f` (primeira revisão, reprovada por G1) e `7836d0d` (correção, reavaliada)
- **Base:** linha T-054 do TASK_BACKLOG, API_CONTRACTS C-4, DATA_MODEL ("Formato do arquivo de exportação", I-08).

## Evidência (commit `7836d0d`)

| Verificação | Resultado |
|---|---|
| `npx vitest run tests/unit/export.test.ts` | 21 de 21 |
| `npx tsc --noEmit` | sem erro |
| `node scripts/check-layers.mjs` | OK, 0 violações |
| Reprodução temporária fora do repositório (casos de uso e `fake-indexeddb`) | lacunas 2 e 3; surrogate solto recusado; M5 confirmado |
| E2E e suíte completa | não executados (fora do pedido) |

## Aceite

- **Cobertura do backup:** atendida. Todos os campos de `AppState` e das entidades entram; campo novo na raiz agora não compila.
- **Dados do aparelho:** atendida. Saída por lista de permissão (testado).
- **Determinismo:** atendida. Ordem fixa de chaves e de listas, LF, sem BOM, entrada não alterada.
- **Exportar sem gerar arquivo recusado:** atendida para o que a interface produz. M4 e M5 registram as bordas.

## Achados graves

### G1: tarefas exportadas com lacuna de posição, que I-08 mandava recusar (resolvido)
Remover, mudar a data, dar horário e a limpeza de concluídas não renumeram. I-08 agora aceita lacunas nas tarefas e mantém 1..n nos itens de subrotina. Há teste com estado produzido pelos casos de uso, e a nota para T-055 está no TASK_BACKLOG.

Não há G2: o caso do desfazer não é alcançável pela interface (M5).

## Achados menores

### M1: surrogate solto era aceito e mudava ao gravar em UTF-8 (resolvido)
`FORBIDDEN` recusa surrogate solto; o par de um emoji continua válido (testado).

### M2: campo novo na raiz de `AppState` ficaria fora do backup (resolvido)
`data` é `Record<keyof AppState, string>`, e há teste comparando os campos com o arquivo.

### M3: `ExportHeader` sem validação (resolvido)
`headerProblems` cobre `exportedAt` e `appVersion` (testado). Ainda não há chamador: a tarefa de `exportData` precisa usá-lo.

### M4: mais de 5000 tarefas concluídas geram arquivo acima do limite de importação (adiado)
Registrado nas notas para T-055 no TASK_BACKLOG.

### M5: o desfazer de tarefas pode repetir posição, só na camada de casos de uso (aberto)
`restore` (`src/app/usecases/task-use-cases.ts`) confere o registro alterado, não as posições ocupadas por outras tarefas.

Reprodução direta nos casos de uso: criar `a` e `b`; remover `b`; criar `c`; executar o inverso da remoção. Resultado: `a:1 b:2 c:2`. I-08 exige posição única por data, então um importador conforme recusaria o arquivo.

Pela interface não é alcançável, pela leitura de `TasksScreen.tsx`: criar ou editar com sucesso limpa o aviso de "Desfazer" (`saved`), toda outra ação o substitui ou limpa (`act`), sair da tela o descarta, e não há outro chamador de `saveTask`. Restaria tocar em "Adicionar" nos milissegundos em que uma remoção ainda grava, o que não considero praticável.

Sugestão: `restore` recusar com `CHANGED` (ou mandar para o fim) quando a posição já estiver ocupada, como `canRestore` faz na subrotina. Importa antes de qualquer histórico de desfazer que sobreviva a outras ações.

## Resolução

| ID | Severidade | Situação | Resolução |
|---|---|---|---|
| G1 | Grave | Resolvido | I-08 aceita lacunas em tarefas; teste acrescentado (`7836d0d`) |
| M1 | Menor | Resolvido | Surrogate solto proibido em `domain/text.ts` |
| M2 | Menor | Resolvido | `Record<keyof AppState, string>` e teste |
| M3 | Menor | Resolvido | `headerProblems`; uso fica para `exportData` |
| M4 | Menor | Adiado | Decidir em T-055 (anotado no backlog) |
| M5 | Menor | Aberto | Não alcançável pela interface; corrigir em tarefa futura |

Veredito: aprovado
