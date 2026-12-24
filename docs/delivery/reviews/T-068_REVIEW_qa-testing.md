Veredito: aprovado

Revisor: qa-testing (não é o dono). Data: 2026-12-23. Branch atual, commit f180a6f, `git diff main...HEAD` contra a linha T-068 do backlog. Foco: pessoa leiga no celular, 320 px.

## Evidência
- `npx vitest run tests/unit/install.test.ts`: 3 de 3 passaram.
- `npx playwright test tests/e2e/first-run.spec.ts` (usa o `dist` existente): `chromium` passou; `webkit` 5 passaram e 3 falharam na soma dos dois projetos, as 3 falhas em `webkit`, por "Refused to apply a stylesheet" (CSP).
- `tutorial.spec.ts` e `add.spec.ts` em `webkit`: 8 passaram, 3 falharam, com o mesmo erro de CSP e um `toBeFocused`. Hipótese: o erro de CSP vem da captura de tela do Playwright e não do app. Não comparei com `main`.
- Sonda própria (Edge, 320x568): cadastrei uma "atividade a encaixar" como primeiro item. O app foi para `#/semana`, que mostra "Sua semana está livre" e nenhum "Salvo.".
- Capturas `t068-*` e `t096-passo-4` conferidas.
- Não rodei a suíte inteira. Não testei em aparelho real (Android ou iPhone). O pedido de instalação é simulado nos testes. Não alterei código.

## Graves
- **G1. Primeira atividade salva parece ter sumido.** Reprodução: sem dados, Início, "Adicionar", escolher atividade a encaixar, preencher, "Salvar". Resultado: Semana com "Sua semana está livre", botão "Adicionar compromissos", grade com 16 h livres em todos os dias, sem nome do item e sem confirmação. O redirecionamento em `ItemFormScreen.tsx` pula o `setSavedNotice()`, e a atividade só aparece depois de "Montar semana". A linha "Toque em Montar semana para encaixar suas atividades" ajuda, mas não diz que o item foi salvo. Uma pessoa leiga tende a cadastrar de novo (duplicado). Esperado: confirmar na Semana que o item foi salvo (por exemplo, "Salvo. Toque em Montar semana para encaixar Academia.") e cobrir com E2E de primeira atividade. O E2E atual usa só compromisso fixo na terça, que é o dia do relógio do teste.

## Menores
- **M1.** iPhone: o aviso "instale antes de cadastrar" fica abaixo do botão principal "Adicionar", então a pessoa pode tocar antes de ler. O tutorial, que abre antes, manda cadastrar e não cita a ressalva do iPhone.
- **M2.** Repetição leve: o passo 4 do tutorial diz "Os dados ficam só neste aparelho" e manda ir em "Mais", enquanto o Início por trás já mostra a mesma frase e o botão "Instalar no celular". A tela de instalar repete a frase. Não atrapalha.
- **M3.** Android sem a oferta do navegador: aparece o botão "Instalar RotinaFácil" desligado logo abaixo de "Seu navegador não oferece o botão aqui". Um botão morto confunde. A especificação pede "botão indisponível explicado", então mudar exige alinhar com UX.
- **M4.** Quem já instalou e abre no navegador ainda vê o convite (sem dados), e a tela diz que o navegador não oferece o botão, sem mencionar que o app pode já estar instalado. No iPhone, o mesmo ocorre no Safari. Sugestão: "Se já instalou, abra pelo ícone."
- **M5.** O título "Android (Chrome)" aparece para qualquer aparelho que não seja iOS (computador, Firefox). No iPhone fora do Safari (Chrome, navegador dentro de outro app), não há orientação para abrir no Safari.
- **M6.** "Sem dados" considera só compromissos e atividades. Quem tem apenas tarefas em outros dias ainda vê o convite. Impacto baixo.
- **M7.** Falta teste negativo: com item cadastrado e nada marcado hoje, o convite não deve aparecer. O E2E atual só confere a ausência quando há item hoje, caso em que o bloco vazio nem é desenhado.
- **M8.** `first-run.spec.ts` falha em `webkit` (suíte informativa, G10) pelo erro de CSP descrito na evidência. Registrar no resultado, sem contar como aprovação.

## Pontos atendidos
- Convite não bloqueia nada: é um botão secundário, sem modal, e o pedido do navegador só sai ao toque.
- Com o app aberto pelo ícone, o convite não aparece. Com compromisso ou atividade cadastrados, também não (por código).
- Textos do iPhone usam "pode" para o apagamento de 7 dias, coerentes com os textos já existentes. Não afirmam que o app instalado está protegido. O comportamento no Safari real segue não verificado (V1 a V3).
- Sem campo de texto nem frases de exemplo (D-81). O primeiro cadastro leva à Semana.
- Sem rolagem horizontal e alvos de pelo menos 44 px a 320 px (verificado pelo E2E em `chromium`).

## Resolução
| ID | Achado | Resolução |
|---|---|---|
| G1 | Primeira atividade salva sem confirmação; Semana diz que está livre | Resolvido: a Semana confirma "Salvo." e, para atividade a encaixar, "Toque em Montar semana para encaixar {nome}."; E2E da primeira atividade |
| M1 | Aviso do iPhone abaixo do "Adicionar"; tutorial sem a ressalva | Resolvido: aviso antes do "Adicionar" (conferido no E2E). A ressalva no tutorial foi aceita: o Início, logo atrás, já a mostra |
| M2 | Repetição entre tutorial, Início e tela de instalar | Aceito: repetição curta que não atrapalha e reforça onde os dados ficam |
| M3 | Botão desligado no Android sem a oferta | Resolvido: sem a oferta do navegador não há botão, só a instrução pelo menu; linha da tela 02 na especificação de UX ajustada |
| M4 | Convite para quem já instalou e abre no navegador | Aceito: o navegador não informa com segurança se o app já está instalado; o convite é secundário e não bloqueia |
| M5 | Título "Android (Chrome)" fora do Android; iPhone fora do Safari | Aceito: a instrução pelo menu é genérica; tratar outros navegadores pede texto e detecção novos, fora desta tarefa |
| M6 | Tarefas não contam como dados | Aceito: o convite trata da rotina (compromissos e atividades); impacto baixo |
| M7 | Falta teste negativo do convite | Resolvido: E2E com item cadastrado e nada hoje |
| M8 | `webkit` falha no spec novo | Aceito: webkit é suíte informativa (G10) e não conta como aprovação; a causa (CSP na captura de tela) segue como hipótese não verificada |

## Reavaliação (2026-12-24, commit 9d92cf3)
Veredito: aprovado, sem graves em aberto. As seções de evidência e achados acima descrevem o commit f180a6f.

- G1 resolvido: a 320 px, a captura `t068-semana-salvo` mostra "Salvo. Toque em Montar semana para encaixar Academia." no topo da Semana. O E2E confere que a mensagem sai depois de "Montar semana".
- M1 (aviso antes de "Adicionar", conferido na captura), M3 e M7 resolvidos. Concordo com os itens aceitos (ressalva no tutorial, M2, M4, M5, M6, M8).
- `npm run build` passou. `first-run`, `add`, `items` e `week` em `chromium`: 20 de 20.
- `first-run` em `webkit`: 2 passaram e 4 falharam (informativa, G10), com "Refused to apply a stylesheet" (CSP). A causa segue como hipótese.
- Não rodei a suíte inteira nem testei em aparelho real.
- **M9 (menor, novo, não bloqueia).** No Android, se a pessoa toca em instalar e cancela, o botão some e o texto passa a dizer "Seu navegador não oferece o botão aqui". A instrução pelo menu continua válida; só a primeira frase fica estranha. Achado por leitura do código, não reproduzido em aparelho.
