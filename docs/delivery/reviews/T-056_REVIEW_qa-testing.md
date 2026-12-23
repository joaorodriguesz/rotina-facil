# Revisão T-056: qa-testing

- Data: 2026-12-23
- Branch: `task/t-056-fixtures-hostis-por-categoria-e-mensagen` (commit 48558e6), `git diff main...HEAD`
- Aceite: linha T-056 do `docs/planning/TASK_BACKLOG.md`

## Evidência

- `npx vitest run`: 56 arquivos, 1672 testes, todos passaram.
- `npm run typecheck` e `npm run check:static`: sem falha (o `check:trace` avisa 22 RN ainda sem teste, pendência anterior a esta tarefa).
- Não executados: E2E (fora do pedido), build, webkit, cobertura.
- Mutação em cópia no scratchpad (o código do repositório não foi alterado): com cada proteção retirada, `hostile.test.ts` ou `normalize-typed.test.ts` teve ao menos uma falha.

| Categoria ou proteção | Falhas sem a proteção |
|---|---|
| Campo desconhecido; nome da chave ecoado no erro | 4; 4 |
| Tipo errado (conferência de texto) | 1 |
| Contador incoerente | 3 |
| `__proto__`, `constructor`, `prototype` | 4 |
| Texto gigante: limites de comprimento; limite antes de normalizar; tamanho do arquivo | 3; 1; 1 |
| HTML e CSS em campo fechado (enumerações) | 3 |
| Versão futura | 1 |
| Referência inexistente (tipo; atividade da sessão) | 4; 1 |
| `BroadcastChannel` (aceitação frouxa; chave extra) | 1; 1 |
| Truncagem do `path` na mensagem | 1 |
| Teto de `normalizeTyped` | 1 |

As mutações não retiraram todas as conferências de cada categoria (por exemplo, em tipo errado só a de texto).

## Mensagens (SEC-14)

`importErrorMessage` usa só a frase da tabela por código e o `path`, cortado em 80 pontos de código. Os testes conferem que o marcador dos valores injetados, `<` e `>` não aparecem no erro nem na mensagem. Nenhum eco de valor encontrado.

## `normalizeTyped`

Trocar a ordem (antes NFC e depois `trim`; agora `trim` e depois NFC) não mudou o resultado em nenhum caso comparado: todos os pontos de código em cinco contextos, mais combinações de espaços Unicode e marcas. Diferença intencional só acima de 1000 unidades UTF-16 (depois de colapsar os espaços): o texto não é normalizado e é recusado pelo comprimento. O maior limite dos campos que usam a função é 80 pontos de código, então nenhum texto válido é afetado.

## Graves

Nenhum.

## Menores

- **M1.** O caso de marcas combinantes, pedido para a T-056 pela revisão da T-055, não está em `tests/fixtures/hostile/`. Está coberto em `tests/unit/import-validate.test.ts` (linha 90) e em `tests/unit/normalize-typed.test.ts`.
- **M2.** `importErrorMessage` ainda não tem consumidor. A parte do SEC-14 "exibido como texto" só pode ser testada na tela: incluir na T-058 um caso com `path` e texto com HTML exibidos como texto.
- **M3.** O SEC-08 pede "estado antes = depois" para as fixtures hostis. Os testes passam só pelo validador, que é puro e não toca o banco; a conferência com o banco cabe ao fluxo de importação (T-057 e T-058). Não está no texto do aceite da T-056.

## Resolução

| Achado | Gravidade | Situação | Onde tratar |
|---|---|---|---|
| M1 | Menor | Aberto, coberto em outro arquivo | Opcional, nesta tarefa |
| M2 | Menor | Aberto | T-058 |
| M3 | Menor | Aberto | T-057 / T-058 |

Veredito: aprovado
