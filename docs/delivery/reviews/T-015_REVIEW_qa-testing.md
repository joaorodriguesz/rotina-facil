Veredito: aprovado

Revisor: qa-testing (não é o dono; dono: engineering). Branch `task/t-015-regras-de-itens-sobreposicao-uniao-de-fi`, commit 88c4488, comparado com `main` (`git diff main...HEAD`).

## O que foi verificado
Critério de T-015, RN-01 (24:00), RN-03, RN-04, RN-05 (a..d), RN-09, RN-66, RF-03e, RF-07, `docs/quality/trace-pending.json`, `scripts/lib/trace.mjs` e os três arquivos de teste novos.

Comandos rodados nesta sessão (saída real, todos com código de saída 0):
- `npm ci --ignore-scripts`: 0 vulnerabilidades.
- `npm run typecheck` e `npm run build`: sem erro; "CSP injetada em dist\index.html".
- `npm run test:unit`: 8 arquivos, 145 testes passando.
- `npm run test:unit-node`: 19 passando, 0 falhas.
- `npm run check:static`: layers OK (20 arquivos), sinks OK, icons OK; check:trace "RN na fonte: 61; confirmadas: 49; com teste: 8; PENDENTES: 41".
- `npm run check:static:selftest`: OK (76 verificações em 17 regras).
- `npm run check:ux`: OK (24 frases).
- `npm run test:coverage`: linhas 98%, ramos 96,49%; `domain/rules` 100% de linhas.

Leitura do código quanto a bordas (por leitura e pelos casos de tabela; não achei falha):
- Intervalos: encostando, contido, idêntico, encadeado, dia cheio 0..1440 e fim 24:00 estão certos e testados (meio aberto; `unionIntervals` funde encostados com `<=`). `freeGaps` recorta bloqueios fora do dia e usa `Math.max`, correto. Entrada inválida recusa a lista inteira, sem lançar.
- `splitOvernight`: 00:00 como fim só vira 24:00 quando início > 0; 0..0 é ZERO_LENGTH; 23:45-00:15 é par; domingo vira segunda (mapa `(d+1)%7`); 1440 como início e valores fora da grade são recusados. `overnightSecondDate`: 31/12 vira 01/01, fevereiro bissexto e comum certos, 2100-12-31 devolve `null` (limite do calendário de T-014).
- Determinismo: sem `Date`, `Math.random`, DOM ou import fora do domain (`check:layers` e `check:sinks` verdes). A entrada não é mutada (cópia antes do `sort`).

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: cobertura falsa de RN-05. O texto de RN-05 tem 4 alíneas e a (b) (sessão sobre sessão só no ajuste manual, com confirmação e marca "conflito") não existe no código nem em teste. O `trace-pending.json` perdeu RN-05, então `check:trace` passa a declarar a regra coberta. O README e o CHANGELOG admitem o buraco, mas a trilha de G6 (D-56), que a T-088 usa para fechar o projeto, não o mostra. Como o `check:trace` casa `\bRN-\d{2}\b`, os títulos `RN-05:` contam como citação e impedem a volta à lista (stale-pending). Recomendação: RN-05 deve voltar para o `trace-pending.json` (conferir o responsável: ajuste manual de sessão, T-027/T-035 e a tela do ajuste), e os títulos dos testes passam a citar as alíneas coladas, `RN-05a`, `RN-05c`, `RN-05d`, que o regex não conta como `RN-05`. Os `it` de RN-03 e RN-04 ficam como estão. Atualizar README (contagem 43) e CHANGELOG. | Resolvido: corrigido nos commits 0226373 e 5c0b766 e reconferido por mim (RN-05 e RN-66 de volta a trace-pending.json, 43 pendentes; títulos RN-05a/c/d e RN-66a; `(d+1)%7` com second.days[i] pareado; teste de duplicado parcial) |
| G2 | grave: RN-66 coberta só em parte. RN-66 é "par com mesmo identificador; editar ou remover uma metade aplica ao par; 'só esta ocorrência' suprime as duas metades". T-015 entrega só a divisão (e o menor id do par); edição, remoção e supressão ficaram para T-019/T-024/T-047. Recomendação: RN-66 também volta para `trace-pending.json` (dono final: T-047, critério "par noturno"), com títulos `RN-66a` para a divisão. Mesmo mecanismo e mesma contagem de G1 (41 + 2 = 43). | Resolvido: corrigido nos commits 0226373 e 5c0b766 e reconferido por mim (RN-05 e RN-66 de volta a trace-pending.json, 43 pendentes; títulos RN-05a/c/d e RN-66a; `(d+1)%7` com second.days[i] pareado; teste de duplicado parcial) |
| M1 | menor: RN-09 também diz "sessões travadas e já alocadas, dentro do dia ativo e respeitando o intervalo (RN-07)". `freeGaps` recebe `blocked` e `bounds`, então serve para travadas e dia ativo, mas o intervalo mínimo (RN-07, ainda pendente) não é aplicado. Aceitável manter RN-09 coberta, desde que T-025 cite que o intervalo é o que falta. | — |
| M2 | menor: RN-04 ("nenhuma operação automática altera ou sobrepõe fixo") está coberta só pela função `checkSessionPlacement`. As operações automáticas (propor T-025, reajustar T-047, importar T-055) precisam de teste próprio citando RN-04 quando existirem; vale registrar isso nos critérios dessas tarefas. | — |
| M3 | menor: em `splitOvernight`, `first.days` e `second.days` saem ordenados cada um, então o par posicional se perde (ex.: `[4,6]` dá segundas metades `[0,5]`; o índice 4 aponta para 0 e não para 5). O vínculo correto é sempre `(d+1)%7`. Registrar essa regra no comentário (ou devolver os dois dias juntos) antes de T-047 consumir o par pelo índice. | — |
| M4 | menor: `findFixedOverlaps` e `intervalsOverlap` não validam a grade de 15 min (só `start < end`); é coerente com o aviso nunca impedir o salvamento (RN-05c), mas convém dizer isso no comentário. | — |
| M5 | menor: o cálculo de `duplicate` exige pelo menos um dia em comum (correto). Falta um teste de dois fixos idênticos com listas de dias que se cruzam parcialmente (ex.: `[0,1]` e `[1,2]` devolvendo `days: [1]`, duplicado). O caso de conflito parcial existe; o de duplicado não. | — |

## As quatro dúvidas de negócio do relatório do agente
1. "00:00 como fim = 24:00 só quando início > 0": não contradiz RN-01 ("fim pode ser 24:00; início 24:00 não existe"; "das 22h à meia-noite = 22:00-24:00"). Com início 0, 0..0 é recusado como ZERO_LENGTH; RF-03 trata "meia-noite" como hora válida, então a frase "das 0h à meia-noite" fica ambígua e deve ser decidida no interpretador (T-021).
2. "Duplicado = mesmo tipo e horário idêntico": é exatamente RN-05d; o agente só acrescentou a exigência de dia em comum, o que não contradiz (sem dia em comum não há sobreposição).
3. Fixo com horário idêntico e tipo diferente é `conflict`, não `duplicate`: coerente com RN-05c e RN-05d.
4. Fixo de horário inválido ou id repetido não gera aviso: não contradiz nenhuma RN, mas esconde dado ruim em silêncio; a validação fica a cargo de T-035/T-055 e deve recusar antes de chegar aqui.
Nenhuma das quatro contradiz uma RN.

## Resolução e veredito
O código é correto, determinístico e bem testado (nenhuma falha de borda encontrada; todos os comandos verdes). A reprovação é só pela rastreabilidade: G1 e G2 fazem o `check:trace` afirmar cobertura que não existe, o que a regra de veracidade e o gate G6 proíbem. Correção pequena: renomear os títulos (RN-05a/c/d, RN-66a), devolver RN-05 e RN-66 ao `trace-pending.json` e atualizar a contagem (43) no README e no CHANGELOG; depois, nova rodada de `check:static` e re-revisão. Os menores M1..M5 não bloqueiam.

## Reavaliação independente (após as correções)
Rodei de novo: `typecheck` (0), `test:unit` (147 testes passando), `check:trace` (OK; com teste: 6; PENDENTES: 43), `check:static` (OK) e `build` (OK). Nenhum título em `tests/unit` cita `RN-05` ou `RN-66` sem sufixo (só `RN-05a/c/d` e `RN-66a`, que o regex não conta); RN-05 e RN-66 estão de volta em `trace-pending.json`. G1, G2, M3 e M5 resolvidos; M1, M2 e M4 seguem como observações sem bloqueio. Veredito final: aprovado.
