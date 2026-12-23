Veredito: aprovado

Revisor: qa-testing (não é o dono). Data: 2026-12-22. Branch `task/t-096-mini-tutorial-so-na-primeira-abertura-d-` (commit 501e82c), `git diff main...HEAD` contra a linha T-096, D-81 e D-83.

## Evidência
- `npm run test:unit`: 46 arquivos, 1457 testes, todos passando.
- `npm run check:static`: passou (layers, sinks, icons, i18n, trace). Aviso já existente: 35 RN sem teste.
- `npm run test:e2e` com `PW_CHANNEL=chrome`: 105 passando. A primeira tentativa não rodou porque a porta 4173 estava ocupada por outra execução em paralelo; repetida depois de a porta liberar, sem encerrar processos. O pacote testado é o `dist` já existente (não refiz o build).
- Sonda temporária no Chrome (17 casos, removida depois):
  - recarregar ou fechar a aba no meio: não marca e volta a abrir no passo 1;
  - voltar/avançar do navegador na primeira abertura: o diálogo continua aberto sobre a rota; em "Rever", voltar remove o diálogo e reentrar em "Mais" não o reabre;
  - toque duplo em "Pular" (80/200 ms), "Começar" (80/350 ms) e "Rever" (80/200/350 ms): não navega nem aciona o que está atrás; "Rever" fica no passo 1;
  - toque no fundo: não fecha nem aciona;
  - 320x480, 320x568 e 360x640: sem rolagem no diálogo; 320 px com fonte 200% e 640x360: o diálogo rola na vertical, sem rolagem horizontal.
- Critérios de aceite: 4 passos, avançar/voltar/pular, não reabre após concluir, pular ou Esc (E2E com recarregar), "Rever" em Mais, chave `rf-tutorial-seen`, textos no i18n, sem rede nem imagem, sem dependência nova.
- Sem dados abre; com itens cadastrados e sem a marca não abre e marca como visto (E2E cobre o fixo; só atividade conferido por leitura do código).
- Textos conferidos contra o app: "Montar semana", "Aceitar semana", mover, mudar duração, travar, Início e Dia existem. Nenhum promete notificação com o app fechado. Dados pessoais: só a marca local.
- Não verificado: aparelho real, app instalado (o offline foi coberto por `setOffline` no tutorial e pelo `install.spec.ts` com o tutorial marcado como visto), gesto voltar do Android (no Chrome ele pode fechar o diálogo e contar como visto), leitor de tela.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: o passo 4 ensina a instalar mesmo com o app já instalado (ao "Rever") e usa só o caminho do Chrome; no iPhone não orienta. Além disso, instalar no celular depende de publicar em HTTPS | — |
| M2 | menor: em 640x360 ou com fonte grande, o diálogo rola e "Próximo" pode exigir rolagem | — |
| M3 | menor: na primeira abertura, o voltar do navegador troca a tela por baixo do diálogo ou sai do app; sem perda (volta a abrir se não foi fechado) | — |
| M4 | menor: sem E2E para "recarregar no meio volta a abrir" e para toque duplo no tutorial (conferidos só pela sonda) | — |

## Adendo: commit ac34ec0 (só leitura do diff)
Veredito mantido: aprovado. A marca `rf-tutorial-seen` passa a ser gravada antes de `close()` ("Pular" e "Começar") e no evento `cancel` (Esc e, quando o Chrome o dispara, voltar do Android); `close` continua como garantia. Fecha a janela em que o diálogo já tinha sumido sem a marca gravada, que a primeira revisão não apontou. Fechar o app com o diálogo aberto continua sem marcar. Os 2 E2E novos ("Pular" e Esc) observam a marca no instante em que o atributo `open` sai; "Começar" usa o mesmo `close()`. Nenhum achado novo. Não rodei testes neste adendo (os números acima são do commit 501e82c); quem pediu a revisão vai rodá-los. Ressalva: se o navegador fechar o diálogo sem disparar `cancel`, só o `close` grava (não verificado em aparelho).
