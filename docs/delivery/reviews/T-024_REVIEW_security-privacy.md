Veredito: aprovado

# T-024 — Revisão de segurança e privacidade (security-privacy)

> Revisor: `security-privacy` (não é o dono; dono: `engineering`). Branch `task/t-024-repositorios-de-fixos-e-atividades-e-cas`, 3 commits sobre `main` (`git diff main...HEAD`: 12 arquivos, +725/-1; só `src/persistence/repositories`, `src/app/usecases`, 2 testes, README, CHANGELOG e a linha do backlog). Data: 2026-12-21. Nada foi editado no produto e nada foi commitado; os ataques abaixo rodaram em arquivo temporário fora do repositório (config do Vitest com `root` no produto, `fake-indexeddb`).

## O que foi verificado e como

**Comandos (saída real):**
| Comando | Resultado |
|---|---|
| `npm ci --ignore-scripts` | ok |
| `npm audit` | found 0 vulnerabilities |
| `npm run typecheck` | sem erros |
| `npm run build` | `tsc --noEmit` ok; "CSP injetada em dist\index.html" |
| `npm run test:unit` | 26 arquivos, 942 testes, todos passam |
| `npm run test:unit-node` | 19 testes, 19 passam, 0 falham |
| `npm run check:static` | check-layers OK (60 arquivos, 0 violações); check-sinks OK (60); check-icons OK (61); check-trace OK (RN na fonte 61; 42 pendentes, aviso esperado) |
| `npm run check:static:selftest` | OK (76 verificações em 17 regras) |
| `npm run check:ux` | ok: 24 frases |
| `npm run test:coverage` | statements 95,62%; branches 88,94%; funções 98,75%; linhas 99,31% (repositórios: linhas 99,25%) |

`package.json` e `package-lock.json` não aparecem no diff: **nenhuma dependência nova**.

**Ataques rodados (123 testes temporários, 122 passaram de início; o 1 que "falhou" é o M3):**
- **Lote tudo ou nada.** Lote misto de 5 itens (fixo, atividade, fixo noturno = par, atividade, fixo; 6 gravações em `fixed`/`activities`, mais os `put` do contador no `kv`). Forcei `put` lançando em cada posição 1..14, em quatro alvos (`fixed`, `activities`, `kv`, qualquer store), com banco vazio e com banco já preenchido (inclui um par). Resultado: em todo caso em que a falha disparou (1ª, meio, última, 1ª e 2ª metade do par), a promessa rejeitou, o estado lido do banco ficou **idêntico** ao anterior, o contador de IDs (`kv`) ficou **idêntico** (nada de ID queimado) e o estado da store em memória não mudou. 0 falhas.
- **Tipo inexistente no 5º item** de lote misto: `INVALID_RECORD` com `DANGLING_REF`; fixos, atividades e contador intactos.
- **Limites exatos (RN-73).** 60 fixos num lote: ok; o 61º: `LIMIT_REACHED`. 58 fixos + 1 noturno (2 registros) = 60: ok. 40 atividades: ok; 41ª: `LIMIT_REACHED`; com 40 atividades, um fixo ainda entra (limites independentes). O teste do agente cobre 59 + par recusado inteiro, sem metade gravada.
- **Concorrência.** Três `execute` simultâneos (duas stores sobre o mesmo `db` e uma delas com 2 chamadas) com 59 fixos: exatamente 1 vence, 60 fixos, 60 IDs distintos (a contagem e a gravação estão na mesma transação). Dois `confirmReview` em paralelo na mesma store: 8 fixos, 4 `pairId` (2 pares), sem colisão de ID.
- **Inverso.** Confirmar lote misto e desfazer devolve o estado **exato** (carimbos, ids, `pairId`); inverso do inverso refaz; ID seguinte não reutiliza os do lote desfeito. `restoreItemsState` entre estado com par, estado com meia-par (após `removeFixed`) e de volta: igual ao snapshot nos três sentidos, sem `BAD_PAIR` (a leitura final aborta a transação se houver).
- **Remover metade do par (I-14).** Remover a metade de menor ou de maior `id`: a outra fica com `pairId` nulo, `updatedAt` carimbado, `listFixed` sem `BAD_PAIR`; remover as duas funciona.
- **Decodificadores sem vazar valor.** Marcador `SEGREDO-XYZ` no título e em outros campos (horário fora da grade, tipo inexistente, campo extra em atividade, título de 260 caracteres, `sessions` negativo, `days`, `priority`, `window`, `typeId` como string, dias vazios): `JSON.stringify(error)`, `message` e `stack` sem o marcador; só códigos e caminhos.
- **Deadlock.** `confirmReview.run` e `restoreItems.run` não chamam `store.execute` (lido no código e confirmado pelo uso nos testes com a fila da store); nada é gravado ao montar o caso de uso (`confirmReview(...)` só cria o objeto).
- **Camadas.** `check:static` sem violações; `src/app` importa de `persistence/repositories` e `domain`, nunca o contrário.

## Critério de T-024 contra o código
| Critério | Resultado |
|---|---|
| Confirmar N itens, tudo ou nada, uma transação (RN-75, RF-05) | Atendido: `confirmItems` = um `runTransaction` readwrite; retorno `err` ou exceção faz `abort`. Provado por falha forçada em todas as posições. |
| Limites de RN-73 recusam o 61º fixo e a 41ª atividade | Atendido (ver M4 sobre o que "fixo" conta). |
| Nada gravado antes de "Confirmar" | Atendido. |
| Falha no meio não deixa gravação parcial | Atendido, para todas as posições (o teste do agente cobre só a 3ª). |
| Lidos de volta idênticos pelos decodificadores | Atendido: `tx.put`/`tx.getAll` decodificam; teste do agente compara. |
| Inverso, lote de 8 itens = 1 passo (RF-17) | Atendido; `adjustDelta` 0 e `Object.is(inverse.adjustDelta, 0)` (sem `-0`). Segue o padrão de T-019/T-016. |

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: `confirmReview` copia cada item só na superfície (`{ ...item }`); o array `days` e o objeto `window` continuam compartilhados com o chamador. Provado: `days.push(1)` depois de montar o caso de uso mudou o fixo gravado para `[0,1]`. A tela (T-033) não deve reutilizar o array, ou o caso de uso deveria copiar `days` e `window` ao montar. | — |
| M2 | menor: o `inverse` restaura o `before` da **store em memória**. Se alguém gravar por `createFixed`/`removeFixed` direto no banco, fora da store, o desfazer apaga ou reverte essa gravação (provado: fixo criado fora da store some no desfazer). É o mesmo padrão de T-019 e vale a regra "toda gravação da UI passa pela store"; vale registrar isso em T-033/T-035. | — |
| M3 | menor: item `fixed` com campo extra é aceito e o campo ignorado em silêncio (os campos são copiados um a um), enquanto item `activity` com campo extra é recusado pelo decodificador. Sem vazamento nem gravação indevida; só assimetria. | — |
| M4 | menor (documental): a dúvida 1 (contar registros ou fixos lógicos) está decidida no código por **registros** e isso está certo (ver parecer); falta uma frase em DATA_MODEL/RN-73 dizendo que o limite de 60 conta registros da store `fixed` (par = 2), para a importação (`LIMIT_EXCEEDED`, I-07) usar a mesma conta. | — |
| M5 | menor: `days` duplicado (`[0,0]`) ou fora de ordem (`[3,1]`) é aceito pelo decodificador e gravado como veio. Não é regressão de T-024 (decodificador de T-017); o interpretador deve normalizar e a tela de revisão não deve deixar passar. | — |
| M6 | menor: o título `RN-01:` em `items-repositories.test.ts` não leva o sufixo `a`, mas o teste só cobre a leitura de volta do registro, não a regra inteira. A justificativa do agente ("RN-01 já tinha teste", em `grid.test.ts`) é verdadeira (RN-01 não está em `trace-pending.json`), então não esconde lacuna; por convenção do projeto, `RN-01a` seria mais fiel. RN-66 e RN-75 seguem em `trace-pending.json` e os testes novos citam só `RN-66a` e `RN-75a`: rastreabilidade honesta. | — |

Nenhum achado grave (G).

### Tabela de resolução
| Grave | Estado |
|---|---|
| (nenhum) | — |

## Parecer sobre a decisão de negócio (dúvida 1)
- **Contar registros ou fixos lógicos? Contar registros (como está).** O DATA_MODEL define o limite sobre a store (`fixed` "Máx. 60"; I-07 "ao gravar `LIMIT_REACHED`"), e RN-66 trata o par como "duas regras" com `pairId`; o limite existe por desempenho e cota (RN-73, D-28), que dependem de registros. Contar lógicos faria o banco passar de 60 registros e a importação teria duas contas. Custo: um plantão consome 2 das 60 vagas; vale avisar isso na mensagem de limite (tela de T-033).
- As dúvidas 2 a 4 do agente **não estão no repositório** (README e CHANGELOG remetem a "dúvida abaixo", mas só a 1 aparece; o texto das outras não me foi entregue). Não emiti parecer sobre elas; se o agente as listar, elas vão para `business-product`.

## Conclusão
Código pequeno, transação única, decodificação na gravação e na leitura, erros só com códigos e caminhos. Todas as tentativas de quebrar a atomicidade, o limite, o par e o inverso falharam em quebrar. Aprovado; os menores não bloqueiam a entrega.
