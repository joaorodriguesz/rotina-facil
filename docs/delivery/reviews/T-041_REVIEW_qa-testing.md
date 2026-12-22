Veredito: aprovado

# Revisão T-041 (qa-testing): ajustar por toque (tela 10)

Data: 2026-12-22. Uma rodada, sobre `git diff main...HEAD` (até `21c0655`). Revisor diferente do dono (`engineering`).

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: "Remover" apaga a sessão no primeiro toque, sem confirmação. O PRD RF-16 diz "Todo fixo, sessão, tarefa e tipo é editável e removível" e "Remover exige confirmação, exceto tarefa de dia"; a UX pede o mesmo ("remover (11) pedem confirmação", Cancelar como foco inicial) e o mockup 11 mostra exatamente a remoção de uma sessão. O critério da T-041 manda confirmar onde o PRD pedir. O CHANGELOG registra a diferença, mas não há decisão da pessoa; passados os 10 s não há como desfazer (histórico só na T-082). Reproduzir: Semana, tocar a sessão, "Remover". Correção: confirmação Remover/Cancelar (foco em Cancelar), ou a pessoa aceita e PRD e UX são atualizados. "Só esta ocorrência/Todas" pode ficar na T-047. | Resolvido: confirmação Remover/Cancelar com foco em Cancelar (fc724a4), reavaliada no navegador |
| M1 | menor: o ajuste manual aceita o passado em silêncio. Com "hoje" terça 10:00, mover para segunda 19:00 e adicionar terça 07:00 salvam sem aviso, embora "Livres neste dia" diga que não há horário livre. RN-06 e D-78 item 2 dizem que o passado não recebe sessões novas. A revisão da T-040 já sugeriu aceitar e registrar em D-78; o registro não foi feito. | — |
| M2 | menor (acessibilidade): depois de "Desfazer" o foco cai no `body` (teclado e toque), porque o botão sai da tela. O mesmo ocorre quando o aviso expira com o foco (sem `:focus-visible`) no botão. Levar o foco a um alvo estável (bloco restaurado, título ou "Montar semana"). | Resolvido: o foco vai para o título Semana (fc724a4) |
| M3 | menor: a 320 px os sete botões de dia têm 39 x 48 px, abaixo dos 44 px da UX (atende o WCAG 2.5.8, de 24 px). A 360 px não há alvo abaixo de 44 px. | — |
| M4 | menor: mudar só a duração de uma sessão "fora da preferência" apaga a marca, mesmo que ela continue fora da janela (ver parecer 3). Conclusão por leitura de `week-view.ts` e `week-use-cases.ts`, não reproduzida no navegador. | Resolvido: a marca fica enquanto a nova duração não couber na janela (d8c0a9a) |
| M5 | menor: com a folha aberta, a recarga ao voltar o foco não atualiza o bloco nem os dados do formulário; com duas abas, o `sessionId` antigo pode atingir outra sessão (M2 da revisão da T-040). Por leitura de código, não reproduzido. | — |

## Reavaliação (até `76e5fce`)
- G1: Enter no padrão, Esc e toque duplo no "Remover" dos detalhes não apagam (o segundo toque cai em "Cancelar"), a 360 e 320 px; Enter segurado também não apagou; toque duplo na confirmação remove uma vez só. Cancelar e Esc devolvem o foco ao bloco. axe sem `serious` nem `critical`, sem rolagem horizontal.
- M2: após "Desfazer" por toque e teclado o foco fica no título.
- M4: +15 min numa sessão fora da janela manteve a marca, inclusive após recarregar.
- `test:unit` (1437), `check:static`, `build` e `test:e2e` (51 de 51) com saída 0. Spec temporário removido; sem `npm ci` ou `install`.
- Seguem abertos, menores: M1, M3 e M5 (anotados no README).

## Verificado na primeira passagem (até `21c0655`)
Comandos (todos com saída 0): `typecheck`, `build` (check:bundle OK), `test:unit` (1436 testes em 43 arquivos), `check:static` (check:trace OK, com o aviso já existente de 35 RN sem teste), `test:e2e` (51 de 51). Não rodei `check:ux`, `unit-node`, `static-selftest`, `coverage` nem `check:size`. Sem `npm ci` ou `install`.

No navegador (Edge, Playwright, specs temporários já removidos), 360 e 320 px com toque e um roteiro de teclado:
- Mover, duração, remover e adicionar concluem por toque; remover e desfazer também por Enter. O E2E do diff cobre mover por teclado.
- axe sem `serious` nem `critical` em detalhes, mover, erro, duração, adicionar, confirmação e aviso; sem rolagem horizontal.
- Foco: ao abrir vai para "Cancelar"; na confirmação, para "Voltar"; "Voltar" devolve para "Cancelar"; Esc devolve ao bloco; após salvar ou remover, vai para "Desfazer". Exceção em M2.
- Erro por campo: sobre fixo e 23:45 (passa da meia-noite) com texto ligado ao início; "Nada mudou" na duração. Não há como informar campo vazio, 25:00, duração 0 ou fora de múltiplo de 15, porque são listas fechadas; o domínio também os recusa.
- Sobreposição entre sessões e fora do dia ativo pedem confirmação; "Voltar" não grava; sobre fixo é bloqueado (RN-05).
- Toque duplo em Salvar, Desfazer e Remover, e dois cliques síncronos em adicionar: uma operação só em cada caso.
- Desfazer depois de "Montar semana" (que não mudou nada) restaurou o estado e a contagem; troca de semana e de tela descartam o aviso; conflito de outra escrita está coberto no E2E do diff. O aviso some após 10 s no toque.
- Semana passada: detalhes só com "Fechar" e sem "Adicionar sessão".
- Regras: cada salvamento conta 1 ajuste (D-25, RN-28) e desfazer desconta; mover trava a sessão (RN-25). RF-17 aqui é só a última ação; o histórico de 20 passos é da T-082.
- Segurança e dados: nomes só como texto; nenhuma requisição após carregar nem violação de CSP nos E2E; sem dependência nova.

## Parecer pedido (primeira passagem; itens 2 e 3 atendidos pelas correções)
1. Separar mover e duração: aceitável. Mantém "1 salvar = 1 ajuste" (D-25) e um passo por desfazer; difere só do mockup 10, que deve ser atualizado.
2. Remover sem confirmação: não aceitável sem decisão da pessoa, pois contraria RF-16 e a UX (G1). RF-10 sozinho não pede, mas não dispensa.
3. Marca "fora da preferência" some após ajuste manual: aceitável ao mover (escolha explícita, motivo passa a ser ajuste manual); ao mudar só a duração é perda de informação (M4). Registrar a regra em RN-13.
