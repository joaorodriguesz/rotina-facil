Veredito: aprovado

# T-032: revisão de qualidade (qa-testing), 2026-12-22

Revisado `git diff main...HEAD` em `18c2b06` (branch `task/t-032-tela-de-entrada-de-texto-03-e-pergunta-d`) contra a linha T-032 do backlog, RF-01, RN-31/34/73, UX (telas 03 e 05) e SEC-01. Na 1ª rodada houve 1 achado grave; reavaliado em `6f38b78` (ver "2ª rodada"), está resolvido.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: a pergunta criada depois de uma resposta (duração dita que não cabe no início escolhido) some assim que é respondida. `Questions.tsx` monta `shown` com `base.questions` mais as pendentes; a respondida não está em nenhuma das duas. Passos: "plantão sexta às 10 por 16 horas", Entender, "10:00 (manhã)", "1 h": o grupo "Quanto tempo dura?" desaparece, o foco cai no `body` e não há como ver nem trocar o valor (as 16 h ditas viram 1 h fora de vista). Pelo teclado, a primeira seta no grupo já marca uma opção e remove o grupo; em "Outro", a primeira seta no seletor grava 15 min e remove o grupo. Contraria o comentário do próprio código ("as respondidas continuam na tela"). O E2E passa porque só confere o botão Continuar. Correção sugerida: manter na tela toda pergunta já apresentada, e testar que o grupo segue visível, marcado, trocável e usável pelo teclado. | Resolvido: `presentedQuestions` mantém a pergunta nascida de resposta; visível, trocável e usável pelo teclado (1312178..6f38b78, E2E novo e teste próprio) |
| M1 | menor: ponto final, vírgula e "e" não separam itens; a frase inteira vai para "Não entendi" (tabela abaixo), inclusive a frase de exemplo do mockup 03. Vem do interpretador (T-021/T-022) e a ajuda da tela avisa, mas pesa na medição de H3. Levar a `business-product`/`engineering`. | Parcial: ponto final separa itens (D-79, pendente); vírgula e "e" continuam sem separar, documentado |
| M2 | menor: duplo toque em "Continuar" no lado esquerdo do botão leva a "Semana", porque a barra inferior reaparece sob o segundo toque (360 x 640). No centro fica em "Adicionar". Nada se perde. | Resolvido: barra volta após 0,6 s; sem desvio em 3 tamanhos, 4 posições e intervalos de 150 e 400 ms |
| M3 | menor: o nome respondido aceita só caracteres invisíveis (U+200B), U+202E e surrogate solto; o item fica sem nome visível. | Resolvido: invisíveis, U+202E e surrogate solto recusados |
| M4 | menor: 50 itens mais uma linha que não é item ("obrigado") é recusado com "Há mais de 50 itens", mensagem inexata. | Resolvido: só itens contam nos 50; o 51º item segue recusado |
| M5 | menor: com vários itens, as legendas se repetem ("Em quais dias?") e o "Sobre <trecho>" não entra no nome nem na descrição acessível do grupo (usar `aria-describedby`); depois de "Continuar" o foco vai para o `body`. | — |
| M6 | menor: "Pular e preencher manualmente" (tela 05, UX) não existe; depende do formulário manual. Registrar na tarefa que o criar. | — |
| M7 | menor (alto): regressão da separação por ponto. Complemento depois do ponto vira item sem nome ou "Não entendi", e o complemento deixa de valer para o item anterior. "academia 3x por semana. de manhã": a janela some de "academia" e surge um segundo item que pede nome, duração e vezes; "Continuar" fica travado e a tela 05 não deixa descartar (só voltar e tirar o ponto). O mesmo com "... só à noite", "... se der", "reunião seg às 10 da noite. por 1 hora", "trabalho 9h às 18h. de segunda a sexta" e "faculdade terça e quinta. das 19h às 22h". Antes, todos davam um item correto. Não é grave: nada é chutado nem gravado, o app pergunta, voltar ao texto resolve e o README registra o limite. Recomendo, antes de confirmar a D-79: não separar quando o trecho seguinte só complementa (sem nome próprio de item), ou mandá-lo a "Não entendi"; incluir esses casos no corpus. A T-033 precisa permitir descartar o item. | Resolvido em 47600e2: complemento depois do ponto junta-se ao anterior |
| M8 | menor: "Profª. Ana" separa no ponto ("Ana" vai para "Não entendi"), pois "ª" não está coberto pelas abreviações; "(obs. levar livro)" também separa. | Resolvido em 47600e2 para "Profª."; "(obs. levar livro)" continua separando |

## 2ª rodada (`6f38b78`)
| Verificação | Resultado |
|---|---|
| `typecheck`, `build`, `check:static` | exit 0 |
| `test:unit` (com o corpus) | exit 0, 1308 testes |
| `test:e2e` | exit 0, 20/20 |
| Teclado no cenário do G1 (espaço, setas, trocar o início) | grupo, marcação e foco mantidos |
| Nome invisível (13 variações) | todas recusadas; emoji composto e CJK aceitos |
| 50 itens mais "obrigado"; 51 itens | 50 aceitos; 51 recusado |
| 50 itens com 200 respostas | cálculo das perguntas e respostas em 62 ms (Node, neste computador) |
| Ponto em "6.30", "18.30", "9.00" | não separa; "Não entendi", como antes |
| "1.5h" e "1,5h" | "Não entendi", como antes (nada é chutado) |
| "seg. a sex.", "ter. e qui.", "30 min. todo dia", "Dr.", "av.", "prof." | não separa |
| "ler todo dia 30 min. estudar 2h por semana." | não separa (ponto de "min"), "Não entendi" |

Continuam abertos M5 e M6. A D-79 está "pendente": precisa da confirmação da pessoa antes da mesclagem ou registrada como tal na entrega. Os comandos e ataques abaixo são os da 1ª rodada (`18c2b06`).

## 3ª rodada (`47600e2`)
- Exemplos do M7: todos com o mesmo resultado de antes da separação por ponto (`18c2b06`); "Profª." coberto por teste e corpus (PT13).
- Frase do mockup 03: 2 itens ("Trabalho" e "Academia", com janela noite).
- Segundo trecho com nome ("... por semana. estudar 2h por semana", "... 18h. inglês sábado 10h"): separa em 2 itens.
- `npm run test:unit` exit 0 (1317 testes); `npm run check:static` exit 0. E2E não repetido nesta rodada.
- Observação: "trabalho seg 9h às 18h. sábado 10h às 12h" (segundo trecho sem nome) junta-se e dá "Não entendi", como antes da separação por ponto; nada é chutado.

## Comandos (no repositório, sem `npm ci`/`npm install`)
| Comando | Resultado |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0, CSP injetada |
| `npm run test:unit` | exit 0, 36 arquivos, 1294 testes |
| `npm run check:static` | exit 0 (38 RN ainda pendentes de teste) |
| `npm run check:ux` | exit 0, 24 frases |
| `npm run test:e2e` | exit 0, 17/17 |

## Ataques (testes próprios numa cópia no scratchpad)
| Cenário | Resultado |
|---|---|
| 0, 1, 2000, 2001 caracteres | vazio e 2001 recusados com mensagem; 1 e 2000 aceitos |
| 2000 e 2001 emoji (pontos de código) | 2000 aceito, 2001 recusado; interpretador coerente; emoji de família conta 5 |
| 50 e 51 itens | 50 aceito, 51 recusado sem descarte silencioso (ver M4) |
| HTML/script no texto e no nome respondido | só texto; nenhum `img`/`script` criado, nenhum diálogo |
| `applyAnswers`: índice inexistente, tipo errado, `__proto__`, NaN, fracionário, negativo, `null` | pergunta continua pendente; sem poluição de protótipo; entrada não alterada |
| Várias perguntas, vários itens | respostas independentes por item; item sem resposta segue com `missing`, nada é chutado; "Continuar" desabilitado |
| Editar o texto depois de responder | respostas velhas descartadas |
| Voltar/avançar do navegador nas perguntas | estado mantido em memória |
| Duplo toque em "Entender" | sem resposta marcada por engano |
| Rede cortada | 0 requisições |
| IndexedDB, localStorage, sessionStorage | nenhum banco criado, 0 chaves |
| Teclado e foco nas perguntas | foco inicial no primeiro grupo; falha em G1 (resolvido na 2ª rodada) |

## Frases de rotina experimentadas (1ª rodada; com ponto final, a primeira passou a separar)
| Frase | Resultado |
|---|---|
| "trabalho seg a sex 9h às 18h. academia terça e quinta 19h às 20h" | Não entendi |
| "trabalho seg a sex 9h às 18h, academia 1h 3 vezes por semana" | Não entendi |
| "trabalho de segunda a sexta das 9h às 18h e academia terça e quinta às 19h" | Não entendi |
| "academia seg 7h às 8h e inglês sábado 10h" | Não entendi |
| "seg a sex trabalho 9-18" | Não entendi |
| "corrida sábado de manhã" | Não entendi |
| "dormir 23h" | Não entendi |
| "faculdade terça e quinta das 19h às 22h30" | entendido |
| "almoço todo dia ao meio-dia" | entendido, pergunta a duração |
| "academia 3x por semana" | entendido, pergunta a duração |

Também observado: "1. academia seg 7h às 8h" fica com o nome "1. academia".

## Critérios de aceite
- Limites (RF-01, RN-73): atendido, com M4.
- Texto ao interpretador sem rede: atendido.
- Horário ambíguo pergunta e segue (RN-34, E-02): atendido no caso simples; o encadeado (G1) foi resolvido na 2ª rodada.
- SEC-01: atendido.
