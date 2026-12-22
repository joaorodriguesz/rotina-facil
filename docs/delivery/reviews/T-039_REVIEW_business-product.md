Veredito: aprovado

> T-039 (Montar semana e "Não coube"). Revisor de produto: business-product (não é o dono). Uma rodada, 2026-12-22, sem shell.
> Reavaliação (mesmo dia, depois das correções informadas no commit 72c26cc): veredito mudou de reprovado para aprovado. Conferi os textos em `pt-BR.ts`, o uso em `AddScreen.tsx` e `WeekScreen.tsx` e o estilo de `.week-build`. Typecheck, build, unit (1373), check:static, ux e e2e (46/46) são saídas informadas, não executadas por mim; o commit e a tela com o botão fixo não foram vistos.

## O que foi verificado
- Lidos: linha T-039 do backlog, PRD RF-08/RF-09, RN-22 a RN-24, ADR-0005, D-76, mockups 07 e 09, `week-build.ts`, `WeekScreen.tsx`, `NotFitScreen.tsx`, chaves `week.*`, `notFit.*` e `saved.*` de `pt-BR.ts`, trecho de `explain.ts`, `proposal.spec.ts` e os 4 prints `t039-*.png`.
- Não executado por mim: typecheck, build, test:unit (1373), check:static, selftest, ux e e2e (44) valem as saídas informadas por quem pediu a revisão. O diff em si não foi visto; li os arquivos atuais.
- Critérios de aceite: botão monta e mostra sessões tracejadas com motivo nos detalhes; "2 de 3 couberam"; no máximo 3 sugestões; tela "Não coube"; reprodutibilidade e E2E até "Não coube" cobertos no spec. Atendidos.
- RN-22: nada remove fixo nem sobrepõe na interface; parcial e motivo aparecem; atividade que não coube continua cadastrada. RN-23: a ordem vem do domínio (T-025/T-026), a tela não a altera. RN-24: motivo de uma linha por sessão nos detalhes.
- E-03 até "Não coube": textos em pt-BR claros; o próximo passo (editar, montar de novo, "Abrir Meus itens") está dito. Ajustar, travar e aceitar são T-040 a T-042.
- Dados pessoais: nomes só como texto; o spec confere ausência de requisição depois de carregar.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: `saved.hint` (`pt-BR.ts`, usado em `AddScreen.tsx`) diz "As visões da semana e do dia ainda não estão disponíveis." É falso, aparece logo após confirmar os itens (primeiro passo do E-03) e desvia a pessoa de "Montar semana". Sugestão de texto: "Abra a Semana para ver seus horários e toque em Montar semana para encaixar as atividades." Se possível, botão "Ver semana". O dia continua indisponível (`day.empty` já diz isso). Incluir no E2E a checagem de que a frase antiga não aparece. | Resolvido: o texto agora é "Abra a Semana para ver seus horários e toque em Montar semana para encaixar as atividades." (sem o botão "Ver semana", que era opcional) |
| M1 | menor: D-76, item 2, registra a versão granular de "ampliar janela" "antes da T-039"; ela não foi feita (`explain.ts` só amplia para o dia todo). O texto atual é honesto e atende RF-09. Registrar o novo prazo ou tarefa em D-76/backlog. | — |
| M2 | menor: `BUSINESS_RULES.md` (casos de borda, "duração maior que qualquer lacuna") ainda promete sugestão de dividir, e o mockup 09 ainda mostra "Dividir" e sugestões clicáveis; D-76, item 6, diz que não há no MVP. Alinhar os dois documentos. | — |
| M3 | menor: quando nada é colocado e não há fixos, a semana montada ainda mostra "Sua semana está livre / Toque em Montar semana" junto do selo "não coube". Trocar a dica quando já houve montagem. | Resolvido: `week.emptyNotFitHint` ("Nada foi colocado nesta semana. Veja os motivos abaixo.") quando há "não coube" |
| M4 | menor: se a explicação falhar, `weekSummary` devolve 0 e o selo some sem aviso. Mostrar uma linha "Não consegui calcular o que não coube". | — |
| M5 | menor: "1 não coube" conta atividades, mesmo com 2 de 3 sessões colocadas; pode parecer que a atividade inteira ficou fora. Considerar "1 atividade não coube inteira". | Resolvido: "atividade não coube inteira" / "atividades não couberam inteiras" |
| M6 | menor: a tela 09 só oferece "Abrir Meus itens"; um atalho "Editar" por atividade encurtaria o caminho (T-041 ou depois). | — |

## Pareceres sobre as dúvidas do dono
| # | Dúvida | Parecer e recomendação |
|---|---|---|
| 1 | "Não coube" não persistido | Aceitar: recalculado com a mesma semente; só no caso "0 colocadas" o selo some ao recarregar, sem perder cadastro, e um toque o traz de volta. |
| 2 | Sem aplicar sugestão | Aceitar na T-039: nada muda sem a pessoa e a tela diz o que fazer; aplicar com um toque fica para depois da T-041. |
| 3 | Sugestão ocultada | Manter oculta: reduzir para menos do que já está na grade tiraria sessão colocada; sem outra saída, o texto "Nenhuma mudança simples..." cobre. |
| 4 | Tempo não medido | Aceitar com pendência: o ADR-0005 pede revisão na T-039/T-072; anotar na T-072 a medição de abrir "Não coube", sem afirmar que atende 1 s. |
| 5 | Botão abaixo da grade a 360x640 | Não bloqueia (segue o mockup 07), mas é a ação principal fora da primeira tela: recomendo fixá-lo acima da navegação, o mais tardar na T-042. Feito na T-039 (`.week-build` com `position: sticky` acima da barra). |
| 6 | Mockup "Dividir" | Ajustar o mockup 09 (e a regra citada em M2); não implementar dividir no MVP (D-76). |
| 7 | `saved.hint` | Corrigido nesta tarefa (G1). |

## Fatos verificados / Hipóteses / Desconhecido
- Fatos: os textos e comportamentos acima, lidos no código e nos prints.
- Hipóteses: que a pessoa entende o selo e encontra o botão sem rolagem guiada; não testado com usuários.
- Desconhecido: tempo de abrir "Não coube" em aparelho real.
