Veredito: aprovado

# T-017 — Revisão de segurança e privacidade (security-privacy)

> Revisor: `security-privacy` (não é o dono; dono: `engineering`). Branch `task/t-017-camada-de-dados-minima-db-ts-result-data`, 3 commits sobre `main` (`git diff main...HEAD`: 27 arquivos, +1970/-8). Data: 2026-12-21. Nada foi editado no produto e nada foi commitado; os ataques abaixo rodaram em arquivo temporário fora do repositório.
> 1ª rodada: reprovado por G1. 2ª rodada (commits 8b8efae, a413123, 745a2cc): G1 e M2 corrigidos e reverificados; **aprovado**. Menores restantes não bloqueiam.
> Reverificação: marcador `SEGREDO-`+100000 caracteres como chave em `weeks`, `types`, `tasks` e `fixed` (string, fração, inteiro enorme), por `getAll`, `get` e `put`: erros de 367 a 558 caracteres, sem o marcador. `days: new Array(3)` agora dá `WRONG_TYPE`. `typecheck` ok; `test:unit` 278/278; `check:static` OK; `build` OK. Docs: `rf-` e `persistence/exchange` alinhados (D-67, D-68 pendentes da pessoa); sobra `exchange/` listado sob `domain` na árvore de ARCHITECTURE (linha 61), a conferir.

## O que foi verificado e como

**Comandos (saída real, `npm ci --ignore-scripts` antes):**
| Comando | Resultado |
|---|---|
| `npm ci --ignore-scripts` | added 55 packages; 0 vulnerabilities |
| `npm audit` | found 0 vulnerabilities |
| `npm run typecheck` | sem erros |
| `npm run build` | `tsc --noEmit` ok; "CSP injetada em dist\index.html" |
| `npm run test:unit` | 14 arquivos, 277 testes, todos passam |
| `npm run test:unit-node` | 19 testes, 19 passam, 0 falham |
| `npm run check:static` | check-layers OK (33 arquivos, 0 violações); check-sinks OK; check-icons OK; check-trace OK (RN na fonte 61; 43 pendentes, aviso esperado) |
| `npm run check:static:selftest` | OK (76 verificações em 17 regras) |
| `npm run check:ux` | ok: 24 frases |
| `npm run test:coverage` | statements 95,36%; branches 92,09%; funções 94,15%; linhas 97,98% (db.ts 97,24% linhas; decoders 98,03%) |

**Critério de T-017 contra o código:**
- **Transação única com abort:** `runTransaction` aborta em `Result` de falha, em exceção e em falha de requisição. Confirmado por ataque: `create` seguido de `throw` e `create` cujo `build` lança deixam o contador intocado (era 4, continua 4); três `create` concorrentes deram IDs 2, 3, 4 (crescentes, sem repetição). Os testes `RN-75a` cobrem exceção, `Result` de falha na 2ª gravação (desfaz a 1ª) e contador. Ressalva em M3.
- **IDs:** contador em `kv/meta` gravado na mesma transação; `put` com ID acima do contador é `INVALID_RECORD` (I-09); contador esgotado dá `LIMIT_REACHED` sem gravar.
- **Decodificadores (ataques):**
  - `__proto__` como chave própria (via `JSON.parse`): `UNKNOWN_KEY`, nenhum objeto contaminado (a saída é objeto novo, campo a campo).
  - Objeto com `Object.create(null)`: aceito de propósito (é válido).
  - Chave extra, `NaN`, `Infinity`, `String` objeto, `Proxy` vazio: rejeitados com código e caminho.
  - Título de 5 milhões de caracteres: `OUT_OF_RANGE` rápido. Lista de 1 milhão de sessões: `OUT_OF_RANGE` pelo tamanho antes de percorrer.
  - Datas `1999-12-31`, `2101-01-01`, `2026-02-30`: `INVALID_DATE`. Carimbo acima de 2100: `OUT_OF_RANGE`.
  - Sessão com ID repetido na semana: `DUPLICATE_ID`. Sobreposição de sessão sobre fixo continua legítima (I-05c).
  - **Falha:** vazamento da chave do registro (G1). Lacuna menor: arrays esparsos (M2).
- **`INCONSISTENT_RECORD` não apaga nada:** `get`/`getAll` só leem; os testes conferem que o registro continua no banco. Confirmado também por ataque.
- **Relógio injetável:** `Clock`, `systemClock`, `createFakeClock` em `platform`; persistência e domínio não leem hora (`Date`/`Math.random` ausentes). Testado.
- **`Result` movido:** `domain/result.ts`; `intervals.ts` e `overnight.ts` importam de lá; `domain/index.ts` reexporta; `typecheck`, testes e `check:layers` passam.
- **Camadas:** `check-layers` OK; `persistence` importa só `domain`, `platform` só tipos de `domain`.
- **BroadcastChannel:** `parseChannelMessage` exige objeto simples, só a chave `type`, valor da lista fechada de 3; qualquer outra coisa vira `null` e é ignorada sem lançar nem registrar conteúdo. As ações possíveis são só `closeConnection` e `showReload`; não existe tipo que apague ou importe. O escritor único (Web Locks, RN-75) não foi feito e isso está dito no README e no CHANGELOG.
- **Dependência:** `package.json` ganhou só `"fake-indexeddb": "6.2.9"` (exata); o lock ganhou só a entrada dele (Apache-2.0, `engines.node >=18`, sem `dependencies`, sem `hasInstallScript`, sem script `install`). Pacote instalado confirma versão 6.2.9. `npm audit`: 0.
- **Citações de RN:** os testes novos citam `RN-75a` (não `RN-75`); `RN-75` segue em `docs/quality/trace-pending.json`; o commit `cb8d084` removeu a citação de RN-20. Nenhuma citação falsa encontrada.
- **Dados pessoais:** só fixtures fictícias (`data-fixtures.ts`); nenhum secret, nenhum dado real; erros carregam códigos e caminhos (exceto G1).
- **Escopo declarado e ausente (aceito):** I-02/I-03 (referência entre stores), I-06, I-07, I-08, I-12, `settings`/`usage`/`device` (T-018), migração, cópia, escritor único e importação ficam para tarefas posteriores, conforme CHANGELOG. O critério de T-017 pede os testes "I-01..I-11"; os que dependem de outros stores ou de repositórios estão explicitamente fora e não são afirmados como feitos.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: `INCONSISTENT_RECORD` (e `INVALID_RECORD`) devolve em `error.key` o valor cru da chave do registro lido, sem checar tipo nem tamanho (`rawKey` em `getAll`, `db.ts` ~214 e 224; `get` repete a chave passada). Ataque: registro em `weeks` com `weekStart = 'SEGREDO-' + 'y'.repeat(100000)` gerou um `DataError` de 100.566 caracteres contendo o texto. Contradiz o próprio contrato (`data-error.ts`: "nunca conteúdo"; SEC-07; I-11) e permite que um valor corrompido ou hostil de dado pessoal e de tamanho livre chegue a tela, log ou relatório. Correção sugerida: só incluir `key` se for inteiro seguro positivo ou string no formato `^\d{4}-\d{2}-\d{2}$` (e só no store `weeks`); caso contrário omitir. Teste: registro com chave string longa e com texto marcador, afirmando que o `JSON.stringify(error)` não contém o marcador e é curto. | Resolvido (8b8efae, a413123): `safeKey` só deixa passar inteiro seguro ou data real de 10 caracteres; reverificado pelo ataque original e variações (ver topo) |
| M1 | menor: o teste de varredura de `storage-keys` é contornável. Por ataque: `'rf' + '-channel'`, `const n = 'x'; new BroadcastChannel(n)`, `indexedDB['open'](...)`, `window.localStorage['x']`, `localStorage.setItem(k, v)` e `indexedDB.open (\n 'x')` (quebra de linha após o parêntese) passam sem alerta. Sugestão: o controle forte é proibir o uso direto dessas APIs fora de `persistence`/`platform` em `check-sinks` e exigir que o 1º argumento seja membro de `STORAGE_KEYS`; manter o teste como rede de segurança e registrar o limite (a varredura é lexical, não prova ausência). | — |
| M2 | menor (RESOLVIDO e reverificado): arrays esparsos passam no decodificador. `decodeFixedItem({... days: new Array(3)})` devolve `ok` com `days: []` (viola 1..7); `readEach`/`readWindows` encolhem em silêncio por usar `forEach`. Não vem de JSON (T-055) e é improvável no IndexedDB, mas é descarte silencioso. Sugestão: comparar `out.length` com `list.length` ou iterar por índice. | — |
| M3 | menor: `Tx.create` incrementa o contador e depois falha no `put`; se o caso de uso engolir o `Result` de falha e devolver `ok`, a transação confirma com o contador avançado e sem registro (ataque: contador foi a 1 com `name: ''`). Não perde dado nem reutiliza ID (só deixa lacuna), mas viola "falha = nada muda" por desenho do chamador. Sugestão: `Tx` lembrar que um método falhou e `runTransaction` abortar mesmo se `fn` devolver `ok`; ou documentar no README. | — |
| M4 | menor: I-09 "ID de sessão global entre semanas" só é checado na leitura (`getAll`), não na gravação (`put` de uma semana com ID de sessão já usado em outra é aceito). Cabe ao repositório de semanas (T-029 e seguintes); registrar como pendência da tarefa que o criar. | — |
| M5 | menor: qualquer página da origem pode postar `close-connection` em loop (negação de serviço leve, nada destrutivo). O receptor (T-044) deve ser idempotente, sem recarregar sozinho e sem perder edição não salva (NFR-19). Registrar no critério da tarefa que ligar o canal. | — |
| M6 | menor: a nota de `storage-keys.ts` e do README sobre `rf.` x `rf-` está correta e honesta, mas deixa a divergência aberta; ver parecer 1 (alinhar os documentos, não o código). | — |

## Parecer sobre as 3 dúvidas do relatório do agente

1. **`rf.` (Web Storage) x `rf-` (backlog).** Recomendo **`rf-` para tudo**. Motivos: SEC-07 (o requisito normativo, com teste exigido) e o critério de T-017 dizem `rf-` para "bancos, caches, canal, lock e chaves"; uma regra única simplifica o teste de varredura (uma expressão só) e a limpeza de "apagar tudo" (`rf-*` serve a Cache Storage e a Web Storage). Nenhuma chave de Web Storage existe ainda, então o custo é zero. Ação: `engineering` altera `NAME_PREFIX`/`WEB_STORAGE_KEY_PREFIX` e `architecture` ajusta ARCHITECTURE seção 8 (linha 148) e DATA_MODEL (linha 145, "limpa chaves `rf.*`" vira `rf-*`) e a seção 13. Decisão de documento da Factory/produto; não bloqueia esta tarefa.
2. **Onde fica o validador de T-055.** A solução mais simples que respeita as camadas: **o validador de arquivo de importação mora em `src/persistence/` (ex.: `src/persistence/exchange/validate.ts`) e chama os decodificadores direto**; `app` orquestra. `domain` continua sem importar `persistence`, e nada é movido. Os decodificadores só dependem de `domain`, então uma alternativa (mover `decoders/` para `domain/`) funcionaria, mas contradiz o texto de T-017 ("`persistence/decoders` é o dono da leitura") e mexe em código já testado sem ganho. Ação: ajustar ARCHITECTURE e T-055 para "`persistence/exchange`" em vez de "`domain/exchange`"; se houver regras puras de arquivo (tamanho, versão de esquema), elas podem ficar em `domain` como funções sem I/O.
3. **D-48 (limites de texto).** Os decodificadores já impõem as **propostas** (título 1..80, nome de tipo 1..30), lidas de `limits.ts`. Isso é aceitável para esta tarefa, com uma condição: D-48 precisa ser decidida **antes de T-019** (primeira gravação real de nomes e títulos). Risco assimétrico: **aumentar** o limite depois é seguro; **diminuir** faria registros já gravados virarem `INCONSISTENT_RECORD` na leitura (nada é apagado, mas ficam inacessíveis). Recomendo a pessoa confirmar 80/30 ou escolher valores e, se um dia reduzir, tratar como migração (T-059), não como mudança de constante.

## Tabela de resolução

| Item | Dono | Estado |
|---|---|---|
| G1 | engineering | Resolvido e reverificado (2ª rodada) |
| M1..M6 | engineering / architecture | Opcionais; M1 e M3 recomendados antes de T-019 |
| Parecer 1 (`rf-`) | architecture + engineering | Proposta para a pessoa/arquitetura confirmar; documentos a alinhar |
| Parecer 2 (validador T-055) | architecture | Registrar `persistence/exchange` em ARCHITECTURE e T-055 |
| Parecer 3 (D-48) | business-product / pessoa | Decidir antes de T-019 |

## Veredito
**Aprovado na 2ª rodada (G1 resolvido; a 1ª rodada foi reprovada só por ele).** O resto do critério de T-017 está cumprido com evidência: transação única com abort (inclusive contador), IDs crescentes, decodificadores defensivos sem apagar nada, `storage-keys` como fonte única (com a ressalva de M1), canal com lista fechada e só ação não destrutiva, relógio injetável, `Result` em `domain`, camadas íntegras, dependência nova só `fake-indexeddb` 6.2.9 exata (Apache-2.0, sem scripts, 0 vulnerabilidades) e nenhuma citação falsa de RN. Corrigido G1 (correção pequena e localizada), a revisão passa a `Veredito: aprovado` sem outra rodada completa.
