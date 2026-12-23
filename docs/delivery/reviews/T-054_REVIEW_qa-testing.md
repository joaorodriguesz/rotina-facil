# T-054: revisão de QA

- **Revisor:** `qa-testing`
- **Commit:** `aae9b0f` (`git diff main...HEAD`)
- **Base:** linha T-054 do TASK_BACKLOG, API_CONTRACTS C-4, DATA_MODEL ("Formato do arquivo de exportação", I-08).

## Evidência

| Verificação | Resultado |
|---|---|
| `npx vitest run tests/unit/export.test.ts` | 17 de 17 |
| `npx tsc --noEmit` | sem erro |
| `node scripts/check-layers.mjs` | OK, 0 violações |
| Reprodução temporária fora do repositório (casos de uso reais e `fake-indexeddb`) | G1 e M1 confirmados |
| E2E e suíte completa | não executados (fora do pedido) |

## Aceite

- **Cobertura do backup:** atendida. Todos os campos de `AppState` e das entidades estão nas tabelas de chaves. Os 6 stores e `settings`, `usage` e `meta` entram. Ressalva em M2.
- **Dados do aparelho:** atendida. A saída é por lista de permissão; `kv/device`, `kv/replaced` e campos estranhos não entram (testado).
- **Determinismo:** atendida. Ordem fixa de chaves e de listas, inteiros sem `-0`, LF, sem BOM, entrada não alterada.
- **Exportar sem gerar arquivo recusado:** não atendida (G1).

## Achados graves

### G1: o app exporta tarefas com lacuna de posição, que I-08 manda recusar na importação
`removeTaskUseCase` (`src/app/usecases/task-use-cases.ts`) não renumera as tarefas restantes. `canonicalize` grava as posições como estão. DATA_MODEL I-08 é regra **Dura**: "Sem lacunas: sequência 1..n (o app renumera ao remover)", com erro `BAD_POSITION`.

Reprodução:
1. Criar três tarefas sem horário na mesma data (`a`, `b`, `c`).
2. Remover `a`.
3. Ler com `readAll` e chamar `canonicalize`.

Obtido: `position` 2 e 3. Esperado pelo contrato: 1 e 2.

Pela leitura do código, também deixam lacuna: mudar a data de uma tarefa, dar horário a ela e a limpeza das concluídas com 90 dias (`src/app/tasks.ts`).

Impacto: um T-055 escrito conforme o contrato recusará o backup de uso normal, e a pessoa só descobre ao restaurar. O teste das fixtures exige 1..n, mas nenhum teste exporta um estado produzido pelos casos de uso.

Correção sugerida (escolher antes de fechar o esquema):
- **Preferida:** para tarefas, I-08 passa a ser "única por `date`, >= 1, lacunas aceitas". Ajustar o DATA_MODEL. Cobre também os aparelhos que já têm lacunas gravadas.
- **Alternativa:** `canonicalize` renumera 1..n por data na ordem (`position`, `id`). Renumerar só ao remover não basta para os dados já gravados.

Nos dois casos, acrescentar um teste que exporte o estado depois de remover, mover e dar horário a tarefas.

## Achados menores

### M1: surrogate solto é aceito e muda de conteúdo ao gravar o arquivo
`textProblem('x\uD83C', 1, 80)` devolve `null` (`src/domain/text.ts`). `canonicalize` emite o caractere literal, e a codificação UTF-8 o troca por U+FFFD. O texto restaurado difere do original, sem aviso (RN-71). O arquivo não é recusado. É difícil de produzir pela interface.
Sugestão: incluir `\uD800-\uDFFF` em `FORBIDDEN` (com a flag `u`, só atinge surrogates soltos) e limpá-los na entrada, ou registrar para a tarefa de `sanitizeText`.

### M2: campo novo na raiz de `AppState` ficaria fora do backup sem erro de tipo
`KeyOrder<T>` protege os campos de cada entidade, mas a lista `data` de `canonicalize` é montada à mão. Um campo novo em `AppState` compila sem ser exportado.
Sugestão: amarrar `data` a um `Record<keyof AppState, ...>`, ou testar o conjunto de chaves de `AppState` contra o arquivo.

### M3: `ExportHeader` não é validado, e o formato natural de data seria recusado
`Date.toISOString()` gera fração (`.000Z`), que o domínio de `exportedAt` proíbe. `appVersion` fora de `[0-9A-Za-z.+_-]` também passa. Não há chamador hoje.
Sugestão: ter em `domain/model/export-format` um formatador ou verificador, ou anotar o requisito na tarefa de `exportData`.

### M4: mais de 5000 tarefas concluídas geram arquivo acima do limite de importação
O uso normal não limita as concluídas; a importação limita a 5000 (`LIMIT_EXCEEDED`). Exige cerca de 55 conclusões por dia durante 90 dias. É um limite "proposta" do DATA_MODEL, não um defeito deste código.
Sugestão: decidir em T-055 (subir o limite para o que o app permite ou registrar o risco).

## Resolução

| ID | Severidade | Situação | Resolução |
|---|---|---|---|
| G1 | Grave | Resolvido | Opção preferida: I-08 para tarefas passa a "única por `date`, >= 1, lacunas aceitas" (DATA_MODEL); itens de checklist seguem 1..n. Teste exporta o estado depois de remover, mudar a data e dar horário pelos casos de uso; o teste das fixtures acompanha a regra |
| M1 | Menor | Resolvido | `FORBIDDEN` inclui surrogate solto; DATA_MODEL atualizado; teste em `export.test.ts` |
| M2 | Menor | Resolvido | `data` em `canonicalize` é `Record<keyof AppState, string>` (campo novo não compila); teste compara as chaves |
| M3 | Menor | Resolvido | `headerProblems` em `domain/model/export-format`, com teste (recusa a fração de `toISOString()`); quem chama vem com `exportData` |
| M4 | Menor | Aceito | Não é defeito da exportação: exige cerca de 55 conclusões por dia durante 90 dias, e o limite de 5000 é "proposta". A decisão fica na T-055 (anotada no TASK_BACKLOG) |

Veredito: reprovado
