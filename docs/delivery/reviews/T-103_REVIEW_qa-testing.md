# T-103: revisão de qualidade

- Data: 2026-12-24
- Revisor: qa-testing
- Escopo: `git diff main...HEAD`, branch `task/t-103-reordenar-os-itens-da-subrotina-arrastan`.
- Método: leitura do código, dos testes e dos documentos. Executados só `vitest run tests/unit/subroutine-usecases.test.ts` (16/16) e `tsc --noEmit` (sem erros). A suíte inteira e o Playwright **não** foram executados nesta revisão (testes em andamento), e não houve teste em aparelho nem com leitor de tela real. Os achados abaixo vêm da leitura do código e não foram reproduzidos em navegador.

## Critérios de aceite

| Critério | Situação no código |
|---|---|
| Alça de arraste sem brigar com a rolagem, no lugar das setas | Atendido (`touch-action: none` só na alça) |
| Alternativa sem arrastar ("Subir"/"Descer" e teclado), com anúncio | Atendido, com as ressalvas M1, M2 e M3 |
| "Desfazer" continua | Atendido (um passo, mesmo por várias posições) |
| Ordem persiste | Atendido (teste unitário e E2E com recarga) |
| 320 px | Coberto por E2E (não executado aqui) |
| E2E de toque, teclado e alternativa | Escrito em `tests/e2e/subroutine.spec.ts`; o de toque só roda no Chromium |

## O que foi conferido

- **Arraste interrompido:** Esc e `pointercancel` desistem sem gravar e limpam os deslocamentos; o desmonte da tela cancela. Segundo dedo na alça é ignorado (`isPrimary` e `stop.current`).
- **Fim da lista:** a linha arrastada fica presa entre a primeira e a última posição; nas pontas, o teclado anuncia "já é o primeiro/último" e não grava.
- **Item removido em outra aba:** só a aba escritora grava. A aba somente leitura recebe recusa (`READ_ONLY`) e recarrega a lista; item inexistente vira `NOT_FOUND`, com aviso, sem gravar.
- **Desfazer:** o passo inverso só repõe se os registros não mudaram; o foco continua na alça depois de mover.

## Graves

Nenhum.

## Menores

- **M1. Toque com tremor não abre o menu.** `useDragSort` marca `moved` com 6 px na vertical e `isDragClick` descarta o clique, mesmo quando o item volta ou fica na mesma posição (`to === from`). Quem tem tremor, justamente o público da alternativa "Subir"/"Descer", pode tocar e nada acontecer. Reproduzir: em "Editar", encostar na alça, mover uns 8 px e soltar. Sugestão: tratar como toque quando `to === from` e o deslocamento for pequeno, ou aumentar `SLOP_PX` para cerca de 10.
- **M2. Anúncio repetido não é lido.** `announcement` nunca é limpo. Mover o item, tocar em "Desfazer" e repetir o mesmo movimento gera o mesmo texto, e o leitor de tela fica mudo; o mesmo vale para a segunda seta em "já é o primeiro". Além disso, "Ordem alterada." e a posição são dois `role="status"` falando juntos.
- **M3. "Desfazer" difícil de alcançar pelo teclado.** Com o foco mantido na alça, o botão fica no fim do DOM e some em 10 s. Em lista longa, não dá para chegar com Tab a tempo. A volta pelas setas compensa. Sugestão: atalho ou prazo maior quando `keepFocus`.
- **M4. "Concluir" durante o arraste não cancela.** `toggleMode` não chama `drag.cancel()`. Se o modo mudar com o arraste em curso (teclado com o mouse pressionado), os ouvintes e a rolagem automática continuam e soltar ainda grava a ordem. Caso raro.
- **M5. Rolagem automática na direção contrária.** Começando o arraste numa alça a menos de 56 px da barra de baixo (ou do topo) e movendo para o lado oposto, a página rola contra o gesto até o dedo sair da faixa. Sugestão: rolar só quando o movimento for na direção daquela borda.
- **M6. Cartão em edição não acompanha o arraste.** Com um item em "Editar texto", o cartão (`li.card`) não tem `.sortable` e não se desloca; as linhas vizinhas passam por cima dele. A ordem gravada continua certa. Sugestão: esconder a alça ou fechar o formulário ao iniciar o arraste.
- **M7. Alternativa item a item.** O menu fecha a cada movimento, e levar um item várias posições pede tocar na alça de novo a cada passo. Esc só fecha o menu com o foco na alça, não em "Subir"/"Descer".
- **M8. Cobertura.** Sem E2E para toque curto com pequeno deslocamento, segundo dedo, arraste com o mouse e recusa de gravação durante o arraste (aba somente leitura). O toque não é testado no WebKit: conferir em um iPhone antes de convidar.

## Resolução

| Item | Gravidade | Estado | Responsável sugerido | Bloqueia a mesclagem |
|---|---|---|---|---|
| M1 | Menor | Corrigido: arraste que não muda a posição e não passa de 16 px vale como toque (E2E com mouse) | Engenharia | Não (recomendado corrigir antes) |
| M2 | Menor | Corrigido: aviso repetido muda o texto da região (E2E). Aceito: os dois `role="status"` são educados e enfileiram, e o aviso visível acompanha o "Desfazer"; não testado com leitor de tela real | Engenharia | Não |
| M3 | Menor | Aceito: prazo maior ou atalho é decisão de UX; as setas na alça já desfazem o movimento pelo teclado | Engenharia / UX | Não |
| M4 | Menor | Corrigido: trocar de modo cancela o arraste (E2E) | Engenharia | Não |
| M5 | Menor | Corrigido: a página só rola na direção do gesto (sem E2E próprio) | Engenharia | Não |
| M6 | Menor | Corrigido: o cartão em edição se desloca com as demais linhas, sem perder o texto (E2E) | Engenharia | Não |
| M7 | Menor | Corrigido em parte: Esc fecha o menu também com o foco em "Subir"/"Descer" (E2E). Aceito: o menu fechar a cada passo é decisão de UX; as setas do teclado e o arraste cobrem várias posições | UX | Não |
| M8 | Menor | Corrigido em parte: E2E de toque com tremor e de arraste com o mouse. Aceito: segundo dedo e recusa em aba somente leitura durante o arraste ficam sem E2E (caminhos cobertos pela leitura do código); toque no WebKit depende de conferência em iPhone antes do convite | QA / Engenharia | Não |

A aprovação vale para o código revisado. Ela não substitui o resultado da suíte E2E, que ainda precisa passar no commit entregue.

Veredito: aprovado
