Veredito: aprovado

Revisão de T-027 (travadas, "propor de novo" por semente e contagem de ajustes) por qa-testing; dono: engineering. Branch `task/t-027-travadas-propor-de-novo-por-semente-e-co`, `git diff main...HEAD` (11 arquivos, +1120/-3).

## O que foi verificado
Comandos rodados nesta sessão, na branch, saída real:
- `npm ci --ignore-scripts`: 55 pacotes, 0 vulnerabilidades, exit 0.
- `npm run typecheck`: exit 0. `npm run build`: exit 0.
- `npm run test:unit`: 30 arquivos, 1195 testes passando. `npm run test:unit-node`: 19 passam, 0 falham.
- `npm run check:static`: layers OK (66 arquivos, 0 violações), sinks OK, icons OK, trace OK (RN na fonte 61; com teste 10; pendentes 39, aviso já existente de T-088). `npm run check:static:selftest`: 76 verificações em 17 regras. `npm run check:ux`: 24 frases.
- `npm run test:coverage`: Statements 95,79%, Branches 89,75%, Functions 98,47%, Lines 99,35% (registro, sem limite).

Casos próprios, escritos a partir do texto das regras, em arquivo temporário fora do repositório (nada foi editado no repo):
- Travadas (RN-25, RN-09, RN-11): 1485 entradas aleatórias com fixos, várias atividades, janelas e travadas hostis (sobre fixo, mesmo dia da mesma atividade): 0 travadas movidas ou perdidas, 0 outras sessões sobre travada, 0 casos de duas sessões da mesma atividade no mesmo dia, 0 sessão desaparecida sem ir a "Não coube" (3000 casos).
- Entradas hostis em `propose`/`reproposeWeek` (locked null, 5, 'x', [null], NaN, `__proto__`, dia 9, intervalo invertido, 101 itens, duplicadas; semente NaN, -1, 1.5, string, 2^31; `current` inválido): nunca lançou.
- Propor de novo: 20.000 entradas apertadas. `onlyArrangement` em 684; em nenhuma delas existia outra disposição diferente (0 de 684). Em 312 casos a primeira candidata diferente tinha mais atividades sem lugar e foi pulada; o agente escolheu uma candidata posterior. Nunca devolveu proposta com mais "não coube" que a atual.
- Casos de uso com a store (200 sequências de 25 operações aleatórias): erro nunca altera o estado; soma dos `adjustDelta` = `adjustments`; desfazer em ordem de pilha devolve o estado exato (sessões, semente, contagem, "não coube"), sem `-0`. Limite 10.000: 9.999 aceita, 10.000 recusa `LIMIT_REACHED`.
- Argumentos hostis dos casos de uso (NaN, Infinity, `'__proto__'`, dia fracionado, duração 0, negativa ou 481): sempre `INVALID_PLACEMENT`, `SESSION_NOT_FOUND` ou `ACTIVITY_NOT_FOUND`, nada lança erro bruto.
- Padrão de T-016/T-019/T-024: `inverse` exato, `adjustDelta: 0 - delta`, `run` não chama `store.execute`, serialização pela store: conforme. Camadas: `app` só importa `domain` e `use-case`.
- Rastreabilidade: títulos usam `RN-25a`, `RN-27a`, `RN-28a` (parciais), sem RN-11/RN-73 indevidos (RN-11 só em comentário de teste, RN-73 não citado); `trace-pending.json` inalterado, coerente com a parcialidade.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: `moveSessionUseCase`, `changeDurationUseCase` e `removeSessionUseCase` recusam sessão travada (`SESSION_LOCKED`), e mover/duração TRAVAM a sessão. Reprodução: `move(1, sex 10:00)` e em seguida `move(1, sex 11:00)` rejeita `SESSION_LOCKED` (também duração e remover). RN-25 só diz que travada não é movida por "Montar semana" e "Propor de novo" (recálculo); não proíbe o gesto explícito da pessoa. A tabela de RN-28 tem a linha "Mover a mesma sessão duas vezes = 2" e RF-10 manda "fixar aqui" sem proibir ajuste depois; com a regra atual a pessoa precisa destravar antes (passo extra que a regra não pede), e a sessão "fixada aqui" nunca poderia ser ajustada na interface. Este bloqueio não foi listado entre as dúvidas do agente. Correção: remover as três checagens `if (s.locked) fail('SESSION_LOCKED')` (mover, duração, remover); manter a sessão travada depois de mover/duração; ajustar os testes. O código `SESSION_LOCKED` pode sair do tipo. | Resolvido: as três checagens saíram; mover e duração aceitam sessão travada e a mantêm travada; remover travada funciona e o inverso a restaura travada. Reavaliado de forma independente (ver "Reavaliação") |
| M1 | menor, dúvida 1 (mover/duração/adicionar travam a sessão): conforme. RN-25 diz literalmente "mover sessão, trocar duração ou 'fixar aqui' trava a sessão", e RN-28 não conta a trava (0). Adicionar nascer travada é coerente (é ajuste manual; nada no texto diz o contrário). Manter, já com G1 resolvido. | — |
| M2 | menor, dúvida 5 (pular candidata que deixa mais atividades sem lugar): decisão sensata, mas RN-27 diz "diferente = ao menos uma sessão em outro dia ou horário" e promete "única disposição possível" quando nenhuma difere. Se existisse apenas uma disposição diferente que perde sessões, `onlyArrangement` seria afirmação falsa. Em 20.000 casos apertados isso não ocorreu (0 de 684), então é teórico, e D-44 limita a troca ao horário dentro do mesmo dia. Recomendação: manter o filtro e registrar como decisão (D-77, delegada), com texto honesto no aviso da tela: "esta é a única disposição possível sem deixar atividades de fora" quando o motivo for o filtro; para isso `ReproposeOutcome` pode ganhar um campo `skippedWorse: boolean` (barato). Registrar também que a semente pode saltar mais de 1 (até s+10), o que RN-27 permite. | Resolvido: `skippedWorse` e D-77 presentes |
| M3 | menor, dúvida sobre `ONLY_ARRANGEMENT` como erro lançado: adequado ao contrato de `execute` (T-016: se `run` lança, nada muda, ouvintes não são avisados, fila segue) e igual a `NO_CHANGE`; evita gravar passo "vazio" na pilha de desfazer (RF-17). Manter; a tela (T-042) deve tratar o código como aviso, não como falha. Registrar no comentário do tipo. | — |
| M4 | menor, desfazer fora de ordem: o inverso é um instantâneo (`restoreWeek(before)`), então desfazer o passo 1 depois dos passos 2 e 3 também apaga 2 e 3 (reproduzido: mover, destravar, remover; desfazer o mover devolve a sessão removida e `adjustments` 0). Depois, o segundo inverso deixa `adjustments` em 1 enquanto seu `adjustDelta` informa -1. Não quebra T-016 (o contrato só exige restaurar `before` e informar o delta oposto; a ordem é da pilha, T-082), mas T-082 deve impor pilha (somente o último inverso). Registrar o contrato "só em ordem de pilha" no comentário de `restoreWeek`. | — |
| M5 | menor, dúvida 6 (sessão não travada além do pedido tratada como travada): aceitável e segura (nada some em silêncio). Efeito colateral: mais de 7 da mesma atividade (por exemplo, 7 pedidas e uma 8ª adicionada à mão e destravada) faz `LIMIT_REACHED` em todo "propor de novo" até a pessoa remover a sobra; reproduzido. A tela deve explicar (remover a sobra). Recomendação: manter e registrar; alternativa futura é considerar a sobra recalculável. | — |
| M6 | menor, `setSessionLocked` aceita `locked` não booleano (`'x'`) e grava no estado. Só ocorre com chamada fora do tipo; validar com `typeof locked === 'boolean'` (`INVALID_INPUT`). | Resolvido: `locked` não booleano = `INVALID_INPUT` (verificado) |
| M7 | menor, rastreabilidade honesta: conferida (RN-25a/27a/28a). `RN-05a` aparece no título só no que foi feito (sobre fixo); RN-05b (sessão sobre sessão, confirmação e "conflito") e RN-06/RN-07 não existem aqui e estão declarados como de T-040/interface; garantir que T-040 e o backlog os citem. | — |
| M8 | menor, contagem de ajustes por operação (D-25/RN-28): mover, duração, remover, adicionar = 1; travar, destravar, propor de novo = 0; `NO_CHANGE` (mesmo dia e horário, mesma duração) não conta e não muda estado; limite 10.000 validado antes de aplicar. Conforme. Falta teste de `LIMIT_REACHED` exatamente em 9.999 -> 10.000 para o `add` (mover foi coberto aqui). | Resolvido segundo o coordenador (teste do `add`); não reexecutado caso a caso |

## Parecer sobre as dúvidas de negócio do relatório (delegadas pelo usuário)
1. Mover/duração/adicionar travam: manter (RN-25 literal). 2. Travada recusar o gesto da pessoa: mudar (G1). 3. `ONLY_ARRANGEMENT` lançado: manter (M3). 4. Pular candidata que perde sessões: manter com aviso honesto (M2). 5. Salto de semente até s+10: manter (RN-27). 6. Sobra não travada fixada e `LIMIT_REACHED` acima de 7: manter e explicar na tela (M5). 7. Contexto por porta e estado em memória até T-029/T-030: manter (sem persistência é o escopo). 8. Validação mínima aqui e conflitos/avisos (RN-05b, RN-06, RN-07) em T-040/interface: manter, citando em T-040 (M7). Estas oito são as que identifiquei no código e no prompt; o relatório do agente não estava na pasta.

## Tabela de resolução
| Grave | Estado |
|---|---|
| G1 | Resolvido (reavaliado) |

Resumo: núcleo sólido (travadas, determinismo, desfazer em pilha e contagem corretos em milhares de casos aleatórios, sem exceções); reprovado só pelo G1, correção pequena. Nada foi editado no repositório além deste arquivo, sem commit.

## Reavaliação (após a correção de G1)
- Casos próprios refeitos, todos passando: mover a mesma sessão 2 vezes sem destravar = 2 ajustes e a sessão segue travada; duração de travada aceita e segue travada; remover travada conta 1 e o inverso restaura estado idêntico, ainda travada; `setSessionLocked(1, 'x')` = `INVALID_INPUT`; limite 10.000 igual; 1485 casos de travada imóvel em `propose` e 20.000 em `reproposeWeek` sem violação nem exceção; 200 sequências aleatórias de 25 operações com desfazer em pilha voltam ao estado exato.
- `SESSION_LOCKED` não existe mais em `src`, `tests` nem docs, exceto um comentário que diz "sem `SESSION_LOCKED`" e o texto de D-77.
- `npm run typecheck`, `npm run build`, `npm run check:static` (layers, sinks, icons, trace OK): exit 0. `npm run test:unit`: 31 arquivos, 1202 testes passando.
- M1, M3, M4, M5 e M7 seguem como recomendações sem bloqueio.
