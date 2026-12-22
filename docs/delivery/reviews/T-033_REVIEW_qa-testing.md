# T-033: Tela de revisão (06) e "Não entendi" (revisão qa-testing)

Veredito: aprovado

## Reavaliação (commits 9ba063d, 6e3748d, 12e7636)
- `npm run typecheck`, `test:unit` (1334 testes), `check:static`, `build` e `test:e2e` (25 testes): todos passaram. `check:trace` segue avisando 38 RN sem teste.
- Cenários repetidos numa cópia fora do repositório: 11 nomes invisíveis travam "Confirmar"; 105 min não grava sem aceite (nem com clique forçado), pede novo aceite ao mudar duração ou vezes e ao reenviar; sair e voltar durante gravação lenta (histórico e hash) deixa os botões desabilitados e grava 1 item.
- Pendência para a pessoa: confirmar ou recusar D-80 (desvio de RN-14); D-79 também segue pendente.

## O que foi verificado (primeira rodada)
- `git diff main...HEAD` contra a linha T-033, RF-05, RF-06, E-01, E-02, RN-02/05/14/40/73/75, SEC-01, SEC-14 e o mockup 06.
- Ataques com E2E próprios, numa cópia fora do repositório (Edge, 360 x 640), conferindo o IndexedDB; prints a 360 px; nome de 80 caracteres sem rolagem horizontal.
- Nada é gravado antes de "Confirmar", inclusive nem os tipos; recarregar no meio e "Descartar tudo" deixam o banco sem dados.
- 20 cliques seguidos gravam 1 item; voltar, avançar e recarregar depois de salvar não duplicam; reenviar o mesmo fixo mostra "Repetido" e trava o botão.
- Lote tudo ou nada: 1 fixo mais 41 atividades grava zero itens (ficam os 5 tipos). Limites 60 (50 + 11 recusado) e 40 (40 + 1 recusado) com mensagem.
- Nome vazio, só espaços, com bidi ou com 81 caracteres e fim antes ou igual ao início travam "Confirmar"; sessões 8 (opção forçada no DOM) vira "vazio" e trava. Os seletores não oferecem 0 min nem 8 vezes.
- HTML no texto aparece como texto (nenhum `img` criado); o trecho de origem é truncado; mensagens de erro não repetem o texto.
- Os valores gravados conferem com o cartão (nome, tipo, dias, horários, duração, vezes, janela).

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: nome invisível (U+200B, U+3164, U+2800 e outros) era gravado como título em branco; a revisão não usava a regra `VISIBLE` das perguntas. | Resolvido: `draftErrors` usa `hasVisibleChar`, a mesma regra das perguntas (9ba063d) |
| G2 | grave: a divisão desigual muda o total semanal e o aviso não dizia ("estudar 105 min por semana" grava 2 x 60 = 120; até 75 min a mais, contra RN-14). | Resolvido: o cartão mostra o total pedido e o gravado e "Confirmar" exige o aceite na tela; mudar duração ou vezes pede novo aceite (9ba063d, 6e3748d). O desvio de RN-14 está em D-80, pendente da confirmação de João |
| M1 | menor: sair e voltar durante uma gravação lenta (forçada por 3 s) duplicava o item. | Resolvido: estado da gravação fora da tela (`saveEntry`) (6e3748d) |
| M2 | menor: os tipos iniciais são gravados em transação própria, antes do lote. Não é grave: são os 5 padrões do app, sem dado pessoal; a semeadura só age com o banco vazio e a nova tentativa os reaproveita. Ideal: semear dentro da transação de `confirmItems`. | Registrado no README |
| M3 | menor: a mensagem de fim antes do início não explicava os limites para virar a noite. | Resolvido: cita 17:00 e 12:00 |
| M4 | menor: "Voltar ao texto" e reenviar descarta as edições sem avisar; "Descartar tudo" não pede confirmação. | Registrado no README |
| M5 | menor: o aviso de divisão não acompanhava a edição de "Vezes por semana". | Resolvido: recalculado, e some quando o total bate |
| M6 | menor: a espera de 0,6 s não barra o teclado. Aceitável, pois o foco começa no resumo. | Registrado no README |
| M7 | menor: a mensagem de limite (RN-73) só manda descartar; exportar e remover ainda não existem. | Registrado no README |
| M8 | menor, fora do escopo (interpretador): "dormir das 17h às 12h seg" lê "12h" como meia-noite, com aviso de fim deduzido. | Registrado no README para o dono do interpretador |

## Critérios de aceite
| Critério | Situação |
|---|---|
| Cartão por item com trecho de origem e avisos de arredondamento | Atende |
| Editar, descartar e confirmar | Atende |
| Nada gravado antes de "Confirmar" (RF-05) | Atende (ressalva M2 quando o lote falha) |
| "Não entendi" leva ao cadastro manual (RF-06) | Atende |
| SEC-01 e SEC-14 | Atende |
| E2E E-01 e E-02 com a rede cortada | Atende |

## Parecer sobre as 7 dúvidas do dono
1. 105 min: manter 2 x 1 h, com total pedido e gravado visíveis e aceite na tela (D-80).
2. Sem campo duração em fixo: manter; início e fim bastam e evitam dois campos em conflito.
3. Repetido exige marcar: manter; é o que RN-05d pede.
4. Meia-noite 17:00/12:00: manter os limites, iguais aos do interpretador, agora explicados na mensagem.
5. Voltar ao texto descarta edições: aceitável no MVP; vale avisar quando houver edição (M4).
6. Editar no cartão: manter; menos navegação que ir à tela 12, que fica para a T-035.
7. Ignorar toques por 0,6 s: manter; protege do toque duplo sem atrapalhar teclado nem leitor de tela.
