Veredito: aprovado

# Revisão de T-023 (Corpus pt-BR, medição por corpus, fixtures fictícias) — business-product

Revisor: `business-product` (revisão de PRODUTO; não sou dono da tarefa). Data: 2026-12-21. Branch: `task/t-023-corpus-pt-br-de-60-frases-medicao-por-co`.

## O que foi verificado
Método: li o corpus como especificação, SEM rodar o interpretador, e comparei cada esperado com RF-03, RF-04 (`docs/discovery/PRD.md`), RN-02, RN-10..15, RN-30..35, RN-66 (`BUSINESS_RULES.md`) e D-22, D-23, D-26, D-69..D-74 (`USER_DECISIONS.md`). Li as 126 frases (13 categorias: fixos 15, horas ambíguas 9, duração faltando 6, meia-noite 7, vários itens 5, atividades 23, prioridade 7, janelas 10, não entendi 16, ruído 9, plural 4, abreviações 8, maiúsculas/acentos 7), o teste `tests/unit/interpreter-corpus.test.ts` e `src/interpreter/vocab/pt-BR/unsupported-time.ts`.

Critério de T-023 (TASK_BACKLOG): 60+ frases fictícias — 126, atende. Nenhuma frase real — atende (item 3). Teste do corpus 100% verde e G3 — vale pelo que o coordenador informou (ver "Comandos"). Relatório por categoria (RN-35, D-26) — existe. Tempo por frase informativo (NFR-02, R-13) — existe e nunca falha por tempo. H3 com frases reais fica fora do Git — atende.

### 1. Esperados x PRD e regras
- Todas as sete frases (a) a (g) de RF-03 estão no corpus com o esperado do PRD (F01, F02, F03, H01, M01, H02, F13/F14). Os exemplos de RF-04 também (A01, A02, A03, A04, A05, J07). As quatro frases exigidas por RN-35b ("às 6", "10 da noite", "das 7 às 9 da noite", "inglês sábado 10h") estão em H02, F13/F14, F12 e H01.
- Conferi a aritmética de RN-14 em A02, A08..A14 (k = teto(T/90), sobra nas primeiras sessões): 105 = 60+45; 180 = 90+90; 195 = 75+60+60; 630 = 7x90; 900 pergunta (k > 7); 100 sobe a 105 com origem "rounded". Tudo certo.
- RN-02 (MA07: 9h07 desce a 09:00), RN-10 (A17: 5 min sobe a 15; A19: 9 h pergunta), RN-11 (A20: 8 vezes pergunta), RN-13 (J01, J03, J04, J06 só/somente/apenas/exclusivamente = restrição; J02, J05 = preferência), RN-15 (P01..P06, prioridade padrão média em A01), RN-34 (H01..H09, F12, F13, F08, F10, M05, M06) e D-73 (M01..M04, M07: 22h-6h, 19h-7h, 22h-0h30, início + duração; 15h-2h recusado) estão coerentes com o texto das regras.
- Nenhum esperado contradiz uma RN ou D-xx de forma que mude o comportamento do produto. Divergências de leitura e de coerência estão em M1..M6 abaixo; nenhuma é grave.

### 2. Realismo e cobertura
- Realistas: sim; a maioria soa como pessoa brasileira escrevendo ("plantão sexta das 22h às 6h", "reunião quinta depois do almoço", "Preciso ver mais a minha mãe"). Repetição: há variações deliberadas do mesmo núcleo (F03/R07/MA04 "almoço todo dia ao meio-dia"; F02/R06/MA01/MA02; A01/R01/R02/MA06; F05/AB03). É aceitável como teste de ruído, mas "Estudar ... por semana" aparece em cerca de 15 casos (A02, A03, A05, A08..A14, A19, A21, A23, MA03, AB08, N05): peso excessivo em RN-14 e pouco em trabalho, treino e casa.
- Cobertura de tipos de frase: estudos (sim), treino (sim), trabalho/expediente (sim), plantão/turnos (sim), "por dia" (NÃO), "sem hora definida" (NÃO), tarefa doméstica (NÃO; só "Pagar contas", "Jardinagem"), gíria (NÃO), "todos os dias"/"diariamente" (NÃO, embora estejam em RN-15), números por extenso (só "três vezes", "uma hora"; falta "duas vezes", "meio-dia e meia", "uma hora e meia"), "sábado de manhã" (NÃO).
- Sugestão de até 10 casos que faltam (o esperado de cada um é HIPÓTESE a decidir pela pessoa responsável pelo produto, não chute):
  1. "Ler 30 minutos todos os dias" e "Ler 30 minutos diariamente" — 7 sessões (RN-15 lista "diariamente"; "todos os dias" é a forma mais comum e hoje não está testada).
  2. "Treino duas vezes por semana, uma hora e meia" — 2 sessões de 90 min (extenso + "e meia" como duração).
  3. "Reunião segunda ao meio-dia e meia por 1 hora" — 12:30-13:30 (RN-34 "e meia" após "meio-dia").
  4. "Aula sábado de manhã das 9 às 11" — dia + janela dita junto com horário; esperado 09:00-11:00 ou pergunta.
  5. "Arrumar a casa 1h, 2 vezes por semana" — tarefa doméstica; tipo sem palavra-chave (ver M4).
  6. "Ler 20 minutos por dia" — "por dia" não está em RN-15; esperado "Não entendi" ou 7 sessões; precisa de decisão (hoje não documentado).
  7. "Reunião semanal terça 10h por 1 hora" — "semanal" é palavra da lista de recusa (ver item 4).
  8. "Pagar boleto dia 15" (ou "Trabalho no mês de provas") — data/mês fora do escopo; esperado "Não entendi".
  9. "Caminhada 40 minutos, 3 vezes por semana, sem hora definida" — expressão comum; esperado: atividade sem janela (ou "Não entendi" se "sem hora definida" não for ruído reconhecido).
  10. "Bater uma bola quarta às 20h por 2 horas" (gíria) — fixo com horário 24 h, título "bater uma bola"; testa que gíria não vira erro.

### 3. Privacidade
Busquei no corpus e na descrição e li as 126 frases: nenhum nome de pessoa, endereço, telefone, e-mail, URL, CNPJ ou empresa real. "minha mãe", "conta de luz", "plantão", "faculdade" são genéricos. O cabeçalho do JSON declara que H3 com frases reais fica em `local/`. Atende (D-26, RN-35, T-023).

### 4. Lista de palavras temporais não suportadas (`unsupported-time.ts`)
- É conservadora de propósito (D-22) e o comentário do arquivo documenta isso. Recusa corretamente "amanhã", "mensalmente", "alternados", "mês que vem" e datas numéricas.
- "Reunião de planejamento mensal": recusada. Recomendação: ACEITÁVEL no MVP, desde que a tela "Não entendi" (T-033) diga qual palavra causou a recusa (o motivo `unsupported-time-word` já existe) e ofereça o cadastro manual; reavaliar com as frases reais de H3.
- "Reunião semanal terça 10h": também recusada, e é bem mais comum que "mensal". É perda de caso legítimo (a semana já é a unidade do app). Recomendo decidir depois de H3 se "semanal/semanalmente" (e "toda semana") vira ruído inofensivo quando há dia nomeado (M3).
- "Trabalho no mês de provas" e "Prova do mês que vem": recusadas por "mês"/"mes que vem"; correto (escopo mensal e data relativa fora do MVP).
- "Aula da manhã": "manhã" não está na lista, então não é recusada; o resultado esperado (pergunta de dia/horário ou fixo com janela) não está no corpus.
- Falso positivo: "marco" (março) recusa "Reunião com o Marco segunda 10h" (nome próprio comum). Apenas "janeiro".."dezembro" e "marco" sem acento são casos de risco real; "maio" e "agosto" também aparecem em nomes, mas bem menos. Registrado em M3.
- O corpus cobre só 3 palavras da lista (N07, N08, N13); mês, data numérica, "semanal" e "marco" sem caso.

### 5. Teste do corpus (leitura do código, não execução)
- `knownDivergence` falha se o caso passar a acertar: confere (`expect(diffs.length).toBeGreaterThan(0)` no ramo com a marca) e exige motivo com mais de 10 caracteres. O corpus tem hoje zero marcas, portanto os 126 casos acertam e não há dívida escondida.
- Relatório por categoria: confere; conta divergência conhecida como não acerto e lista os motivos.
- Medição de tempo: 1 aquecimento + 5 medições por frase, mediana/p95/máx impressos; o único `expect` sobre tempo é `Number.isFinite`; nunca falha por tempo (NFR-02/R-13 respeitados). Não há orçamento de tempo no teste, o que é coerente com o aparelho de referência ainda desconhecido (R-13).
- Garantias do teste de estrutura: 60+ frases, ids únicos, frases únicas, cada caso com ao menos uma regra.
- Fragilidade pequena: o teste de relatório depende dos testes anteriores terem rodado (um filtro `-t` ou execução embaralhada pode quebrá-lo); só aparece fora do `npm run test:unit`.

## Comandos (honestidade)
Esta sessão de revisão NÃO tem shell, então eu NÃO executei `npm ci --ignore-scripts`, `npm run typecheck`, `npm run build`, `npm run test:unit`, `npm run check:static`, `npm run check:static:selftest`, `npm run check:ux` nem `npm run test:coverage`. Confio na saída informada pelo coordenador: typecheck, build, test:unit (920 testes), check:static, selftest, check:ux e coverage passaram na execução dele. Esta revisão não verifica por conta própria que o interpretador acerta os 126 casos; apenas que o esperado do corpus é coerente com o PRD e as regras.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: J10 ("depois do trabalho" = Não entendi, por D-74) contradiz o texto de RN-12 (confirmada), que define "depois do trabalho" como janela. O corpus segue a decisão mais nova (D-74), mas RN-12 e o PRD não foram atualizados. Sincronizar RN-12 com D-74 (regra 13 de ABSOLUTE_RULES). | — |
| M2 | menor: RN-31 diz que informação ambígua é perguntada, mas P07, J08, A21, N04, N11, N12 e N03 ("reunião" sozinho) vão a "Não entendi" em vez de pergunta; N16 ("estudar inglês quando tiver tempo") também, enquanto J07 e D03 perguntam. Não chuta (D-22), logo é seguro, mas a experiência é menos útil. Registrar a regra de quando é pergunta e quando é "Não entendi". | — |
| M3 | menor: lista de recusa temporal recusa legítimos ("reunião semanal", "reunião com o Marco", "planejamento mensal"); N05 ("3 vezes na semana") e a falta de "por dia" também derrubam frases muito comuns em pt-BR e podem pesar em H3 (R-06). Decidir após medir H3 com frases reais; até lá, a mensagem de "Não entendi" deve citar a palavra recusada. | — |
| M4 | menor: F03, F05 e outros esperam `typeId: null` (tipo ausente), enquanto RN-40 diz que sem palavra-chave o tipo é "Outros". O vocabulário explica que "Outros" é decisão da camada acima (`vocab/pt-BR/types.ts`); garantir em T-033 que a revisão mostra "Outros" editável e acrescentar uma nota no corpus. | — |
| M5 | menor: M06 ("festa sábado da meia-noite às 4 da manhã") lê 00:00 de sábado; na fala, "sábado à meia-noite" muitas vezes é a noite de sábado para domingo. Considerar perguntar o dia, ou documentar a leitura literal de RN-34. | — |
| M6 | menor: RN-35b pede que cada caso diga o D-xx de que depende; muitos citam só RN/RF e o teste só exige uma regra. Os códigos `reason` do corpus (por exemplo `total-and-count-ambiguous`) acoplam o corpus ao interpretador; manter, mas tratar como nomes internos. | — |
| M7 | menor: acrescentar até 10 casos da seção 2 (diariamente/todos os dias, extensos, "meio-dia e meia", "sábado de manhã", tarefa doméstica, "por dia", "semanal", data/mês, "sem hora definida", gíria) e reduzir a repetição de "Estudar ... por semana". | — |

Nenhum achado grave (G).

## Resolução
| ID | Estado |
|---|---|
| G | nenhum |
| M1..M7 | Registrados para o dono decidir; não bloqueiam a entrega. |
