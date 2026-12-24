# T-104: revisão de qualidade

- Data: 2026-12-24
- Revisor: qa-testing
- Escopo: `git diff main...HEAD`, branch `task/t-104-detalhes-do-item-no-calendario-com-as-su` (commit `685ed77`), e a captura `t104-detalhe.png`.
- Método: leitura do código, do E2E e da captura. Executados só `tsc --noEmit` (sem erros) e `vitest run tests/unit/subroutine` (20/20). A suíte inteira e o Playwright **não** foram executados nesta revisão (testes em andamento), e não houve teste em aparelho nem com leitor de tela. Os achados vêm da leitura do código e da captura; não foram reproduzidos em navegador.

## Critérios de aceite

| Critério | Situação no código |
|---|---|
| Informações do item e passos logo abaixo, na Semana e no Dia | Atendido |
| Caixas para marcar, com "Desfazer" | Atendido (mesma gravação e mesmo inverso da tela da lista) |
| Atalho para editar a lista; sem passos, criar | Atendido |
| Deixa claro que a lista é do tipo | Atendido |
| Não marca nada sozinho; guarda de toque | Atendido (ver M6 sobre a força do teste) |
| 320 px e lista longa | Coberto por E2E (não executado aqui); ver M1 e M3 |
| E2E | Escrito em `tests/e2e/block-steps.spec.ts`; resultado pendente da execução em andamento |

## O que foi conferido

- **Gravação:** marcar usa `setItemDone` e o "Desfazer" usa o passo inverso, que recusa se o registro mudou depois. Toque durante a gravação é ignorado e a caixa volta. Falha de gravação mostra o motivo na folha e relê a lista.
- **Foco:** ao marcar, o foco fica na caixa. "Fechar" mantém o foco inicial e a folha abre no topo.
- **Somente leitura e semana passada:** caixas desabilitadas, com o motivo em texto. A camada de dados também recusa a gravação na aba somente leitura.
- **Blocos agrupados:** uma lista por tipo, sem repetir.
- **Volta:** a Semana guarda a semana e o Dia guarda o dia antes de abrir a lista.

## Graves

Nenhum.

## Menores

- **M1. O rodapé esconde passos sem nenhum sinal.** Na captura há "2 pendentes de 3", mas só dois passos aparecem: o terceiro está inteiro atrás do rodapé fixo, que não tem borda nem sombra, e a linha divisória do segundo parece o fim da lista. Reproduzir: tipo com 3 passos, abrir os detalhes em 360 x 740. Sugestão: borda superior ou sombra em `.sheet-foot`.
- **M2. Depois do "Desfazer", o foco vai para "Fechar".** Quem usa teclado precisa voltar com Shift+Tab até a caixa, e um segundo Enter fecha a folha (nada é perdido). Reproduzir: marcar um passo, ir ao "Desfazer" e apertar Enter duas vezes.
- **M3. Folga fixa de rolagem.** `scroll-padding-bottom: 130px` é quase a altura do rodapé sem área segura. Em aparelho com `safe-area-inset-bottom`, fonte ampliada ou mensagem de erro no rodapé, a caixa focada por Tab pode ficar parcialmente escondida. Sugestão: somar `env(safe-area-inset-bottom)` e uma margem.
- **M4. Aba somente leitura sem passos.** "Criar a lista" aparece sem o aviso de somente leitura (o texto só existe quando há passos); a recusa só vem na tela da lista.
- **M5. O teste não prova a volta à mesma semana.** Em "Semana: ... a lista volta à mesma semana", o atalho é usado na semana atual e só o título "Semana" é conferido; o teste passaria mesmo sem `focusWeek`. Sugestão: ir à próxima semana antes e conferir o intervalo na volta. O Dia tem o mesmo ponto para um dia diferente de hoje.
- **M6. Teste da guarda sem controle positivo.** Ele só confere que a caixa não foi marcada; passaria se o toque caísse fora dela. Sugestão: esperar mais de 500 ms, tocar no mesmo ponto e conferir que marca.
- **M7. Cobertura.** Sem E2E para marcar e desfazer pela Semana, dois blocos do mesmo tipo (uma lista só), dia de semana passada na tela Dia, marcação por teclado com o foco na caixa e falha de gravação na folha.

## Resolução

| Item | Gravidade | Estado | Responsável sugerido | Bloqueia a mesclagem |
|---|---|---|---|---|
| M1 | Menor | Resolvido: rodapé com borda e sombra, e folga abaixo da lista | Engenharia / UX | Não (recomendado corrigir antes) |
| M2 | Menor | Resolvido: o foco volta à caixa marcada (E2E) | Engenharia / UX | Não |
| M3 | Menor | Aceito: a lista rola até o fim e nenhum passo fica inalcançável; a folga só afeta o foco por Tab em casos raros e não foi reproduzida em aparelho | Engenharia | Não |
| M4 | Menor | Resolvido: sem passos, avisa e não oferece criar (E2E) | Engenharia | Não |
| M5 | Menor | Resolvido: o E2E usa a próxima semana e o dia seguinte e confere a volta | Engenharia / QA | Não (recomendado corrigir antes) |
| M6 | Menor | Aceito: a guarda de toque é a mesma já usada em outras telas; o controle positivo fica para uma revisão dos testes | QA | Não |
| M7 | Menor | Aceito: a gravação e o inverso são os da tela da lista, já cobertos; os caminhos extras na folha ficam como dívida de teste | QA / Engenharia | Não |

A aprovação vale para o código revisado. Ela não substitui o resultado da suíte, incluindo o Playwright, que ainda precisa passar no commit entregue.

Veredito: aprovado
