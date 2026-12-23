# T-055: revisão de segurança e privacidade

- Data: 2026-12-23
- Branch: `task/t-055-validador-de-importacao-por-lista-de-per`, commit `6a38b0a` (`git diff main...HEAD`)
- Método: leitura do diff, do validador, dos decodificadores e dos requisitos (linha T-055 do `TASK_BACKLOG.md`, SEC-07 a 11 e 14, DATA_MODEL, ARCHITECTURE 9). Testes temporários adversariais fora do repositório (Node e `fake-indexeddb`, não em navegador). `tsc --noEmit`, `check:layers`, `check:sinks` e `vitest run` (1626 testes) passaram. E2E não executado. Nenhum código alterado.
- Reavaliação em 2026-12-23 do commit `d020a80`: leitura do diff, busca por outros `normalize` antes da medida, `tsc --noEmit` e os testes `import-validate` e `decoders` (97 passaram). Suíte completa e E2E não repetidos.

Veredito: aprovado

## Achados

| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: não há limite de comprimento de string antes de normalizar, e um arquivo pequeno congela a validação (detalhe abaixo) | Resolvido: `textProblem` recusa por `text.length > 2 * max` antes de normalizar; vale para importação e leitura do banco, sem recusar texto válido |
| M1 | menor: desfazer a remoção de tarefa (ou a conclusão) no teto de 1000 ativas gera arquivo que o próprio app recusa (detalhe abaixo) | Resolvido: o desfazer que passaria do teto é recusado com `LIMIT` e nada muda, com teste para remoção e conclusão |
| M2 | menor: `nextPosition` usa `Math.max(0, ...lista)` e estoura a pilha com arquivo que a importação pode aceitar | Resolvido (o spread). Aceito o teto de `position` (6000) e o nome `doneTasksImportMax`: passar do teto exige milhares de tarefas sem horário no mesmo dia; mudar mexe no domínio de campo do DATA_MODEL |
| M3 | menor: `validate`, `migrateBackup` e `parseEnvelope` são exportados e `validate` sozinho não faz a conferência da árvore | Resolvido: `validate` confere a árvore. As três seguem exportadas, pois constam em API_CONTRACTS; o limite de tamanho fica em `validateBackupText` |
| M4 | menor: comentários imprecisos sobre os limites | Resolvido |
| M5 | menor: nos formulários, `cleanTitle` e `checkItemText` normalizam antes de medir (anterior à T-055, fora da importação; detalhe abaixo) | — |

Os detalhes de G1 e M1 a M4 descrevem o estado em `6a38b0a`, antes da correção.

### G1: texto gigante trava a validação (DoS)

`textProblem` (`src/domain/text.ts`) chama `text.normalize('NFC')` antes de conferir o comprimento. `treeProblem` limita profundidade e nós, mas não o comprimento das strings. Com um título formado por marcas combinantes alternadas (`'a' + '\u0301'.repeat(n) + '\u0316'.repeat(n)`) o custo cresce de forma quadrática:

| n | Tempo de `validateBackupText` (Node) |
|---|---|
| 10.000 | 0,4 s |
| 50.000 | 11 s |
| 200.000 | 196 s |

O último caso é um arquivo com menos de 1 MB, muito abaixo dos 25 MB. No app, a aba fica congelada, sem erro e sem como cancelar. Não há perda nem vazamento de dados, e a pessoa precisa escolher o arquivo hostil.

- Requisito: SEC-08 (prioridade B) pede limites de "listas e strings"; ARCHITECTURE seção 9, passo 3, pede comprimento máximo de cada string no percurso da árvore. O aceite da T-055 cita SEC-08..11.
- Sugestão: rejeitar pelo comprimento antes de qualquer `normalize`, por exemplo `if (text.length > 2 * max) return 'OUT_OF_RANGE'` em `textProblem` (vale também para a leitura do banco), ou um teto por string em `treeProblem`. Teste: o caso acima com n grande responde em milissegundos.

### M1: app gera arquivo acima do limite de ativas

Reproduzido no nível de caso de uso: 1000 ativas, remover uma, criar outra, desfazer a remoção. Ficam 1001 ativas e o arquivo exportado é recusado com `LIMIT_EXCEEDED@data.tasks`. `restore` não chama `requireRoom`. Exige o teto de tarefas e um "Desfazer" fora de ordem; não confirmei se a tela permite essa sequência. Sugestão: recusar o desfazer que passaria do teto, com teste junto do de posição.

### M2: `nextPosition` com muitas tarefas no mesmo dia

A importação não limita concluídas, e tarefas concluídas com horário podem estar todas na mesma data. Com 150 mil (arquivo acima de 25 MB, recusado) `nextPosition` lança `Maximum call stack size exceeded` no Node. O limiar em celular pode ser menor que o que cabe em 25 MB (hipótese, não medida). Só ocorre com arquivo hostil. Sugestão: trocar o spread por `reduce`. Relacionado: o decodificador ainda limita `position` a 6000 (`activeTasksMax + doneTasksImportMax`), e o nome `doneTasksImportMax` deixou de descrever o uso.

### M3: entrada alternativa sem a conferência da árvore

Os decodificadores continuam recusando chave extra, então não vi poluição de protótipo por `validate`. Mas quem o chamar direto perde os limites de profundidade, nós e tamanho. Exportar só `validateBackupText` (e o que a T-059 precisar), ou documentar.

### M4: comentários

`MAX_NODES` diz que cada valor ocupa "bem mais de 13 bytes"; o `export-max.json` mede 13,4 em média e há registros com cerca de 7 (`suppressed`). Os limites de quantidade impedem que um arquivo legítimo chegue a 2 milhões de nós, então o efeito é só no texto.

### M5: mesmo padrão no texto digitado ou colado

`cleanTitle` (`src/app/review.ts`, usado em títulos de tarefa, fixo, atividade, nome de tipo e item de subrotina) e `checkItemText` (`src/domain/rules/subroutine.ts`) chamam `normalize('NFC')` sobre o texto inteiro antes de qualquer limite, e não encontrei `maxLength` nos campos. Colar uma sequência longa de marcas combinantes congelaria a própria aba. O arquivo importado não passa por aí, e o texto livre da entrada é limitado a 2000 caracteres antes do interpretador. Não reproduzido na tela. Sugestão: recusar pelo comprimento antes de normalizar ou pôr `maxLength` nos campos, em tarefa própria.

## Conferido sem achado

- **Lista de permissão:** chave extra ou faltante recusada em todos os níveis testados; objetos novos campo a campo; enumerações fechadas; `rotinafacil-raw` recusado com `BAD_FORMAT`.
- **Prototype pollution:** `__proto__`, `constructor` e `prototype` recusados, inclusive com escape `\u005f`; `toString` como chave vira `UNKNOWN_KEY`; `Object.prototype` intacto.
- **Outros limites:** 10 mil níveis, 3 milhões de nós, objeto com 1,5 milhão de chaves, 1,9 milhão de registros vazios, listas de `days` e `reminders` gigantes e string de 10 MB sem marcas combinantes terminam em menos de 2 s; no máximo 20 erros. O tamanho é conferido antes do `JSON.parse`; conferir `File.size` antes de ler cabe à T-057/T-058.
- **Eco de valores:** erros só com código e caminho montado pelo código; a mensagem do `JSON.parse` não sai; a mudança em `UNKNOWN_KEY` remove o nome da chave.
- **Tudo ou nada:** o validador é puro, não toca o banco, e só devolve estado quando não há nenhum erro. SEC-11 (cópia e substituição) é de T-053 e T-057.
- **Referências cruzadas:** tipos (fixos, cópias, atividades, tarefas, itens, lembretes), atividade das sessões, `suppressed` para a cópia da semana, pares, IDs e contadores.
- **Arquivo do próprio app:** `export-v1` e `export-max` passam na ida e volta; desfazer a remoção de tipo com outro de mesmo nome criado depois não gerou arquivo recusado. A exceção encontrada (M1) foi corrigida.
- Sem dependência nova e sem secret no diff.

## Para as próximas tarefas

As fixtures hostis (T-056) devem incluir o caso de marcas combinantes do G1.
