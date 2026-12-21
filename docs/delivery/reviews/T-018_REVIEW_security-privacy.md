# Revisão T-018 — security-privacy

Veredito: aprovado

Revisor: security-privacy (não é o dono, `engineering`). Branch `task/t-018-configuracoes-e-contadores-de-uso-persis`, `git diff main...HEAD` (15 arquivos). Data: 2026-12-21.

## O que foi verificado
- Critério de T-018, DATA_MODEL (kv/settings, kv/usage, "Domínio dos campos", I-02, I-13), RN-06, RN-07, RN-08, RN-35, RN-70, RN-81, D-47, SEC-07 e SEC-30.
- Esquema de settings: `decodeSettings` usa `readObject` com lista de permissão (chave a mais = `UNKNOWN_KEY`, faltante = `MISSING_KEY`, objeto não simples = `WRONG_TYPE`). Contém as 7 chaves do DATA_MODEL, cada uma com a faixa certa: `weekStartDay` 0..6, `activeStart < activeEnd` na grade, `minGap` 0/15/30, `exportReminderDays` 1..365, `noticeText` generic/withTypeName, `reminders` 0..10 com `typeId` único, `intervalMin` 15/30/45/60 e ordenação por `typeId`. O decodificador devolve objeto novo, sem spread do valor lido. `__proto__` como chave própria cai em `Object.keys` e vira `UNKNOWN_KEY` (também via `updateSettings`, onde o spread cria chave própria). Não há teste dedicado a `__proto__`, ver M1.
- Padrões válidos sem RF-21: 06:00-22:00, intervalo 0, semana na segunda (0), 14 dias, aviso genérico, nenhum lembrete. O teste mostra que passam no próprio decodificador e que ler não grava.
- `kv/usage`: exatamente `phrasesTotal` e `phrasesUnderstood`, 0..1.000.000.000, entendidas <= total (I-13), objeto vazio inválido. `recordPhrase` lê e grava na mesma transação, recusa com `LIMIT_REACHED` no limite sem mudar nada, e o teste com `Promise.all` não perde incremento. O teste de RN-70a espia fetch, sendBeacon, XHR e WebSocket. O código não importa nenhuma API de rede (conferido no diff). Não há texto de frase no registro (SEC-30).
- Transação única por operação: `saveSettings`, `updateSettings`, `setReminder`, `clearReminder` e `recordPhrase` fazem leitura e gravação num único `runTransaction`. Há testes de reversão em falha e em exceção (I-01). Dado corrompido no banco vira `INCONSISTENT_RECORD`, não é sobrescrito nem "consertado" (testado com `rawGet`).
- DANGLING_REF: `putSettings` confere cada `reminders[i].typeId` em `types` na mesma transação (`getKey`) e devolve `INVALID_RECORD` com `DANGLING_REF` e o caminho. Isso é testado (`typeId: 5` sem tipo). Os repositórios incluem `types` nos stores da transação.
- Vazamento: os problemas só carregam código e caminho. O teste de corrompido usa um marcador de 15 caracteres (`segredo-pessoal`) e prova que não vaza e que o registro fica intacto. `safeKey` é de T-017 (`db.ts`); `INVALID_RECORD` e `INCONSISTENT_RECORD` usam chave fixa (`KV_KEY`), então não há chave controlada por quem grava. Ver M2 e M3.
- Citações de RN: os títulos de teste usam sufixo `a` (`RN-06a`, `RN-07a`, `RN-08a`, `RN-35a`, `RN-70a`, `RN-81a`, `RN-75a`). `trace-pending.json` está inalterado (RN-06, RN-07, etc. continuam pendentes) e `check:trace` passa com "com teste: 6; pendentes: 43". Nenhuma RN foi baixada indevidamente.
- Dados pessoais: nenhuma dependência nova (`npm audit` com 0 vulnerabilidades). Nenhum secret, log ou rede. `settings` e `usage` seguem tratados como dado pessoal, só no aparelho (RN-70).

## Comandos executados (saída real, em `C:\dev\products\rotina-facil`)
| Comando | Resultado |
|---|---|
| `npm ci --ignore-scripts` | concluiu; `found 0 vulnerabilities` |
| `npm audit` | `found 0 vulnerabilities` |
| `npm run typecheck` | `tsc --noEmit` sem erros |
| `npm run build` | `build: CSP injetada em dist\index.html` |
| `npm run test:unit` | 15 arquivos, 310 testes, todos passaram |
| `npm run check:static` | check-sinks OK (38 arquivos, 0 violações); check-icons OK (39, 0); check-trace OK (RN na fonte 61; confirmadas 49; com teste 6; pendentes 43; aviso esperado da T-088) |
| `npm run check:static:selftest` | OK (76 verificações em 17 regras) |
| `npm run check:ux` | ok: 24 frases encontradas |
| `npm run test:coverage` | Statements 95.8%, Branches 91.61%, Functions 95.23%, Lines 98.28%; `decoders/settings.ts` 95.45/82.69/100/96.36; `repositories` 94.44/87.5/100/100 |

## Decisões pedidas
- **Divergência `kv/usage` (backlog x DATA_MODEL):** o agente acertou ao seguir o DATA_MODEL. O DATA_MODEL é a fonte do esquema e fixa 2 chaves (`phrasesTotal`, `phrasesUnderstood`). Diz que semanas aceitas e ajustes "vêm de `weeks`, não de contador". Isso é coerente com RN-26 (o valor congelado fica em `weeks.adjustmentsAtAcceptance`) e com RN-28. Um contador duplicado em `usage` poderia divergir de `weeks` e quebraria I-13 e o conjunto exato de chaves da exportação. A T-049 ("Meu uso") já lê de `weeks`. **Não é grave**: o critério do backlog é que está desatualizado, não o código. A correção é de texto (M4), com registro da divergência no CHANGELOG, que o agente já fez.
- **Exemplo de exportação sem `weekStartDay` (DATA_MODEL ~linha 196):** **menor, mas com prazo**. O exemplo é marcado como ilustrativo, mas contradiz a regra da linha 172 ("`settings` têm todas as chaves") e o decodificador. Este rejeitaria o exemplo com `MISSING_KEY`. Não afeta o código de T-018. Deve ser corrigido antes de T-054 e T-055 (fixtures `export-v1.json` e `export-max.json` precisam trazer `weekStartDay`), ver M5.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: falta teste dedicado a `__proto__` e a tipos errados (string no lugar de número) em settings e usage. O comportamento está correto por leitura de código (`Object.keys` e `hasOwn`), mas não está travado por teste. Sugestão: `JSON.parse('{"__proto__":{}, ...}')` e um caso de `WRONG_TYPE` em cada campo | — |
| M2 | menor: o teste "nenhum valor vaza" usa `'full'` (curto) e `'20'`, que são fracos. Só o teste do banco corrompido usa um marcador grande (`segredo-pessoal`). Sugestão: marcador grande e único em valores de tipo errado e na lista de lembretes, e conferir que nem `error` nem `issues` o contêm | — |
| M3 | menor: `UNKNOWN_KEY` coloca o nome da chave desconhecida no `path` (comportamento de T-017, já testado em `decoders.test.ts`). Numa importação (T-055) um nome de chave controlado por quem fornece o arquivo chegaria à interface ou a mensagens. Sugestão: T-055 limitar e escapar `path` ao exibir | — |
| M4 | menor: o critério de T-018 no backlog ainda diz "semanas aceitas, ajustes por semana" em `kv/usage`. Ajustar o texto (arquitetura ou planejamento): "`kv/usage` com 2 contadores; semanas e ajustes vêm de `weeks`" | — |
| M5 | menor: o exemplo do DATA_MODEL (~linha 196) omite `weekStartDay` em `settings`. Corrigir no documento (arquitetura) e garantir nas fixtures de T-054/T-055 | — |
| M6 | menor: o teste cita `RN-35a`, mas a regra de marcador entendida/não é a alínea (c) de RN-35 (o código já diz RN-35c). Pela convenção do check de rastreio o sufixo `a` não gera cobertura falsa, mas a citação fica imprecisa. Sugestão: `RN-35c` no título ou manter `a` por padrão do projeto | — |
| M7 | menor: `getSettings` e `getUsage` devolvem a própria constante (`DEFAULT_SETTINGS`, `DEFAULT_USAGE`) quando nada foi gravado, e `reminders` é a mesma lista. Os tipos são `readonly`, mas um consumidor com cast poderia alterar o padrão global. Sugestão: devolver cópia ou `Object.freeze` | — |
| M8 | menor: remover um tipo (T-019) deve também limpar a entrada em `settings.reminders` na mesma transação (DATA_MODEL "Remover tipo", passo 5; I-02). Este repositório já tem `clearReminder`; T-019 deve usar a mesma transação. Registrar como dependência | — |

Nenhum achado grave.
