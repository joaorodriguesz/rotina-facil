Veredito: aprovado

# T-029: revisão de integridade de dados (security-privacy), 2026-12-22

Primeira rodada em `f9e35cc` (reprovada por G1); reavaliação em `ef9042a` (correção `9b03c37`): aprovado. As seções até "Achados" são da primeira rodada; a reavaliação está no fim.

## Verificado
- **Critério de aceite:** semana gravada com `weekStart`/`weekStartDay` e cópia dos fixos; aceitar guarda a data e congela a contagem; passada recusa passos e inverso; 156/157; remoção de tipo reatribui as cópias; inversos; testes com `fake-indexeddb` de gravar, reabrir, aceitar e reatribuir.
- **Ataques próprios** (arquivo temporário fora do repositório, numa cópia no scratchpad; 15 testes):
  - Falha injetada (cota) em cada posição de gravação: remover tipo com 4 semanas (6 escritas) e seu inverso (6 escritas), e os passos build, travar, adicionar, remover e aceitar com os respectivos inversos. Banco inteiro idêntico após cada falha.
  - Limite: a 156ª semana grava, a 157ª é `LIMIT_REACHED` (montar e aceitar) sem mudar o banco; semana existente e remoção de tipo continuam funcionando no limite.
  - Relógio falso: domingo 23:59 aceita; segunda 00:00 dá `WEEK_FROZEN` em passo e inverso. `isPastWeek` correto para inícios em domingo, quinta e em ano bissexto.
  - `execute` em paralelo sem deadlock; aceitar duas vezes = `NO_CHANGE`; reabrir o banco lê idêntico e o contador não muda; passo sem mudança não altera `updatedAt`.
  - Registros corrompidos (tipo errado, enumeração inválida, caractere proibido, I-10): `INCONSISTENT_RECORD`, nada sobrescrito, nenhum valor no erro (ver M5 sobre nome de chave).
- **Segurança e privacidade:** sem dependência nova, sem rede, sem log; fixtures fictícias; erros só com códigos.

## Saída dos comandos
Rodados numa cópia do `HEAD` (mesmo lockfile), não no repositório (ver "Ocorrência").

| Comando | Resultado |
|---|---|
| `npm ci --ignore-scripts` | cópia: ok, 0 vulnerabilidades. Repositório: **falhou** (`EPERM` no binário do rolldown) |
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0 (CSP injetada) |
| `npm run test:unit` | exit 0, 32 arquivos, 1241 testes |
| `npm run test:unit-node` | exit 0, 19/19 |
| `npm run check:static` | exit 0 (68 arquivos; trace: 38 RN pendentes) |
| `npm run check:static:selftest` | exit 0 (76 verificações, 17 regras) |
| `npm run check:ux` | exit 0 (24 frases) |
| `npm run test:coverage` | exit 0, linhas 99,42%, ramos 89,39% (não mede `app`) |

**Ocorrência:** o `npm ci` no repositório apagou parte de `node_modules` antes de falhar, porque um `vite` em execução (PID 20212, `run dev`, não iniciado por mim) segura o binário. Não o encerrei. Restaurei só os arquivos faltantes a partir da instalação da cópia; a lista de arquivos ficou igual e `tsc` e `vitest` respondem. O servidor de desenvolvimento não foi testado depois disso.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: o inverso não guarda a semana do passo; `restoreSavedWeek` usa `state.weekStart` do estado atual (`saved-week-use-cases.ts`). Reproduzido: (a) montar a semana A, depois desfazer com o estado na semana B (já aceita) **apaga B**, mantém A e retorna sucesso; (b) com A já passada, o inverso do aceite de A executado com o estado de B **altera a semana congelada** (a aceitação some), porque o `WEEK_FROZEN` é conferido em B. Hoje não há navegação nem pilha, mas RF-17/T-082 é um histórico de sessão que "usa o inverso que cada caso de uso já devolve". Correção: guardar `weekStart` na caixa `Undo`, conferir o congelamento e ler/apagar por ele (ou recusar com `STALE_WEEK` se o estado for de outra semana), com teste de duas semanas | Resolvido: `9b03c37`, o `Undo` guarda o `weekStart`; congelamento, leitura e exclusão são por ele, e com o estado em outra semana a tela não muda. Cenários (a) e (b) refeitos para os 8 casos de uso |
| M1 | menor hoje, grave quando houver tela: apagar atividade deixa sessões órfãs, e **todo** passo daquela semana falha (`DANGLING_REF` em travar, remover, aceitar; `INVALID_INPUT` em montar e propor). Com 2 ou mais órfãs, nem remover uma a uma resolve. Caminhos: `removeActivity` (só repositório, sem caso de uso que o chame) e o inverso de `confirmReview` executado **fora da ordem de pilha** (reproduzido). Na ordem da pilha não ocorre. Aceitável agora se: T-047 remover as sessões na mesma transação (I-03 diz "em todas as semanas", RN-65 diz "passadas intactas": decidir; órfã em semana passada faria a importação recusar o próprio arquivo) e T-082 não pular um inverso que falhou para executar o anterior | Aceito como pendência: anotado no README para T-047 e T-082 (a linha do backlog ainda não cita) |
| M2 | menor hoje: a cópia dos fixos de uma semana que vira passada é a da última gravação, não a vigente no fim da semana; editar um fixo e não tocar mais na semana faz o histórico "voltar" ao fixo antigo, sem `needsReadjust`. Sem tela de edição, ninguém chega lá. Pôr no critério de T-047 (a linha atual do backlog não cita atualizar as semanas gravadas) | Anotado no README para T-047 |
| M3 | menor: o inverso só funciona se `inverse()` for chamado antes de `run()` (como a store faz). Chamado depois, recebe caixa vazia (`record: null`) e apagaria a semana (leitura do código; em `removeType`, não restauraria as cópias). Ao corrigir G1, fazer a caixa não preenchida recusar em vez de apagar | Resolvido nos inversos de semana: caixa vazia = `INVALID_INPUT`, nada muda. Resta só o inverso de `removeType` pedido fora do contrato (não restauraria as cópias); sem chamador assim |
| M4 | menor: tipo usado só por cópia de semana antiga passa a exigir destino (`DESTINATION_REQUIRED`), e `TypesState` não mostra isso; T-048 precisa tratar | Anotado no README para T-048 |
| M5 | menor, anterior a T-029 (T-017): em `UNKNOWN_KEY`, `issues[].path` leva o **nome** da chave desconhecida do registro corrompido. A interface não deve exibir nem registrar `path` cru | Anotado no README para a interface |
| M6 | menor: no limite de 156 não há caso de uso para remover semanas antigas (só `removeWeek`); garantir tarefa dona antes do uso real | Anotado no README; falta tarefa dona |

## Parecer sobre as decisões do agente
O README numera 7 decisões; tratei como 8 e 9 as duas regras do mesmo parágrafo (cópia dos fixos e inverso).

1. Semente gravada e proposta vazia não materializa: **manter**; nada a preservar (RN-65).
2. Sessões já começadas ficam e o passado não recebe novas: **manter** (RN-06).
3. Ajuste manual antes da primeira proposta não conta: **manter**; D-25 dá o peso (adicionar = 1) e RN-28 dá a janela ("desde a primeira Montar que alocou alguma sessão"), inclusive quando a montagem não aloca nada novo. `business-product` deve refletir a janela em D-25.
4. Depois de aceita, `adjustments` segue e o valor congelado não muda; aceitar de novo = `NO_CHANGE`: **manter** (RN-26, I-10). Aceitar semana sem gravação materializa: ver 5a.
5. Semana passada não se aceita nem se materializa: **manter**. 5a, aceitar semana **sem sessões** (dentro de 4): íntegro para os dados (RN-65 materializa na aceitação), mas conta como "aceita com 0 ajustes" em D-08/H2 e ocupa 1 das 156; a tela ou a métrica (RF-23) deve ignorar ou bloquear, decisão de `business-product`.
6. `STALE_WEEK` para semana não gravada após mudar o início: **manter** (D-66).
7. "Propor de novo" sem semana gravada = `NO_PROPOSAL`: **manter**.
8. Renovar a cópia a cada gravação enquanto não passa: **manter**, com a ressalva de M2 (a atualização por edição de fixo é de T-047).
9. Inverso = registro lido na transação, com os mesmos carimbos, contador só cresce: **manter** a forma; **corrigir** a chave da semana (G1) e a caixa vazia (M3).

## Reavaliação (`ef9042a`, 2026-12-22)
- **Testes próprios refeitos** (cópia no scratchpad, 25/25) para montar, propor de novo, travar, mover, duração, remover, adicionar e aceitar:
  - (a) desfazer e refazer o passo de A com o estado em B já aceita: só A muda; B e o estado exibido ficam idênticos;
  - (b) com A passada, o inverso dá `WEEK_FROZEN` com o estado em B ou em A, sem mudar o banco;
  - ordem alternada A/B (desfazer e refazer): cada inverso volta só a sua semana;
  - falha injetada na gravação de cada inverso (1 escrita cada): banco idêntico;
  - `inverse()` pedido depois do `run`: `INVALID_INPUT`, nada apagado.
- **Comandos no repositório** (sem `npm ci`/`npm install`): `typecheck` exit 0; `test:unit` exit 0, 32 arquivos, 1266 testes; `check:static` exit 0; `build` exit 0.
- **D-78:** o texto confere com o código. Está marcada como confirmada por delegação de João no chat, o que não posso verificar; o orquestrador deve confirmar que a delegação cobre estas decisões (em especial aceitar semana sem sessões).
