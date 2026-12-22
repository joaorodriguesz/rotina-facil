Veredito: aprovado

Revisão de T-042 (qa-testing; dono: engineering), uma rodada, 2026-12-22, HEAD `87c98d9`, `git diff main...HEAD` contra a linha T-042, RF-11, RN-26, RN-27 e a UX.

## Execução
- `typecheck`, `build` (check:bundle 0 achados) e `check:static`: OK (check:trace avisa 35 RN ainda sem teste, lista já registrada).
- `test:unit`: 43 arquivos, 1437 testes, todos passaram.
- `test:e2e` (Edge): 53 passaram.
- Ataques em navegador com specs temporários, já removidos. Sem `npm ci/install`.

## Verificado
- Travar e propor de novo: com a 2ª sessão travada, 14 propostas seguidas; a travada não se moveu, a semente avançou, a contagem de ajustes ficou 0. Só muda o horário no mesmo dia (D-44). Tudo travado mostra "única disposição" e nada muda (E2E do dono).
- Aceitar e depois editar: o valor congelado não muda. Propor de novo e Montar em semana aceita mantêm `adjustmentsAtAcceptance`.
- Desfazer: outra ação substitui o aviso e a troca de semana o remove; nenhum inverso atingiu outra semana.
- Virada de semana com o app aberto: "Aceitar semana" não gravou aceitação na semana que passou; a semana passada não tem barra nem botões de ajuste.
- Dados de versão anterior: semana montada pelo build de `main` abriu na branch sem alteração e foi aceita. Domínio e persistência não mudaram no diff.
- 360 e 320 px: sem rolagem horizontal; axe sem `serious` nem `critical` (semana aceita e folha "Opções").
- Segurança e dados pessoais: sem rede nova, sem dado fora do aparelho, textos só como texto.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: toque duplo em "Montar semana" monta e ACEITA a semana. O botão principal vira "Aceitar semana" no mesmo lugar e o segundo toque cai nele. Reproduzido com 80, 200 e 350 ms (360x640): `accepted` gravado e `adjustmentsAtAcceptance: 0`. Passados os 10 s do Desfazer não há como desaceitar, e o contador congelado em 0 falseia a medida H2 (RN-26, RN-28). Passos: cadastrar "academia 1h, 3 vezes por semana, à noite", abrir Semana, tocar duas vezes em "Montar semana". Correção sugerida: ignorar o acionamento do botão recém-trocado por cerca de 500 ms (ou não trocar a ação no mesmo ponto), com E2E de toque duplo. | Resolvido: em `91388e6` a barra ignora acionamentos por 500 ms depois de trocar de botão; reavaliado no navegador (ver "Reavaliação") |
| M1 | menor: montar pelo teclado deixa o foco no `body` (o `key={primary}` recria o botão). Antes o foco ficava no botão. Levar o foco a um alvo estável sem permitir que um segundo Enter aceite. | Resolvido: o foco vai para o título e um segundo Enter não aceita |
| M2 | menor (anterior à T-042): dois toques em "Próxima semana" antes de a leitura terminar avançam só uma, porque `go()` calcula a vizinha a partir da semana ainda mostrada. É bug real, não só do teste: reproduzido com 0 ms sem limitação e com 80 ms com CPU 4x e 6x; com 150 ms ou mais avançou duas. Sem perda de dados. O commit `87c98d9` só faz o teste esperar; o motivo está no comentário, mas o defeito deve ir ao backlog. | Resolvido: a navegação parte da última semana pedida |
| M3 | menor: segundo toque em "Aceitar semana" cai em "Opções" (que passa a ocupar a barra) e abre a folha. Sem efeito nos dados; a correção de G1 pode cobrir. | Resolvido: "Opções" também é ignorado durante os 500 ms |
| M4 | menor: com a 1ª sessão da atividade travada, o hábito (RN-21 c) prende as demais no mesmo horário e aparece "Esta é a única disposição possível", embora a pessoa possa movê-las. Segue a regra escrita (D-44, D-75); vale revisar o texto ou a regra com a pessoa. | Aberto |
| M5 | menor: "Propor de novo" que responde "única disposição" apaga o aviso de Desfazer da ação anterior, sem ter mudado nada. | Aberto |

## Reavaliação (HEAD `5869d26`)
Os números de "Execução" acima são da primeira passada (`87c98d9`). Agora: `build` e `check:static` OK, `test:unit` 1437 passaram, `test:e2e` 58 passaram. Specs temporários removidos.
- Toque duplo em "Montar semana" a 80, 200 e 350 ms, sem limitação e com CPU 6x: não aceitou. A 600 ms: com CPU 6x não aceitou; sem limitação aceitou, porque o segundo toque chega depois dos 500 ms. Isso está fora do intervalo usual de um toque duplo e conta como toque deliberado, com "Desfazer" na tela. Limite registrado, não bloqueia.
- Teclado: depois de montar o foco vai para o título; "Aceitar semana" é alcançado por Tab e responde ao Enter; passada a janela, os botões ficam com `aria-disabled="false"`. "Desfazer" e "Opções" funcionam. Acionamento por evento `click` (como o de leitor de tela) funciona após a janela. Durante os 500 ms um leitor de tela pode anunciar os botões como indisponíveis; não testado com leitor real.
- Navegação: 3 toques seguidos em "Próxima semana" avançaram 3 semanas e 5 em "Semana anterior" voltaram 5.
- M4 e M5 continuam abertos, menores, sem bloquear.

## Pareceres pedidos
1. Semana aceita segue editável e aceita propor de novo: conforme RN-26 e D-78(4). Sem objeção.
2. "Montar semana" sem Desfazer: já era assim; não bloqueia a T-042, pois RF-17/RN-64 para Montar está na T-082.
3. "Propor de novo" em "Opções": conforme o princípio 6 da UX e a nota do mockup 07. Sem objeção.

## Limitações
Só Edge/Chromium em desktop, com toque simulado por mouse; sem aparelho real nem leitor de tela.
