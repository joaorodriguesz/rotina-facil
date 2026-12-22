# Pedido de mudança D-81: formulário primeiro e mini tutorial

Data: 2026-12-22. Status: a mudança de escopo (D-81) foi pedida pela pessoa; as tarefas novas e os ajustes abaixo são **propostas**, à espera de aprovação. `TASK_BACKLOG.md`, PRD, regras, UX e mockups **não** foram alterados.

**Atualização:** João aprovou no chat em 2026-12-22 ("Sim"). O `TASK_BACKLOG.md` foi atualizado e vale sobre os IDs provisórios abaixo (formulário T-093, instalação T-094, Início T-095, tutorial T-096; ver D-81 a D-83). PRD, regras, UX e mockups seguem por revisar.

## 1. O que a pessoa pediu

> "fazer tbm um mini tutorial no começo explicando como usar o app as funcionalidades"

> "esqueça a parte de ia vamos focar apenas na parte de formulario ali sem descrever a rotina ainda é mt prematuro isso"

## 2. O que muda (leitura do pedido)

| Antes | Depois |
|---|---|
| "Adicionar" abre o campo de texto livre; formulário é alternativa | "Adicionar" abre direto o formulário (tela 12) |
| Entrada por texto, perguntas e revisão (telas 03, 05, 06) visíveis | Escondidas; o código é mantido |
| Interpretador local ("IA local", D-04) no MVP | Fora do uso no MVP |
| Boas-vindas simples, Should, em F5/F8 (T-068, T-083) | Mini tutorial das funcionalidades na primeira abertura |

**Inferência a confirmar:** a voz (RF-02, telas 04 e parte da 22) preenche o campo de texto de RF-01 e alimenta o interpretador. A pessoa não citou a voz; pela leitura acima, ela sai do MVP junto com o texto.

## 3. Propostas do orquestrador (D-82, não são pedido da pessoa)

1. Início e fim com `<input type="time" step="900">` no lugar da lista de 96 opções. A duração continua em lista.
2. Texto de ajuda para "Atividade a encaixar". Sugestão: "Compromisso fixo tem dia e hora certos (ex.: trabalho). Atividade a encaixar você define pela duração e pelas vezes na semana; o app procura o horário livre."

Cuidados da proposta 1:

- `step` não impede digitar 09:07, e o seletor de alguns navegadores pode ignorar o passo (hipótese, a testar no aparelho). RN-02 diz que o formulário nunca recebe valor fora da grade: é preciso recusar com erro no campo (proposta) ou arredondar com aviso.
- `type=time` não representa 24:00, que RF-06 aceita como fim. Proposta: fim 00:00 significa 24:00, com texto na tela.
- Fim menor que o início (fixo que cruza a meia-noite) precisa continuar funcionando e avisando "dia seguinte".

## 4. Requisitos, regras e telas afetados

| Item | Efeito |
|---|---|
| RF-01, RF-03, RF-04, RF-05 (Must) | Adiados; não podem contar como entregues ao usuário. O PRD precisa de revisão |
| RF-02 (voz, Should) | Adiado (inferência da seção 2) |
| RF-06 (formulário) | Passa a ser o único caminho de cadastro |
| RF-22 (primeira execução, Should) | Campo de texto/voz e 3 frases de exemplo saem; entra o tutorial (prioridade proposta: Must) |
| RF-26 (subrotina por texto ou voz) | Adiado; a criação manual (T-051) continua |
| RF-23, RN-35, H3 (D-09) | H3 deixa de ser mensurável; H2 e o uso contínuo seguem |
| RF-20 | "Funciona offline, inclusive o interpretador" perde o trecho do interpretador |
| RN-30 a RN-34, RN-15, RN-79 | Sem efeito no que a pessoa usa enquanto o texto estiver escondido; o código e os testes continuam valendo |
| RN-02 | Precisa de ajuste se a proposta 1 for aceita |
| RN-14 (dividir total semanal) | No formulário a pessoa informa duração e vezes; não há total a dividir |
| SEC-15 a SEC-17 (voz) | Não aplicáveis enquanto a voz estiver fora |
| D-79, D-80 (pendentes, sobre texto) | Podem esperar a volta do texto |
| Telas 03, 05, 06 | Escondidas |
| Telas 04, 22 | Adiadas |
| Tela 12 | Passa a ser a tela de "Adicionar" |
| Tela 01 | Vira o mini tutorial |
| Telas 15, 18 | Saem o aviso de voz e a taxa de frases entendidas |

## 5. Tarefas novas propostas

Os IDs são provisórios até a aprovação.

### T-093: "Adicionar" abre o formulário (Must, engineering)

Critérios de aceite:

1. Tocar em "+ Adicionar" (e em "Adicionar compromissos" na Semana) abre o formulário com a escolha entre "Compromisso fixo" e "Atividade a encaixar".
2. Nenhum link ou botão da interface leva ao texto livre, às perguntas ou à revisão. O código, os testes unitários e o corpus continuam no repositório e passando.
3. A lista de itens continua acessível a partir do formulário, e o item salvo aparece nela.
4. Os E2E que entram por `#/adicionar` são ajustados. Proposta: os E2E do texto usam uma rota não anunciada (`#/texto`); a alternativa é removê-los ou pulá-los com justificativa.
5. E2E cria um fixo e uma atividade por "Adicionar", monta a semana a 360 px, com a rede cortada; axe sem `serious` nem `critical`.
6. Se D-82 (1) for aceita: início e fim em `type=time` com passo de 15 min; 09:07 nunca é gravado; fim 24:00 e travessia da meia-noite continuam possíveis; testes dos três casos.
7. Se D-82 (2) for aceita: o texto de ajuda aparece junto da escolha, em `i18n/pt-BR.ts`.

Arquivos prováveis: `src/ui/App.tsx`, `src/ui/routes.ts`, `src/ui/components/BottomNav.tsx`, `src/ui/screens/ItemFormScreen.tsx`, `src/ui/screens/ItemFields.tsx` (usado também pela revisão), `src/ui/screens/format.ts`, `src/ui/i18n/pt-BR.ts`, `tests/e2e/entry.spec.ts`, `tests/e2e/review.spec.ts`, `tests/e2e/items.spec.ts`, `tests/e2e/shell.spec.ts`.

### T-094: mini tutorial na primeira abertura (Must, engineering com ux-ui-design)

Depende de T-093.

Critérios de aceite:

1. Na primeira abertura aparece um tutorial curto (proposta: 3 ou 4 passos) com: cadastrar compromisso fixo, cadastrar atividade a encaixar, montar a semana, ajustar e ver o que não coube, e "os dados ficam só neste aparelho".
2. Só descreve o que já funciona na versão entregue; Dia, Tarefas e outras telas pendentes não são anunciadas como prontas.
3. Dá para avançar, voltar e pular. Ao concluir ou pular, não reaparece ao recarregar.
4. Pode ser reaberto pela tela Mais.
5. Depois de "apagar todos os meus dados" (T-061), volta a aparecer.
6. Sem rede, sem imagem externa, textos em `i18n/pt-BR.ts`; a 360 px sem rolagem horizontal, operável por teclado, axe sem `serious` nem `critical`.

Arquivos prováveis: `src/ui/screens/TutorialScreen.tsx` (novo), `src/ui/App.tsx`, `src/ui/routes.ts`, `src/ui/screens/skeletons.tsx` (tela Mais), `src/ui/i18n/pt-BR.ts`, `src/persistence/storage-keys.ts` (marca "tutorial visto" com prefixo `rf-`, D-67), `tests/e2e/tutorial.spec.ts` (novo). Os E2E existentes precisarão marcar o tutorial como visto.

## 6. Efeito no backlog (sem editar o arquivo)

**Perdem o sentido enquanto o texto estiver fora:**

| Tarefa | Motivo |
|---|---|
| T-052 (subrotina por texto) | Depende do interpretador |
| T-075 (voz) | Transcreve para o campo escondido (inferência) |
| T-076 (subrotina por voz) | Depende de T-052 e T-075 |
| T-086 (axe nas telas 04 e 22) | As telas não serão entregues |

**Precisam de ajuste:**

| Tarefa | Ajuste |
|---|---|
| T-049 | Retirar a taxa H3 |
| T-065 | Tirar o interpretador e os fluxos de texto do E2E offline |
| T-068 | Saem o campo e as frases de exemplo; o estado vazio e o convite de instalação ficam |
| T-083 | A tela 01 passa para T-094; fica a revisão de textos |
| T-084 | Retirar a voz como exceção de privacidade |
| T-085, T-088 | Lista de telas e portões sem as telas adiadas; RF Must adiados declarados |
| T-089, T-090 | Retirar V4 (voz); V5 e V6 continuam |
| T-091, T-092 | SEC-15 a SEC-17 como não aplicáveis |
| T-042 | Conferir se o E2E E-03 prepara os dados pelo texto; se sim, usar o formulário |

**Já concluídas, código mantido sem uso na interface:** T-020 a T-023 (interpretador e corpus), T-032 a T-034 (entrada, revisão e marcador H3). T-035 (formulário) é alterada por T-093.

## 7. Riscos

| Risco | Mitigação |
|---|---|
| Código escondido envelhece ou quebra sem ninguém ver | Manter testes unitários e corpus na suíte |
| Cadastrar item a item é mais trabalhoso que escrever uma frase | Observar no uso real antes de decidir sobre a volta do texto |
| PRD, UX e mockups ficam divergentes até a revisão | Atualizar depois da aprovação, junto das tarefas |

## 8. Decisões que faltam

1. Aprovar T-093 e T-094 e a posição delas na ordem (proposta: antes de T-042 ou logo depois).
2. Confirmar que a voz sai do MVP.
3. Aceitar ou não as propostas de D-82.
