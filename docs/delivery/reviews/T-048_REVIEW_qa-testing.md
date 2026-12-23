# Revisão de QA — T-048 (commit b869ea8)

- **Revisor:** qa-testing
- **Data:** 2026-12-23
- **Escopo:** `git diff main..HEAD` contra a linha T-048 do TASK_BACKLOG e RF-16, com foco no que uma pessoa leiga sentiria: remover sem querer, "só esta ocorrência" x "todas", par noturno, textos, aba só para leitura e folhas a 360 px.
- **Método:** leitura do código e dos testes e das capturas de 360 x 640 em `test-results/shots/`. Nenhum teste executado nesta revisão (o orquestrador já havia rodado). Nada verificado em navegador ao vivo ou aparelho real.

## Veredito

Veredito: aprovado

**Reavaliação do commit 1306538 (`git diff b869ea8..1306538`): G1 corrigido, e também M2 a M5.** A primeira avaliação (b869ea8) reprovou a tarefa; o texto de "Graves", "Menores" e "Conferido" abaixo descreve aquele commit. Conferido por leitura do diff; `tsc --noEmit` sem erros; `item-occurrence.test.ts` e `item-usecases.test.ts` (51 passando); só `tests/e2e/edit-remove.spec.ts`, sem a suíte E2E inteira: os 3 testes passaram no Chromium; no WebKit, 2 passaram e 1 falhou (M6). Capturas novas a 360 x 640 das duas folhas: o texto mais longo cabe, com título e botões visíveis. M1 e M6 seguem abertos, sem bloquear.

## Graves

- **G1. "Todas" num fixo de vários dias apaga todos os dias sem dizer isso.** A folha pergunta "Remover “Trabalho” de Qua 23, 09:00–18:00?" e a opção diz "Todas — Sai desta semana em diante. Semanas passadas não mudam." Nada informa que Seg, Ter, Qui e Sex também saem.
  - Reprodução: criar "Trabalho" Seg a Sex, tocar o bloco de quarta, "Remover", "Todas", "Remover". Obtido: o compromisso inteiro é apagado.
  - Quem quer parar só às quartas tende a ler "Todas" como "todas as quartas" ("Só esta ocorrência" diz que ele volta). Não há "Desfazer"; resta recadastrar.
  - Correção sugerida (só texto): quando o fixo tiver mais de um dia, citar os dias na opção, por exemplo "Apaga o compromisso em todos os dias (Seg, Ter, Qua, Qui, Sex), desta semana em diante." Cobrir no E2E.

## Menores

- **M1. Par noturno domingo para segunda (M1 da T-047): não é grave.** A correção de `refreshWeek` vale só dentro da mesma semana. Fixo de domingo suprimido e depois editado para 22h-06h ainda mostra a segunda 00:00-06:00 da semana seguinte. É um bloco a mais, sem perda de dado, e "só esta ocorrência" nele o remove (por leitura, não reproduzido). Exige suprimir e depois tornar noturno justamente no último dia da semana.
- **M2. "Desta semana em diante" engana em semana futura.** Vendo a próxima semana, "Todas" também altera a semana atual (`refreshSavedWeeksIn` e `removeActivityIn` partem de hoje). Sugestão: "desta semana atual em diante" ou "da semana de hoje em diante".
- **M3. Aba só para leitura, sessão "só esta ocorrência":** a mensagem é "Não consegui salvar. Nada foi alterado. Tente de novo." (`applyAdjust` devolve `DATA_ERROR`; por leitura). Tentar de novo nunca funciona, e a opção "Todas" da mesma folha dá a mensagem certa. O CHANGELOG promete mensagem própria. Sem teste.
- **M4. Sem aviso de que não dá para desfazer.** Só a opção da sessão fala em desfazer. No fixo "só esta ocorrência" e em "Todas" a remoção é definitiva e a folha não diz.
- **M5. "Editar" a partir de um bloco vale para o item inteiro sem dizer.** No fixo, mudar o horário pelo bloco de quarta muda todos os dias e semanas. Na atividade, mudar a duração mostra "Salvo.", mas as sessões já na semana não mudam (`updateActivityUseCase` não atualiza semanas).

- **M6 (da reavaliação). O E-11 falha no WebKit (projeto informativo, G10).** O fluxo chega ao fim com tempo limite maior (com 30 s, estoura), mas o `afterEach` recebe erros de CSP `style-src-elem`. São tantos quantos as capturas de tela do teste, o que aponta para o estilo que o Playwright injeta ao capturar no WebKit (inferência), e não para o app. Sugestão: capturar só no Chromium.

## Conferido por leitura

- "Cancelar" em foco, "Só esta ocorrência" marcada por padrão, guarda de toque duplo entre os passos.
- Semana passada não oferece "Editar" nem "Remover".
- Par noturno domingo para segunda já existente: "só esta ocorrência" pelo bloco de domingo grava as duas semanas; pelo de segunda, a metade em semana passada fica como está.
- Aba só para leitura não grava nos caminhos de fixo (E2E) e de "Todas".
- Folhas a 360 x 640: cabem, têm "Cancelar" ou "Fechar", e a folha rola (`max-height: 80dvh`). Paisagem e texto ampliado não verificados.

## Resolução

| Item | Decisão | Evidência |
|---|---|---|
| G1 | Resolvido | "Todas" lista os dias em palavras e diz que não dá para desfazer (também em "Meus itens"); editar avisa que vale para o compromisso inteiro, com os dias. E2E em `tests/e2e/edit-remove.spec.ts`, falhou antes da correção |
| M1 | Em aberto | Não corrigido: caso raro, sem perda de dado, e a correção não é trivial |
| M2 | Resolvido | Texto passou a "da semana de hoje em diante"; E2E em `tests/e2e/edit-remove.spec.ts` |
| M3 | Resolvido | Código `READ_ONLY` no ajuste, com mensagem própria; E2E em `tests/e2e/edit-remove.spec.ts` |
| M4 | Resolvido | "Não dá para desfazer" em "só esta ocorrência" do fixo e em "Todas"; E2E em `tests/e2e/edit-remove.spec.ts` |
| M5 | Resolvido | O formulário de edição diz o alcance (fixo: item inteiro; atividade: sessões já na semana não mudam); E2E em `tests/e2e/edit-remove.spec.ts` |
| M6 | Em aberto | - |
