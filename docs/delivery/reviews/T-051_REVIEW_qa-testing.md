# T-051: revisão de QA e Testes

- **Data:** 2026-12-23
- **Revisor:** `qa-testing`
- **Escopo:** `git diff main...HEAD` (branch `task/t-051-subrotina-na-interface-21-cartao-do-tipo`, commit `9a50750`) contra a linha T-051 do TASK_BACKLOG, RF-25, RN-77, RN-78, D-39, D-49, UX_UI_SPECIFICATION (telas 14 e 21) e mockups. Foco em perda de dados, desfazer, uso no celular a 320 px, mudança em Tipos e a falha intermitente de `week.spec`.
- **Método:** leitura do código e dos testes; capturas `test-results/shots/t051-*`; `npm run build`; `week.spec` repetido; sondagem própria no Edge, fora do repositório, sobre o pacote gerado (320x640 e 390x844). Os demais testes não foram reexecutados. Nenhum código alterado, nada commitado.

## Graves

### G1. Marcar um item faz a página pular e o item tocado sai da tela

- **Passos:** viewport 320x640; Tipos, Trabalho; criar 8 itens; ir ao topo; marcar o primeiro.
- **Esperado:** a lista fica parada e o item aparece riscado.
- **Obtido:** a página rola sozinha. A caixa tocada vai para fora da área visível.

| Viewport | Itens | Rolagem após marcar | Posição vertical da 1ª caixa |
|---|---|---|---|
| 320x640 | 4 | 0 | 128 para 128 |
| 320x640 | 6 | 84 px | 128 para 44 |
| 320x640 | 8 | 206 px | 128 para -78 |
| 320x640 | 12 e 30 | 297 px | 128 para -169 |
| 390x844 | 12 | 246 px | 128 para -118 |
| 390x844 | 30 | 399 px | 128 para -271 |

- **Impacto:** é a ação principal da tela. Quem é leigo perde o lugar a cada toque, não vê o resultado do que fez e tem de rolar de volta para marcar o próximo.
- **Causa:** `UndoNotice.tsx` foca "Desfazer" (`button.current?.focus()`) enquanto `app.css` aplica `scroll-padding-bottom` em `html:has(.day-notice .notice.on)`. O navegador rola para tirar o botão fixo (`sticky`) da área reservada. Com o `scroll-padding-bottom` zerado na sondagem, a rolagem ficou em 0 em todos os tamanhos de lista.
- **Origem:** o CSS e o componente já existem em `main`; a T-051 os usa numa lista de até 30 caixas. Tarefas e Dia usam o mesmo componente e podem ter o mesmo efeito (não testado).
- **Correção sugerida:** testar `focus({ preventScroll: true })` em `UndoNotice` (hipótese, não verificada) e cobrir no E2E: com 12 itens, `scrollY` igual antes e depois de marcar.

## Menores

- **M1. "Editar tipo" ficou difícil de achar.** A lista de Tipos não diz que nome, cor, ícone e janelas se editam dentro do tipo. O caminho é tocar no tipo, "Editar" (que parece editar a lista) e rolar até o fim: com 30 itens, o link fica a 2812 px do topo numa tela de 640 px. Segue o D-39 e o mockup 14, por isso não bloqueia. Sugestão: pôr "Editar tipo" no topo do modo "Editar" ou uma dica em Tipos. O resumo de janelas saiu da lista (`types.noWindows` ficou sem uso).
- **M2. Texto em edição se perde sem aviso.** Com o campo "Texto do item" alterado, tocar em "Concluir" descarta o texto (reproduzido). Pelo código, tocar em "Editar" de outro item também.
- **M3. Trocar texto ou ordem não tem "Desfazer" e derruba o que estava na tela.** O texto antigo não volta. Apagar um item e em seguida salvar outro texto ou mover um item retira o "Desfazer" do apagado (`SubroutineScreen.tsx`, `act` sem `done` e `onSaved`). A reordenação se refaz à mão; o texto e o item apagado, não.
- **M4. Confirmação de remover tipo não cita a subrotina.** Ao remover, as listas do tipo e do destino se juntam e a tela não oferece desfazer. O texto fala só em "itens ou no histórico", que uma pessoa leiga não liga à lista de checagem. O mockup 14 cita "os itens e a subrotina".
- **M5. Aviso de limite do destino fica velho.** `overflow` só é limpo ao salvar, remover ou mudar o rascunho. Pelo código, trocar o destino ou tocar em "Cancelar" mantém a mensagem citando o tipo anterior.
- **M6. Falta teste para a posição da tela e para o descarte.** O E2E confere tamanho, largura e axe, mas não a rolagem após marcar; por isso G1 passou. Os `waitForTimeout(600)` fixos acompanham a guarda de toque e não são falha.

## O que foi conferido e está correto

- Três caminhos de acesso (cartão no Dia, Tipos, atalho em Tarefas), conforme o E2E e o código.
- "Desmarcar todos" pede confirmação, põe o foco em "Cancelar", vale só para o tipo e tem "Desfazer" num passo (RN-78). A 320x640, "Sim, desmarcar" ficou acima da barra inferior.
- Marcar e apagar têm "Desfazer"; o desfazer recusa quando o item mudou depois, sem sobrescrever.
- Texto vazio, invisível ou longo e o 31º item são recusados sem gravar. O estouro no destino ao remover tipo é explicado e nada é alterado (D-49).
- Tipo usado só pela subrotina pede destino; não há beco sem saída.
- Mudança em Tipos (a linha abre a subrotina) bate com a especificação, telas 14 e 21.
- Capturas a 320 px sem rolagem horizontal, inclusive com texto longo sem espaços.

## `week.spec` intermitente

- **Causa de layout nesta tarefa:** não encontrada. O diff de `app.css` só acrescenta regras sob `.sub-top` e `.add-item`, classes usadas apenas em `SubroutineScreen.tsx`; a tela Semana não mudou.
- **Chromium (Edge):** 120 de 120 (15 repetições) e 96 de 96 (12 repetições, com os dois projetos juntos).
- **Primeira execução (12 repetições, dois projetos):** 107 passaram, um a menos que os 108 da repetição seguinte. A saída foi truncada e a falha extra não foi identificada. A intermitência não foi reproduzida depois, e a causa dela segue desconhecida.
- **WebKit (informativo):** 84 falhas e 12 aprovações. A amostra aberta é recusa de folha de estilo pela CSP (`style-src-elem`). Não comparei com `main` nem conferi as 84 uma a uma.

## Reavaliação (commit `7537f45`)

Só G1, M4 e M5 foram reavaliados. M1, M2, M3 e M6 constam como aceitos com o motivo registrado por quem corrigiu. As seções acima descrevem o commit `9a50750`.

- **G1, resolvido.** Na mesma sondagem (320x640, de 4 a 30 itens), `scrollY` ficou em 0 e a caixa não saiu do lugar. Os três testes de `undo-scroll.spec.ts` (subrotina, Tarefas e Dia) passaram. A Semana usa o mesmo aviso, também num bloco `sticky` (`.week-build`), mas a rolagem nela não foi testada.
- **M4, resolvido.** A confirmação cita a subrotina e diz que as listas se juntam; `subroutine.spec.ts` confere o texto.
- **M5, resolvido.** Trocar o destino ou cancelar retira o aviso; `subroutine.spec.ts` confere os dois casos.
- **Execução:** `npm run build`, `undo-scroll.spec.ts` e `subroutine.spec.ts` em Chromium, 6 de 6. A suíte completa não foi executada nesta reavaliação; a aprovação depende de ela passar.

## Resolução

| ID | Gravidade | Resumo | Situação |
|---|---|---|---|
| G1 | grave | Página pula ao marcar item | Resolvido: `focus({ preventScroll: true })` em `UndoNotice`; `undo-scroll.spec.ts` confere o `scrollY` na subrotina, em Tarefas e no Dia (os três falhavam sem a correção) |
| M1 | menor | "Editar tipo" difícil de achar | Aceito: segue o D-39 e o mockup 14; mudar o lugar de "Editar tipo" é decisão de UX |
| M2 | menor | Texto em edição descartado sem aviso | Aceito: perde só um texto curto ainda não salvo (até 80 caracteres); avisar ou salvar sozinho é decisão de UX |
| M3 | menor | Sem desfazer para texto e ordem; derruba o anterior | Aceito: desfazer de texto e ordem muda o caso de uso, fora desta correção; a ordem se refaz à mão |
| M4 | menor | Confirmação não cita a subrotina | Resolvido: a confirmação de tipo em uso cita a subrotina e a junção das listas |
| M5 | menor | Aviso de limite do destino fica velho | Resolvido: trocar o destino ou cancelar retira o aviso; coberto em `subroutine.spec.ts` |
| M6 | menor | E2E não cobre rolagem nem descarte | Aceito: a rolagem agora é coberta (G1); o descarte segue sem teste porque o comportamento foi aceito (M2) |

Veredito: aprovado
