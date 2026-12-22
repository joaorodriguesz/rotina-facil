Veredito: aprovado

# Revisão T-034: marcador local "entendida / não entendida"

Revisor: `security-privacy` (dono: `engineering`). Data: 2026-12-22. Base: `git diff main...HEAD` em `3badc70`.

## Verificado
- **Dado gravado:** `kv/usage` tem só `phrasesTotal` e `phrasesUnderstood` (decodificador de chaves exatas). Nenhum texto da pessoa em `kv/usage`; a base da comparação (`Review.read`) fica só em memória.
- **Rede (RN-70, SEC-30):** o código novo só chama o repositório local; não há rede, telemetria nem dependência nova.
- **Falha do contador:** `markPhrase` captura erro, é chamado sem `await` e só depois de a gravação dar certo. Coberto por teste unitário e E2E (lido, não executado).
- **Contagem em dobro:** confirmar passa pela trava `saving` de `saveEntry` (de módulo, vale após remontar); "Descartar tudo" muda o estado antes de contar e a segunda chamada sai; voltar da revisão e remontar não contam; gravação recusada não conta.
- **RN-35c:** confere com o texto (até 1 pergunta, confirma sem editar; "Não entendi" ou edição = não entendida). Descartar ou acrescentar item, descartar tudo, várias frases ou itens numa entrada contarem como uma, e aceitar a divisão não ser edição são extensões do dono, coerentes e descritas no README.
- **Backlog, RF-23 parte 1, D-36, DATA_MODEL:** atendidos. A marcação é automática, sem pergunta; os limites seguem I-13.
- **Comandos:** `npm run typecheck` sem erros; `npm run test:unit` 37 arquivos, 1339 testes aprovados; `npm run check:static` aprovado (aviso já existente: 38 RN sem teste). E2E **não** executado nesta revisão.

## Pareceres
- **Dúvida 1** (voltar, recarregar ou abandonar não conta): aceitável para privacidade e documentado, mas a taxa H3 pode sair otimista; a tela de T-049 deve dizer isso.
- **Dúvida 2** (limite de 1 pergunta vale para a entrada inteira): aceitável, pois é a leitura conservadora (só pode baixar a taxa).
- **Toque duplo que cai num exemplo após "Descartar tudo":** não é falha de segurança e não grava nem conta nada sozinho; vem da T-033 e não bloqueia (M1).

As duas dúvidas não foram transcritas no pedido; adotei as duas limitações declaradas no README.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: o segundo toque após "Descartar tudo" pode preencher o campo com um exemplo; sugestão: aplicar aos exemplos uma espera curta | — |
| M2 | menor: um exemplo da tela, confirmado ou descartado, entra na amostra de H3, que a RN-35c define como frases reais da pessoa; sugestão: não contar texto igual a um exemplo, ou registrar a limitação | — |
| M3 | menor: o README chama a definição de "proposta (D-26)" e a RN-35 de pendente, mas D-26 consta como confirmada em `USER_DECISIONS.md` e a RN-35 ainda diz "Proposta"; alinhar os documentos | — |

Nenhum achado grave.
