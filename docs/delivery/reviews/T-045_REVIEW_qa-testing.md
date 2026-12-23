# Revisão de QA — T-045 (commit ec3b086, com a correção 6d33ef0 da T-044)

- **Revisor:** qa-testing
- **Data:** 2026-12-23
- **Escopo:** `git diff main..HEAD` contra a linha T-045 do TASK_BACKLOG, RN-76 e SEC-30, com foco em textos honestos para leigo, estados da tela e escritor único (duas abas gravando ou uma aba travada).
- **Método:** leitura do código, dos testes e do mockup 18. Nenhum teste foi executado nesta revisão (o orquestrador já havia rodado). Nada foi verificado em aparelho real.

## Veredito

Veredito: aprovado

**Aprovado com ressalvas. Nenhum grave.**

## Conferido por leitura

- Resultado de `persist()` mostrado como concedido, negado, ainda sem resposta ou indisponível, com ícone e texto. Nenhum texto promete cópia ou exportação.
- Estados: vazio (ainda sem resposta), carregando, erro com "Tentar de novo" e sucesso. Falha do banco não fica em cache, então tentar de novo relê.
- Pontos de T-060 e T-067 definidos como componentes vazios, fora dos estados de carga e erro (o reparo continuará acessível se a leitura falhar). Nenhum botão sem função.
- SEC-30: só leitura local (`kv/device` e `estimate()`), sem rede nem dependência nova.
- Escritor único com Web Locks: cada `true` corresponde a um lock concedido. Espera abortada não deixa pedido na fila, a última pergunta é sem fila, e a aba somente leitura não assume a escrita sem recarregar. Não achei caminho em que duas abas gravem, fora o já registrado em T-044 (M7, sem Web Locks) e a API que rejeita o pedido (as abas gravam, por escolha).
- Aba única: lentidão já não vira "outra aba" (M2 da T-044 resolvido). `claimWriterRole` é memorizado, então a página não disputa consigo mesma.

## Graves

Nenhum.

## Menores

- **M1. iPhone: o texto pode levar a instalar com dados já salvos.** `myUse.iphone` diz que o risco é maior "sem o app na Tela de Início". Quem instalar depois pode encontrar o app vazio (armazenamento separado é hipótese, V1 e R-02), e a exportação ainda não existe. A UX (tela 02) pede "instale antes de cadastrar; exporte antes de instalar". Sugestão: acrescentar "o app instalado pode abrir sem os dados salvos no Safari" até V1 ser verificado.
- **M2. "Mesmo protegidos" aparece também com proteção negada ou indisponível.** `myUse.notBackup` é fixo e, para leigo, contradiz o título acima. Sugestão: "Os dados não têm cópia: ...", sem a ressalva.
- **M3. "Espaço em uso" não diz o que conta.** `estimate()` mede o endereço inteiro, inclusive os arquivos do app guardados pelo service worker (e outras páginas do mesmo endereço). A pessoa pode ler como o tamanho dos dados dela. Sugestão: "Espaço usado pelo app (arquivos e dados)".
- **M4. A tela mostra a resposta guardada, não a situação atual.** Não consulta `navigator.storage.persisted()`. Se a permissão for retirada, continua "Proteção concedida". Se `persist()` lançar erro, fica "Ainda sem resposta" mesmo depois de salvar.
- **M5. Aba única sem prazo se o Web Lock nunca responder (hipótese, não reproduzida).** A primeira e a última chamada com `ifAvailable` não têm limite; como `appDb` espera o papel, o app ficaria em "Abrindo…" em todas as telas. É a troca aceita para corrigir o falso "somente leitura". Sugestão: incluir no roteiro de aparelho real (abrir, recarregar, fechar e reabrir o app instalado).
- **M6. Diagnóstico da tela 18 sem tarefa.** A UX e o mockup preveem versão do app e dos dados, última exportação, erros recentes e "Copiar diagnóstico" (NFR-14). Não são critério de T-045, e não encontrei NFR-14 no TASK_BACKLOG. Sugestão: registrar a tarefa ou o corte.
- **M7. E2E não cobre a leitura na aba somente leitura nem o texto do espaço em uso** (menos de 0,1 MB, valor, não informado).

## Resolução

| Item | Decisão | Evidência |
|---|---|---|
| M1 | Resolvido (orquestrador) | frase acrescentada em myUse.iphone |
| M2 | Resolvido (orquestrador) | ressalva removida de myUse.notBackup |
| M3 | Resolvido (orquestrador) | rótulo agora diz arquivos e dados |
| M4 | | |
| M5 | | |
| M6 | | |
| M7 | | |
