Veredito: aprovado

# T-005 — Revisão de segurança e privacidade (security-privacy)

Revisor: security-privacy (não é o dono; dono: qa-testing). Branch `task/t-005-vitest-test-commands-json-com-comandos-r`, comparada com `main` (`git diff main...HEAD`, 26 arquivos). Árvore limpa antes da revisão; nada foi editado além deste arquivo.

## O que foi verificado
- **Dependência única.** `package.json`: só `vitest` 5.1.2 (exata, `save-exact=true` no `.npmrc`) em devDependencies; `engines.node` passou de `>=22` para `>=22.18`; nenhum `@vitest/coverage-*` no `package.json` nem no lock (as menções são só `peerDependencies` opcionais do próprio vitest, não instaladas). Nenhuma versão existente do lock mudou nem pacote foi removido (comparação programática com o lock de `main`).
- **Pacotes novos no lock (20), campo `license`:** MIT para 19 (`@jridgewell/resolve-uri` 3.1.3, `@jridgewell/sourcemap-codec` 1.6.0, `@jridgewell/trace-mapping` 0.3.31, `@types/chai` 5.2.3, `@types/deep-eql` 4.0.2, `@types/estree` 1.0.11, `@vitest/mocker` 5.1.2, `@vitest/spy` 5.1.2, `assertion-error` 2.0.1, `chai` 6.3.0, `es-module-lexer` 2.3.2, `estree-walker` 3.0.3, `magic-string` 1.5.2, `obug` 3.0.0, `std-env` 4.3.0, `tinybench` 6.2.5, `tinyexec` 1.6.0, `vitest` 5.1.2, `why-is-node-running` 3.2.1) e Apache-2.0 para `expect-type` 1.4.0. Nenhuma licença copyleft (forte ou fraca). Todos resolvem em `registry.npmjs.org` e têm `integrity`. (`picomatch` e `tinyglobby` já estavam no lock.)
- **Scripts de instalação.** Nenhum pacote novo tem `hasInstallScript`; `.npmrc` mantém `ignore-scripts=true`. `npm ci --ignore-scripts` ok.
- **Auditoria (só leitura):** `npm audit --omit=dev` e `npm audit`: 0 vulnerabilidades.
- **Execução real:** `typecheck` ok; `build` ok (7 módulos, 11,55 kB, 4,96 kB gzip); `test:unit` 4/4 verdes (Vitest 5.1.2); `test:unit-node` 14/14; `check:static` ok (layers, sinks 12 arquivos, icons 13 arquivos, trace: 61 RN, 49 confirmadas, 0 com teste, 49 pendentes, com aviso); `check:static:selftest` 76 verificações em 17 regras; `check:ux` 24 frases. Nenhuma falha.
- **Classificação "confirmada" (49 de 61).** `BUSINESS_RULES.md` tem 49 status "Confirmada...", 2 "Meta:", 9 "Proposta", 1 "Hipótese". Exceções conferidas: RN-28 e RN-35 ("Meta: Confirmada; contagem/definições: Proposta") ficam fora (correto: o detalhe ainda é proposta); RN-71 ("Confirmada (mitigação)...") e RN-77/80/81 ("Confirmada (conceito/condição/ajuste); ...= hipótese") contam como confirmadas, coerente com a regra documentada em `trace.mjs`. A lista pendente tem 49 IDs, igual às confirmadas, sem repetição.
- **test-commands.json.** Novas suítes `unit` (`npm run test:unit`) e `trace` (`npm run check:trace`); ambos os scripts existem e rodaram verdes. `unit-node` e `ux` constam na nota, mas não como suíte (ver M4). Executáveis e argumentos dentro da lista permitida.
- **Fixtures e self-test.** Há pares `clean`/`violation` para `uncovered-confirmed-rn` e `stale-pending`, ligados ao selftest (76 verificações verdes). Fixtures só com dados fictícios; sem segredo nem dado pessoal em nenhum arquivo do diff.
- **Dados pessoais / segredos.** A tarefa não toca dados do usuário nem rede; nada de segredo no diff.

## Tentativas de contornar `check:trace` (executadas com fixtures minhas, fora do repositório)
| Tentativa | Resultado |
|---|---|
| RN citada em comentário de linha (`// it('RN-01...')`) | Bloqueada (RN reportada sem cobertura) |
| ID em string fora de título (`'RN-03'` em variável ou corpo do teste) | Bloqueada (coberto também por teste unitário) |
| RN não confirmada / inexistente na lista pendente (RN-99) | Bloqueada (`stale-pending`) |
| RN repetida na lista pendente | Bloqueada (`stale-pending`: IDs repetidos) |
| RN confirmada fora da lista e sem teste | Bloqueada (`uncovered-confirmed-rn`) |
| Citação em comentário de bloco (`/* \n it('RN-02: x') \n */`) | **Passa sem violação** |
| `it.skip('RN-03...')`, `it.todo('RN-04...')`, `describe.skip('RN-05')` | **Passa sem violação** (regex aceita `it.<qualquer>`) |
| Título com faixa ("RN-06..RN-07") | Conta só os dois extremos literais; "RN-06 a RN-09" não cobre as do meio. Sem contorno |
| ID dentro de template string multilinha com `it('RN-08...')` na linha | **Passa sem violação** |
| Teste sem asserção (`it('RN-09: ...', () => {})`) | **Passa sem violação** (o portão confere citação, não conteúdo) |
| Arquivo `*.test.*` fora do que o Vitest executa (ex.: `tests/other/x.test.js`, `.test.tsx`) | **Passa sem violação** (o `check-trace` lê qualquer `*.test.{ts,tsx,js,mjs,mts}` sob `tests/`; o Vitest só roda `tests/unit/**/*.test.ts`) |

Conclusão: o critério literal da T-005 (falha sem teste citando o ID; passa com fixture completa; lista "a cobrir") está cumprido. O portão é de **citação**, e as lacunas acima só permitem cobertura "no papel" por ação deliberada de quem escreve o teste; a revisão de PR e a T-088 continuam sendo a barreira real.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: `it.skip`, `it.todo`, `describe.skip` (e `.skipIf`) contam como cobertura. Sugestão: só aceitar `it`, `it.each`, `it.concurrent`, `describe` sem `.skip/.todo/.skipIf/.fails`; fixture `violation` correspondente. Fazer antes de T-014 ou, no mais tardar, antes de T-088 | — |
| M2 | menor: linhas dentro de comentário de bloco `/* ... */` e de template string multilinha contam como citação. Sugestão: remover comentários de bloco antes de varrer | — |
| M3 | menor: `check-trace` lê `*.test.*` que o Vitest não executa (`.js`, `.tsx`, `.mts`, pastas fora de `tests/unit`). Sugestão: restringir ao mesmo conjunto de `vitest.config.ts` e do `node --test` (ou derivar a lista dele); documentar onde ficam E2E (Playwright) quando T-007 chegar | — |
| M4 | menor: `test-commands.json` lista `unit` e `trace`, mas não `unit-node` nem `ux`, embora a nota diga que existem; `check:trace` já roda dentro de `check:static` (execução em dobro, só custo). Sugestão: alinhar a nota ou incluir as suítes | — |
| M5 | menor (informativo): o portão não verifica que o teste que cita a RN tem asserção; aceitável por ser G6 de rastreabilidade, mas a T-088 deve registrar isso como limite conhecido | — |

Nenhum achado grave. Pendências de processo (fora do escopo desta revisão): o "sim" da pessoa para o Vitest e a confirmação de D-56 constam no título da tarefa; o revisor não os encontrou registrados no diff e o orquestrador precisa registrá-los antes da entrega.
