# T-037: revisão de qa-testing (visão da semana, tela 07)

Data: 2026-12-22. Branch `task/t-037-visao-da-semana-07-grade-de-7-dias-a-360` (HEAD b831442). Dono: engineering. Primeira rodada em 5b57d17 (reprovado, G1 e G2); reavaliação após bd69733, 2726f78 e b831442.

Veredito: aprovado

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: a suíte obrigatória `e2e` falha (39 passam, 1 falha, repetido em duas execuções). `tests/e2e/entry.spec.ts:78` usa `getByRole('link', { name: 'Adicionar' })`, que agora casa também com "Adicionar compromissos" do estado vazio da Semana (strict mode, 2 elementos). Reproduzir: `npm run build && npm run test:e2e`. Correção: `exact: true` no teste (registrando o motivo) ou rótulo do atalho sem a palavra "Adicionar". | Resolvido: `exact: true` no teste, com o motivo em comentário (bd69733); `test:e2e` 41/41 em duas execuções |
| G2 | grave: axe `serious` (`label-content-name-mismatch`) quando um alvo agrupado mostra dois nomes. Reproduzir: dois fixos no domingo, 10:00-11:00 "escondido" e 10:00-15:00 "cobre" (sobreposição é permitida, só avisa), abrir a Semana e rodar `expectAccessible`. O texto visível "escondidocobre" não está no `aria-label` "2 itens: ...". Os E2E não cobrem grupo com nomes visíveis. Critério de axe sem `serious` nem `critical` não atendido. | Resolvido: o nome do grupo começa pelos títulos visíveis (2726f78); axe sem violação no caso reproduzido e com nomes repetidos, longos e com HTML |
| M1 | menor: no mesmo caso, o bloco menor fica 100% coberto pelo maior (mesmo início; `elementFromPoint` no centro dele devolve "cobre") e nada indica o conflito. Continua alcançável: o alvo abre os detalhes dos dois. Sugestão: desenhar o mais curto por cima; marca de conflito é da T-038. | Resolvido: o mais curto fica por cima, recuado, e o de baixo continua aparecendo (2726f78) |
| M2 | menor: bloco de 15 min agrupado com vizinho (curto antes de outro, ou 5 ou mais seguidos) fica com 3 a 13 px, sem ícone: tipo só pela cor (RF-13, D-34). Medido com 6 seguidos (13 px) e 8 sobrepostos (3 px). Nome e tipo estão nos detalhes. | Resolvido em parte: ícone reduzido a partir de 10 px (2726f78); abaixo disso (muitos blocos no mesmo alvo) segue só a cor |
| M3 | menor: D-66, com inícios misturados, a navegação repete 6 dias (7-13 e 6-12 de dezembro) e a sessão da semana gravada não aparece na visão calculada 7-13 (aparece em 6-12). Não é grave hoje: nenhuma tela muda o início nem grava semana, e nada é perdido ou alterado. Passa a ser grave se chegar à T-081 (RF-21) ou à importação sem tratamento: incluir no critério da T-081. A origem é `loadWeek`/`findWeekIn` (T-029). | Pendente para a T-081; registrada no README (b831442) |
| M4 | menor: a 320 px não há rolagem horizontal, mas a coluna tem 41,7 px e o alvo 38,7 px. O critério (44 px) é a 360 px: 47,4 px e alvo 44,4 px. | — |
| M5 | menor: nos limites do calendário (relógio em 2100-12-30) a tela diz "Não consegui abrir os dados do aparelho": `addDays(...)!` devolve `null` em `week-view.ts`. M1 da revisão da T-014 pedia tratar como fim do calendário. | — |
| M6 | menor: "hoje" só é relido em `visibilitychange`; aberto em primeiro plano na virada, o destaque fica no dia anterior até sair e voltar. Também não há atalho para voltar à semana atual. | — |

## O que foi verificado
| Item | Resultado |
|---|---|
| `npm run typecheck`, `build`, `check:static` | passaram (reavaliação) |
| `npm run test:unit` | 1367 testes, passaram (reavaliação) |
| `npm run test:e2e` | 41/41, duas execuções (reavaliação) |
| 360 px: rolagem, coluna, texto >= 12 px | ok (47,4 px; asserções de `week.spec.ts`) |
| 320 px; texto a 200% | sem rolagem horizontal (ver M4) |
| Teclado, foco, Esc, detalhes ao toque | ok (`week.spec.ts`); todo bloco é alcançável pelo alvo do grupo |
| Par noturno, virada de semana e de ano, virada do dia | ok (virada do dia via `visibilitychange`, ver M6) |
| Semana passada só leitura, cópia dos fixos (RN-65) | ok |
| Navegar não grava | ok: IndexedDB idêntico antes e depois, com banco sem itens e com dados |
| Nome de 80 caracteres com HTML | exibido como texto, nenhum `img` criado, detalhes sem rolagem horizontal |
| axe | ok, inclusive grupos com nomes visíveis e sobrepostos (reavaliação) |

Na reavaliação só G1, G2, M1 e M2 foram revistos; M4 a M6 e as demais linhas vêm da primeira rodada.

Sondagens feitas com um spec temporário em `tests/e2e/`, removido ao fim. Sem commit.

## Parecer sobre as decisões do dono
1. 44 px por hora: aceitar.
2. Alvo mínimo de 24 px: aceitar (WCAG 2.5.8 AA; o 44 px do RF-13 é largura de coluna), registrando a exceção à regra de 44x44 da especificação de UX, seção de alvos de toque.
3. Reticências: aceitar; cabem poucos caracteres e o nome inteiro está nos detalhes.
4. D-66: manter a decisão; tratar a repetição na T-081 (M3).
5. a 7. Sem parecer: o texto dessas decisões não veio no pedido nem nas mensagens de commit.
