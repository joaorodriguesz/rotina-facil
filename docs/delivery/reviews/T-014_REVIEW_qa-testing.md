Veredito: aprovado

# Revisão T-014 — qa-testing (dono: engineering)

Branch `task/t-014-modelo-de-dominio-calendario-proprio-dat`, `git diff main...HEAD` (14 arquivos, 760 linhas). Comparado com o critério de T-014 (TASK_BACKLOG), DATA_MODEL, RN-01, RN-02, RN-08, RN-73, D-48 e ARCHITECTURE (domínio puro). O veredito é `reprovado` só por G1, que é de documentação e barato de resolver. O código e os testes estão corretos.

## Evidência executada (saída real, nesta revisão)
- `npm run typecheck`: exit 0.
- `npm run build`: exit 0 (7 módulos, `index-*.js` 11,55 kB, gzip 4,96 kB).
- `npm run test:unit`: 5 arquivos, 86 testes passando.
- `npm run test:unit-node`: 14 de 14 passando.
- `npm run check:static`: layers OK (17 arquivos, 0 violações), sinks OK, icons OK. `check:trace` OK: 61 RN na fonte, 49 confirmadas, 3 com teste, 46 pendentes (aviso esperado).
- `npm run check:static:selftest`: 76 verificações em 17 regras, OK.
- `npm run check:ux`: 24 frases encontradas, OK.
- Domínio puro: grep em `src/domain` não achou `Date`, `Math.random`, DOM nem `window`. `Date` aparece só no teste, para conferir 47.847 dias de 1970-01-01 a 2100-12-31 (número do dia, volta e dia da semana). O algoritmo de dias civis é independente do `Date`.

## Conferido por conta própria
- Bissextos: 1900 não, 2000 sim, 2024 sim, 2100 não. Correto no código e no teste.
- Dias da semana: 2024-02-29 quinta (3), 2000-01-01 sábado (5), 1970-01-01 quinta, 2100-01-01 sexta, 2100-12-31 sexta. A tabela do teste confere e o laço completo contra o relógio fecha.
- Virada de ano: 2026-12-31 + 1 = 2027-01-01. A semana 2026-12-28..2027-01-03 está certa. Fronteiras 1970-01-01 -1 e 2100-12-31 +1 devolvem `null`.
- Tabela de RN-02: reconstruí as 60 classes de minuto. `rest = m % 15` com `rest <= 7` descendo e `rest >= 8` subindo reproduz exatamente 00-07, 08-22, 23-37, 38-52 e 53-59. Duração sobe sempre ao próximo múltiplo de 15.
- 24:00: só como fim (`checkGridTime` end 15..1440, start 0..1425). Fora da grade é rejeitado sem arredondar.
- weekStart: padrão segunda, 7 inícios testados, semana gravada mantém o `weekStartDay`.
- Limites de RN-73 e D-48: cada valor confere com a regra. Limite e limite+1 testados para 6 contagens e 3 textos, com pontos de código (emoji).

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave (documentação, regra 13): `docs/data/DATA_MODEL.md` não foi atualizado. As linhas 28, 57 e 213 mandam `weeks.weekStart` = "segunda-feira real (`NOT_MONDAY`)", e não existe `weekStartDay` no modelo. O backlog de T-014 e `types.ts` (`Week.weekStartDay`) já aceitam semana que começa em qualquer dia. O decodificador de T-017 e o validador de T-055 seguirão o DATA_MODEL e rejeitariam como inválida uma semana legítima gravada com início no domingo. Também falta o campo no exemplo de `weeks` e na ordem de chaves da exportação. DATA_MODEL e ARCHITECTURE seção 8 devem registrar `weekStartDay` (0..6), trocar `NOT_MONDAY` por "o primeiro dia coincide com `weekStartDay`", e manter a regra "a confirmar com business-product" como pendência numerada (D-xx) e não só em comentário de código. | Resolvido: commit 1bb2b3e. Conferi DATA_MODEL (linhas 28, 34, 57, 58, 131, 214, 220) e ARCHITECTURE (linhas 81, 157, 160): `weekStartDay` 0..6 em `weeks` e `settings`, `WEEK_START_MISMATCH` no lugar de `NOT_MONDAY`, e D-66 pendente registrada em USER_DECISIONS. |
| G2 | grave só se ficar sem registro: DATA_MODEL linha 15 fixa datas em 2000..2100, e o calendário aceita 1970..2100 (o backlog manda 1970-2100). Não é bug de código (o calendário é mais amplo e o decodificador pode estreitar), mas é divergência entre dois documentos oficiais. Decisão desta revisão: o intervalo do calendário fica 1970..2100 (backlog) e os dados gravados ficam 2000..2100, igual aos carimbos (946684800). T-017 deve estreitar nos decodificadores e ter teste de 1999-12-31 rejeitada e 2000-01-01 aceita. | Resolvido: DATA_MODEL linhas 15 e 58 e ARCHITECTURE linha 81 dizem que o calendário aceita 1970..2100 e os decodificadores de dados gravados restringem a 2000..2100. Fica para T-017 o teste de 1999-12-31 rejeitada. |
| M1 | menor: a última semana do intervalo é incoerente. `firstDayOfWeek('2100-12-31')` devolve `2100-12-27` (não nulo), mas `weekDates('2100-12-27')` devolve `null` (a semana passa de 2100-12-31). O mesmo vale para a semana de 1970-01-01 (`null`). Esperado e documentado, mas T-029 e T-037 precisam tratar esse `null` como "fim do calendário" e não como erro. Sugestão: nota no JSDoc de `weekDates` ou teste do par. | — |
| M2 | menor: `resolveWeek` com semana gravada devolve a semana gravada sem conferir se ela contém `date`. Se o início mudar (segunda para domingo) com a semana de 21 a 27/12 gravada, a data 28/12 (segunda, não gravada) resolve para a semana de domingo 27/12 a 02/01, que se sobrepõe à gravada em 27/12. A regra "a confirmar" não define o desempate. Está documentado como "a busca é de quem chama", mas não há teste de sobreposição. T-029 precisa decidir (por exemplo, a gravada vence nos dias que ela cobre e a nova começa no dia seguinte). Registrar como pergunta para `business-product`. | — |
| M3 | menor: validação inconsistente. `addDays` e `fromDayNumber` devolvem `null` em entrada inválida, mas `dayOfWeek`, `diffDays`, `compareDates` e `firstDayOfWeek` lançam `RangeError` (via `toDayNumber`) com data inválida. `firstDayOfWeek` aceita `weekStart` fora de 0..6 sem validar: 7 age como 0 e -1 como 6. Sugestão: `isDayOfWeek` no início ou documentar que o chamador valida. Sem teste para esses dois casos. | — |
| M4 | menor (cobertura de citação): os testes com "RN-08" no título de bissextos, soma de dias e laço contra o relógio testam o calendário (D-17, backlog), não a regra RN-08. RN-08 tem 3 cláusulas: hora de parede, semana na segunda e "mudança de fuso ou de horário de verão não move itens". As duas primeiras estão cobertas. A terceira não tem teste, só a ausência de `Date` no domínio, que `check:layers` cobre. Em RN-01, o teste cobre 24:00 só como fim e "22h à meia-noite", mas não "início < fim". Em RN-02, `roundDurationUp(20) = 30`, o par "9h05 às 9h10 = 09:00-09:15" e o aviso "subi de 5 para 15" não estão testados como linhas da tabela (só 5 e 16). Isso não é cobertura falsa grave, e tirar RN-01, RN-02 e RN-08 do `trace-pending.json` está defensável. Sugestão: renomear os títulos de calendário puro para "calendário (D-17)" e acrescentar as linhas faltantes da tabela de RN-02 em T-021. | — |
| M5 | menor: `roundTimeToGrid(23h53)` devolve 1440, válido só como fim. Se o chamador usar o resultado como início, `checkGridTime(…,'start')` o recusa. O JSDoc já diz "cabe só como fim". T-021 deve ter teste de "início 23h53" (pergunta, RN-31). Sem ação aqui. | — |
| M6 | menor: `roundDurationUp` devolve `null` acima de 1440, mas RN-10 limita a duração a 8 h (480) e manda "perguntar". O teto de 480 fica com T-021 e T-035. Convém uma linha de contrato no JSDoc. | — |

## Conferência do trace e da documentação
- `trace-pending.json` coerente: saíram RN-01, RN-02 e RN-08, e cada uma tem teste citando o ID. `check:trace` confirma (3 com teste, 46 pendentes). RN-73 é "Proposta (D-28)" e não entra na lista de confirmadas, mas T-014 a cobre com teste mesmo assim.
- CHANGELOG e README foram atualizados e conferem com a saída (46 de 49).
- Nenhum dado pessoal, secret, rede ou dependência nova no diff.

## Tabela de resolução
| Pendência | Quem | O que resolve |
|---|---|---|
| G1 | engineering | DATA_MODEL e ARCHITECTURE com `weekStartDay` e a validação do primeiro dia; pendência "a confirmar" numerada |
| G2 | engineering | Decisão 1970..2100 (calendário) x 2000..2100 (dados) registrada; nota em T-017 |
| M1..M6 | engineering / T-021 / T-029 | Opcionais; M2 e M3 devem virar pergunta ou teste em T-029 |

Nenhum código precisou mudar.

## Reavaliação (após o commit 1bb2b3e)
- G1 e G2 resolvidos (ver tabela); veredito alterado de reprovado para aprovado. `npm run typecheck` exit 0; `npm run check:static` OK (check:trace: 46 pendentes, aviso esperado).
- M7 (menor): `docs/data/diagrams/er.drawio` e `erd.drawio` ainda dizem "weekStart, segunda". Não é grave: é diagrama, a fonte de verdade é o texto já corrigido e nenhum código ou decodificador lê o desenho. É desatualização (regra 13); corrigir para "weekStart (1º dia segundo weekStartDay), weekStartDay" antes ou junto de T-017.
