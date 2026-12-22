# Revisão T-038 (qa-testing)

Veredito: aprovado

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: em sessões sobrepostas, o bloco de cima cobre os ícones do de baixo. Reprodução: duas sessões no mesmo dia às 11:00 (60 min), uma travada e `fora_da_janela`; cadeado, relógio e triângulo dela ficam invisíveis (360 e 320 px; `elementFromPoint`). O mesmo com 13:00 (120 min travada sob 60 min) e, a 320 px, o relógio do canto em alvo de 24 px sai cortado. Continuam no nome acessível e nos detalhes. Hoje a interface não cria sessão sobre sessão (só o ajuste manual, RN-05b). Levar as marcas dos blocos cobertos para o canto do alvo antes de entregar a T-041. | — |
| M2 | menor: se o tipo filtrado deixa de existir com a tela aberta (removido por outra aba, releitura no `visibilitychange`), a grade fica vazia, sem aviso e sem botão ligado. "Todos" resolve. Tratar filtro desconhecido como "Todos". | — |
| M3 | menor: a RN-43 está coberta na parte "só esconde" (RN-43a e E2E com horas livres iguais). "A proposta considera todos os tipos" vale por construção (`buildWeek` não recebe o filtro), sem teste que monte a semana com o filtro ligado. | — |
| M4 | menor: "fora da preferência" é o retrato da montagem (`reason` gravado). Depois de editar a janela, sessão travada ou já começada mantém a marca até ser recalculada; o ajuste manual grava `ajuste_manual` e a marca some mesmo fora da janela. Decidir na T-041. | — |
| M5 | menor: "precisa reajustar" usa o mesmo triângulo de conflito e a legenda só diz "Conflito"; na grade não se distingue um do outro (só no nome acessível e nos detalhes). | — |

## Verificado
- Execução em 2026-12-22: `typecheck` e `build` sem erro; `test:unit` 41 arquivos, 1377 testes; `check:static` OK (35 RN ainda pendentes, aviso esperado); `test:e2e` 48 de 48. `npm ci`/`install` não rodados.
- Ataque com spec temporário (removido depois), a 360 e 320 px, rede cortada: horas livres conferidas à mão no dia ativo 06-22 (Seg/Qua/Sex 7h, Ter/Qui 4h, Sáb 10h30, Dom 15h30), iguais à tela.
- Filtro: mantém-se ao navegar entre semanas e volta a "Todos" ao sair da tela; comparação de todo o IndexedDB antes e depois de filtrar, navegar e abrir detalhes: nada gravado.
- "Fora da preferência": o motor marca quando há janela (da atividade, ou do tipo) e o bloco não cabe inteiro em nenhuma; a tela usa o motivo gravado (limites em M4).
- Sem rolagem horizontal nos dois tamanhos; coluna de 47 px a 360 e 41,7 px a 320. Axe e ausência de requisições e de erro de CSP: E2E do repositório.
- D-34: marcas com ícone, texto na legenda, nome acessível e detalhes; filtro ligado com visto e `aria-pressed`; "Não coube" com ícone e nome do tipo.
- RN-33 (marca própria, horas livres, forma além da cor) coberta por RN-33a a 33d e E2E. RN-43: ver M3.
- Segurança e dados pessoais: nomes só como texto; nenhuma gravação, rede ou dependência nova.

## Pareceres
1. Coluna abaixo de 44 px a 320 px: aceitar; RF-13 pede 44 px só a 360 px, não há rolagem e o alvo (38,7 px) passa os 24 px da WCAG 2.5.8.
2. Horas livres sem intervalo mínimo: aceitar como "tempo sem compromisso" (padrão do intervalo é 0); registrar a decisão antes de o intervalo ficar configurável, pois a RN-09 o desconta no cálculo da proposta.
3. Filtro só com tipos presentes: aceitar; evita botões sem efeito e o escolhido continua visível em semana sem o tipo.
