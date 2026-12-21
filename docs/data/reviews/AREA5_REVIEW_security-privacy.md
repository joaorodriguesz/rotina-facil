# Revisão da Área 5 (Banco e APIs) — security-privacy

> Revisor: `security-privacy` · 2026-12-20 · Rodada 1 · Documentos: `docs/data/DATA_MODEL.md`, `docs/api/API_CONTRACTS.md`
> Referências lidas: `docs/architecture/ARCHITECTURE.md` (seções 8 e 9), `docs/readiness/AREA_HANDOFF.md`, `docs/readiness/USER_DECISIONS.md`, RN-05/11/24/26/28/52/62/66/73 (`BUSINESS_RULES.md`). Nada foi editado nos documentos. Não é parecer jurídico.

## Checklist

| Item | Resultado |
|---|---|
| Consistência com a arquitetura e RN/RF | Parcial: campos derivados do handoff batem com as RN, mas ver G1, G3, M1, M2 |
| Integridade e limites | Lacunas: G1, G2, G3, M5..M9 |
| Validação da importação (lista de permissão, `__proto__`, enumerações, limites) | Estrutura boa; domínio de vários campos indefinido: G4, M3, M4, M10 |
| Dados pessoais e apagar tudo | Lacunas: G5, M11, M12 |
| Ida e volta | Risco por G1 e M13 |
| Erros tipados | Códigos faltando e mensagens com texto do arquivo: M14, M15 |
| Nada inventado (sem API HTTP) | OK: nenhum endpoint, OpenAPI, autenticação ou webhook criado |

## Problemas graves

**G1. As invariantes da importação (I-05) rejeitariam um backup legítimo.** DATA_MODEL regra 6 manda aplicar "I-01..I-11" aos dados, e I-05 diz "sessão não sobrepõe fixo" e "sessão-sessão só com `manual`". Mas RN-62 mantém sessões sobrepostas ao fixo editado, marcadas `needsReadjust`. RN-05 permite fixo sobre fixo com aviso e sessão sobre sessão manual com confirmação. RN-11 permite mais de uma sessão por dia por atividade se `manual`. Resultado: um arquivo exportado pelo próprio app pode falhar na importação (ou o decodificador I-11 marcar o registro como `INCONSISTENT_RECORD`), e a ida e volta (RN-71) quebra. Separar "invariantes de dados" (aplicadas na leitura e importação) de "regras de operação" (aplicadas na gravação). Exigir fixture com `needsReadjust` e sobreposições permitidas no `export-max.json`.

**G2. Tipo padrão ("Outros") sem invariante nem definição inequívoca de `isDefault`.** Os exemplos marcam `isDefault: true` em "Trabalho" e em "Treino", e I-02/I-06 não exigem que exista exatamente um tipo não removível. Se `isDefault` significa "tipo inicial", o campo que protege "Outros" (RN-42) não existe. Se significa "Outros", os exemplos estão errados. Uma importação sem "Outros" (ou com vários) deixa o app sem o tipo de destino da reatribuição (I-02). Definir o campo, exigir exatamente um tipo padrão na validação, e corrigir os exemplos.

**G3. Referência `typeId` em `weeks[].fixedCopy` não coberta (semana congelada).** I-02 lista `fixed, activities, tasks, subroutine_items, reminders`, mas não `fixedCopy`. A regra de remover tipo "reatribuindo na mesma transação" não diz o que fazer com as cópias de semanas passadas, que RN-65 manda congelar. Opções: reatribuir também nas cópias (descongela) ou guardar o `typeId` e aceitar referência a tipo removido (exige regra em I-04 e na validação: `DANGLING_REF` não se aplica a `fixedCopy`). Hoje as duas leituras são possíveis: ou o app deixa referências soltas, ou a importação rejeita arquivos que o app gerou. Decidir e documentar. O mesmo vale para o limite de 30 itens ao reatribuir checklists (a reatribuição pode estourar RN-77).

**G4. Lista de permissão incompleta: campos sem domínio definido.** A regra "conjunto exato de chaves" só protege quando cada valor tem faixa ou enumeração. Faltam:
- `kv/usage`: o "conjunto fechado" de contadores não está listado. O exemplo traz `"usage": {}` e `"settings": {}` (também no esqueleto da ARCHITECTURE), o que contradiz "chave faltante = `MISSING_KEY`".
- `reason` das sessões (RN-24): "lista fechada" ainda sem lista, e fora da regra 5 de enumerações.
- `settings`: faixas de `activeStart < activeEnd`, `exportReminderDays` (limite superior), `minGap`, `reminders` (typeId único e existente, no máx. um por tipo, RN-81).
- `weeks.seed`, `adjustments`, `adjustmentsAtAcceptance`: limite superior (`isSafeInteger` não basta).
- `exportedAt` (formato ISO 8601 com deslocamento) e `appVersion` (comprimento e caracteres); ambos aparecem na tela 16 e entram em texto do resumo.
- `windows[]`, `suppressed[]`, `fixedCopy[]`: máximo de itens e sobreposição de janelas.
- Faixa plausível para datas (`weekStart`, `date`) e carimbos (`createdAt <= updatedAt`, limite superior).
Sem isso o validador será definido "na construção" pelo implementador, que é o ponto que a lista de permissão quer evitar. Fechar antes do gate.

**G5. A cópia de segurança retém dado que a pessoa apagou, sem aviso.** `rf-rotinafacil-backup` duplica todos os dados e só é refeita em migração ou importação. Itens removidos, tarefas concluídas expiradas (RN-53, 90 dias) e tipos apagados continuam lá "até a próxima migração" (no MVP v1, possivelmente para sempre), e só "apagar tudo" os remove. Isso contradiz o prazo de retenção declarado e a expectativa de quem remove um dado. Mitigar: (a) apagar a cópia logo após migração ou importação bem-sucedida e confirmada (a proteção real é o arquivo exportado), ou (b) declarar a retenção na tela 24 e em "Meu uso", e criar ação "limpar cópia". Registrar decisão da pessoa. O despejo bruto da tela de recuperação (`rotinafacil-raw`, ARCHITECTURE seção 8) também não está especificado no DATA_MODEL: dizer que é texto claro, que não passa pelos decodificadores e que não é importável.

## Problemas menores

- **M1.** O DATA_MODEL diz "revisado por `security-privacy`" e "8 stores + 4 chaves kv": a contagem mistura entidades embutidas com stores (são 6 stores de objetos + 4 kv). Corrigir contagem e só marcar "revisado" após esta rodada.
- **M2.** Campos acrescentados às RN (`pairId`, `adjustments`, `needsReadjust`, `reason`, `position` de tarefa) estão no DATA_MODEL, mas não na tabela da ARCHITECTURE seção 8 (que "vale em divergência"). Registrar o alinhamento da ARCHITECTURE como pendência explícita, como diz o handoff. `pairId` não tem contador em `meta.counters`: definir origem do valor (par de fixos) e validar que cada `pairId` ocorre em exatamente duas regras ligadas.
- **M3.** Limite de texto: "caracteres" sem unidade (unidades UTF-16, pontos de código ou grafemas). Definir, e se há `trim`. Unicidade de nome de tipo "sem diferenciar caixa" sem definir dobra de caixa nem normalização Unicode (NFC), que deve ser igual na UI e na importação.
- **M4.** Caracteres de controle e direção são rejeitados na importação. Garantir que a mesma regra vale na entrada (formulário, voz, colagem) com mensagem ou remoção definida, para que nada que o app grave seja recusado ao reimportar. Incluir também U+200E/U+200F, U+2028/U+2029 na decisão.
- **M5.** Limite de 1000 tarefas "ativas": o arquivo também traz concluídas (até 90 dias). Dizer se o limite da importação vale para ativas ou para o total, e o teto das concluídas.
- **M6.** Sessões: IDs "únicos entre todas as semanas" (I-09) mas `fixedCopy.id` repete entre semanas por definição. Escrever que `DUPLICATE_ID` é por escopo (entidade global, ou dentro da semana para `fixedCopy`). `fixedCopy.id <= counters.fixed`.
- **M7.** Invariantes de consistência faltando: `done=false` implica `doneAt=null`; `accepted` não nulo implica `adjustmentsAtAcceptance` não nulo (I-10 só cobre uma direção); `windowStrict=true` exige `window`; `position` de tarefas sem horário única por dia; `start` + `minutes` <= 1440 em tarefas.
- **M8.** Reatribuição ao remover tipo e remoção de semanas: RN-73 manda "oferecer exportar ou remover" ao chegar em 156 semanas, mas nenhum caso de uso de remover semana antiga é citado; sem ele `LIMIT_REACHED` é um beco sem saída.
- **M9.** `ImportSummary` não diz se carrega o estado já validado. Definir que `confirmImport` usa o objeto validado imutável (não relê o arquivo) e confere de novo que a aba ainda é escritora e a versão do banco não mudou.
- **M10.** Ordem da validação: o passo 7 (`schemaVersion`) vem depois do conjunto exato de chaves (passos 3 a 6). Para versão futura menor que a atual, o formato antigo falharia com `UNKNOWN_KEY` antes de migrar. Reordenar: formato e versão, depois migrar em memória, depois validar com o esquema atual. Ajustar assinaturas de C-4 (`migrateBackup(b: Backup)` recebe dado ainda não validado). Dicionários como `usage` devem ser construídos sem protótipo (`Object.create(null)` ou `Map`) e lidos com `Object.hasOwn`.
- **M11.** Dados pessoais: a tabela diz "possivelmente saúde ou trabalho" mas não há linha de finalidade e base legal (LGPD), nem a nota de que o uso é pessoal, no próprio aparelho, sem operador. Registrar em `LGPD_COMPLIANCE_ASSESSMENT.md` (a produzir pela área de segurança), com a ressalva de que a aplicabilidade da LGPD ao uso pessoal exige parecer jurídico. A coluna "Dados pessoais?" marca `settings` e `meta` como "Não", mas `reminders[].typeId` e os contadores revelam estrutura da rotina; tratar o arquivo inteiro como pessoal.
- **M12.** "Apagar tudo": a ordem apaga primeiro o banco principal e depois a cópia. Se a cópia ficar `blocked`, o estado é parcial. Dizer que a mensagem deve informar o que já foi apagado, que repetir é seguro, e que o app não reabre o banco principal até concluir. Também após importar, `kv/device.reminderState` referencia IDs antigos e deve ser zerado.
- **M13.** Ida e volta: especificar números (inteiros sem notação científica, sem `-0`), escape de JSON e que a serialização não normaliza Unicode. O teste byte a byte deve incluir texto com acentos, emoji e aspas.
- **M14.** Erros: faltam códigos de `ImportError` para I-05, I-06 (nome repetido), I-08 (`position`), I-10, `weekStart` que não é segunda-feira, e sobreposição/limites de `windows`. Sem código, o implementador inventa ou usa `OUT_OF_RANGE`. `DataError.CONSTRAINT` agrega quatro causas distintas; separar (`DUPLICATE_NAME`, `DEFAULT_TYPE_PROTECTED`, `TYPE_IN_USE`, `DUPLICATE_ID`). `validate` devolve `ImportError[]` mas `migrateBackup` devolve um só. `LIMIT_REACHED` (gravação) x `LIMIT_EXCEEDED` (importação) são bons, mas documentar a diferença.
- **M15.** `ImportError.path` e mensagens podem refletir chaves e valores do arquivo (atacante controla). Regra: mensagem vem de tabela por código; `path` é só exibido como texto, truncado e escapado; no máx. N erros devolvidos (ex.: 20), com parada antecipada. `deleteAll(confirm: true)` é só conferência de tipo, não autorização: o controle real é a aba escritora e a confirmação da tela 24; dizer isso para não parecer controle de segurança.

## Pontos conferidos sem problema
- Não há API HTTP, autenticação, paginação, OpenAPI nem webhook inventados (D-04, D-05).
- `__proto__`, `constructor`, `prototype` em qualquer nível; profundidade 8 sem recursão; objetos reconstruídos campo a campo; enumerações para `colorId`/`iconId`/`priority`/`noticeText`; tudo ou nada com cópia antes de substituir; `kv/device` fora do arquivo (D-45); tamanho conferido antes de ler.
- "Apagar tudo" com verificação (`oldVersion === 0`), tratamento de `blocked` e sem afirmar o que não conseguiu; aviso de que arquivos baixados e permissões ficam.
- Limites de RN-73/D-28 batem com o DATA_MODEL; limites de texto novos estão marcados como proposta (D-48 pendente).

## Tabela de graves

| ID | Status | Resumo |
|---|---|---|
| G1 | Resolvido | Invariantes separadas em Dura / Operação / Aviso (DATA_MODEL I-05, I-05b, I-05c): sobreposição (RN-62, RN-05, RN-11, RN-51) vira `ImportWarning` e nunca rejeita; `needsReadjust` importado como está; fixture `export-max.json` com sobreposições e `needsReadjust` exigida; I-11 não trata sobreposição como inconsistência |
| G2 | Resolvido | `isDefault` = o tipo protegido "Outros"; nova I-12 (exatamente um, `DEFAULT_TYPE_INVALID`); exemplos e arquivo de exemplo corrigidos (Trabalho e Treino `false`, Outros `true`) |
| G3 | Resolvido, com decisão pendente | I-02 inclui `fixedCopy.typeId`; seção "Remover tipo": reatribui também nas cópias congeladas (só o rótulo; dias, horários e métricas intactos) e recusa com `LIMIT_REACHED` se o destino passar de 30 itens, sem descartar nada. Interpretação de RN-42 x RN-65 registrada como D-49 (pendente) |
| G4 | Resolvido | Seção "Domínio dos campos": `usage` (2 chaves), `reason` (5 códigos), `settings`, `seed`, `adjustments*`, `exportedAt`, `appVersion`, `windows[]`, `suppressed`, `fixedCopy`, datas e carimbos com faixas; exemplos `{}` removidos (também na ARCHITECTURE). Valores são proposta até o gate; limites de texto seguem D-48 pendente |
| G5 | Resolvido, com decisão pendente | Cópia temporária: apagada após migração/importação bem-sucedida e verificada, fica só após falha com "Descartar cópia" e aviso em Meu uso e tela 24 (D-50 pendente); despejo `rotinafacil-raw` especificado (texto claro, sem decodificadores, não importável, `BAD_FORMAT`); ARCHITECTURE seção 8 alinhada |

### Menores (M1..M15) tratados na mesma rodada
M1 contagem e status; M2 campos na ARCHITECTURE e regra de `pairId` (I-13, I-14); M3/M4 unidade, NFC, `trim`, caracteres proibidos e `sanitizeText` na entrada; M5 tarefas ativas x concluídas; M6 escopo de `DUPLICATE_ID`; M7 invariantes I-10, I-13, I-08; M8 caso de uso de remover semanas antigas; M9 `ImportSummary` imutável com `basedOnDbVersion`; M10 ordem da validação e assinaturas de C-4; M11 nota de uso pessoal e referência a `LGPD_COMPLIANCE_ASSESSMENT.md` (a produzir pela segurança); M12 apagar tudo parcial e `reminderState` zerado; M13 números, escape e Unicode; M14 novos códigos e `DataError` separado; M15 mensagens por tabela, `path` truncado, máx. 20 erros, `deleteAll(true)` só conferência de tipo.
