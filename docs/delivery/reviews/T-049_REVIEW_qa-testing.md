# Revisão T-049 (qa-testing): "Meu uso", semanas aceitas e ajustes

Data: 2026-12-24. Escopo: `git diff main...HEAD` (commit a33a414), contra o aceite da linha T-049, D-25, D-81, RN-26, RN-28 e RN-70. Foco em cálculos e textos.

Método: leitura do código e dos testes. A suíte e o Playwright **não** foram executados nesta revisão; nenhum resultado de teste é afirmado aqui. Nenhum código foi alterado.

## Conferido

- "Ajustes até aceitar" usa `adjustmentsAtAcceptance`, o valor congelado (RN-26). Na meta com até 3 (RN-28).
- Maioria estrita como limiar global: conforme D-25 confirmada em `USER_DECISIONS.md`. Empate conta como fora da maioria.
- Janela de 4 passos de 7 dias, terminando na semana atual se aceita, senão na anterior; semana futura aceita não entra na janela.
- Virada de ano: a aritmética usa `addDays` (número de dias, sem fuso) e os textos mostram o ano nas duas pontas.
- Sem taxa de frases (D-81). O código novo só lê o IndexedDB, sem rede (RN-70).
- Há teste unitário com relógio simulado e cenário E2E com `page.clock`.

## Graves

Nenhum (G1..: não há).

## Menores

- **M1. Janela não diz que a semana atual ficou de fora.** "Nas últimas 4 semanas (... a ...)" termina na semana anterior enquanto a atual não é aceita. As datas estão à vista, mas o texto não explica. Sugestão: acrescentar "a semana atual só entra depois de aceita".
- **M2. Amostra pequena.** Com 1 semana aceita a tela mostra "1 de 1 (100%)" e, com ícone de resultado, "A maioria das semanas está na meta". Os números são corretos e o tamanho da amostra aparece, mas o veredito soa mais firme do que o dado. Sugestão: abaixo de 3 ou 4 semanas, usar tom neutro.
- **M3. "Ainda cedo" só olha semanas aceitas.** Quem usa o app há meses montando semanas sem aceitar, ou removeu as antigas, continua vendo "Ainda cedo para avaliar a meta". Para reproduzir, gravar semanas antigas com `accepted: null` e uma só aceita na semana passada.
- **M4. Semanas futuras aceitas** entram no total, na proporção e no topo da lista, sem marca, mas não na janela. Ao aceitar só a próxima semana: "Total: 1" e "0 de 4 aceitas".
- **M5. Troca do início da semana.** Duas semanas gravadas com janelas cruzadas (D-87) que caiam no mesmo passo contam como uma, e um início pode mudar de passo. Afeta só a transição; sem teste além do caso de um dia diferente.
- **M6. Lacunas de teste.** Sem caso de virada de ano, de empate na maioria (1 de 2), de semana futura aceita e de `loadUseStats` com falha (`myUse.statsFailed`).
- **M7. Falha ao ler as semanas não oferece "Tentar de novo"**; o botão só existe quando a leitura do armazenamento falha.
- **M8. Documentos desatualizados.** `BUSINESS_RULES.md` (leitura da meta H2) e `PRD.md` ainda dizem que o limiar global é desconhecido, embora D-25 esteja confirmada; `TEST_STRATEGY.md` (RF-23) ainda cita a taxa na tela.
- **M9. Nome `useStats`** em `domain/` parece um hook do Preact; `computeUseStats` evitaria a confusão.

## Resolução

| Item | Gravidade | Resolução | Responsável | Bloqueia |
|---|---|---|---|---|
| M1 | Menor | Aceito: datas exibidas e regra registrada no CHANGELOG | Engenharia | Não |
| M2 | Menor | Aceito: proporção mostra o tamanho da amostra | Engenharia | Não |
| M3 | Menor | Aceito: não afirma falha sem histórico aceito | Engenharia | Não |
| M4 | Menor | Aceito: são semanas aceitas de fato | Engenharia | Não |
| M5 | Menor | Aceito: caso raro e transitório | Engenharia | Não |
| M6 | Menor | Aceito: dívida de teste | QA / Engenharia | Não |
| M7 | Menor | Aceito: reabrir a tela refaz a leitura | Engenharia | Não |
| M8 | Menor | Aceito: acerto de texto em tarefa futura | business-product / QA | Não |
| M9 | Menor | Aceito | Engenharia | Não |

A aprovação vale para o código revisado. Ela não substitui o resultado da suíte, incluindo o Playwright, que precisa passar no commit entregue.

Veredito: aprovado
