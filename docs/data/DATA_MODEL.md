# Modelo de dados — RotinaFácil

> Departamentos: `software-architecture` (dono); revisão `security-privacy` rodada 1 (`docs/data/reviews/AREA5_REVIEW_security-privacy.md`) **resolvida aqui, aguardando nova verificação** · Área 5 · 2026-12-20 · Status: **proposta** (o gate e a pessoa aprovam).
> Fonte principal: `docs/architecture/ARCHITECTURE.md` (seções 8 e 9); este documento **detalha, não contradiz**. Em divergência, vale a arquitetura (alinhada nesta rodada, ver seção "Alinhamento com a arquitetura"). Limites vêm de RN-73 e D-28. Valores marcados **proposta** dependem de D-48 (tamanhos de texto), D-49 e D-50 (pendentes da pessoa) ou da confirmação no gate.

## Escopo: não há banco relacional

O produto **não tem backend, servidor nem banco remoto** (D-04, D-05). "Banco" aqui é o **IndexedDB do navegador** (banco `rf-rotinafacil`, versão do esquema = versão do banco, 1 no MVP), mais o arquivo de exportação JSON. Não há SQL, tabelas, Flyway, multi-tenancy nem usuário: o dono dos dados é a pessoa que usa o aparelho. Tudo abaixo é "store" do IndexedDB.

## Diagrama entidade-relacionamento
`docs/data/diagrams/er.drawio` (idêntico a `erd.drawio`; draw.io, XML sem compressão). Setas = referência por `id`; tracejado = embutido no registro da semana.

## Convenções
- **IDs:** inteiros 1..2.147.483.647, crescentes, controlados pelo app. O último ID de cada entidade fica em `kv/meta.counters`, gravado **na mesma transação** da criação. Nunca reutilizado, mesmo após remover (RN-20 usa o ID como ordem de cadastro). `weeks` não tem ID: a chave é `weekStart` (primeiro dia da semana segundo o `weekStartDay` gravado nela). Contadores entram na exportação, logo o ID não repete após importar. **Escopo da unicidade (`DUPLICATE_ID`):** `types`, `fixed`, `activities`, `tasks`, `subroutine_items` e `sessions` (entre **todas** as semanas) são globais; `fixedCopy.id` repete entre semanas por definição (é o ID do fixo de origem) e é único **dentro da semana**.
- **Horários:** minutos do dia, inteiros, múltiplos de 15, 0..1440 (24:00 só como fim). **Datas** (`weekStart`, `date`): texto `AAAA-MM-DD` real, hora local, sem fuso (D-17). **Faixa de anos (G2, T-014):** o calendário próprio aceita 1970..2100; os decodificadores de dados gravados (T-017: importação e leitura do banco) restringem as datas a **2000..2100**, por decisão do revisor. **Carimbos** (`createdAt`, `updatedAt`, `doneAt`, `accepted`): segundos desde 1970 UTC, inteiros entre 946684800 (2000-01-01) e 4102444800 (2100-01-01), dados pelo relógio injetado (o domínio não lê relógio); `createdAt <= updatedAt`.
- **Dias da semana:** 0 (segunda) a 6 (domingo); listas crescentes e sem repetição.
- **Números:** inteiros em notação decimal comum (sem expoente, sem zeros à esquerda, sem fração, sem `-0`).
- **Texto (M3, M4):** unidade de comprimento = **pontos de código Unicode**, contados depois de normalizar para **NFC** e de aparar espaços nas pontas (`trim`). O que é gravado já está em NFC e aparado; a importação **rejeita** texto fora disso (`TEXT_NOT_NORMALIZED`) em vez de corrigir, para a ida e volta não mudar nada. **Comparação sem diferenciar caixa** (nome de tipo): NFC e depois `toLowerCase()` sem localidade, a mesma função na tela e na importação. **Caracteres proibidos** em qualquer texto: controle C0/C1 (U+0000..U+001F, U+007F..U+009F), U+200E, U+200F, U+2028, U+2029, U+202A..U+202E, U+2066..U+2069, U+061C, U+FEFF e surrogate solto (U+D800..U+DFFF sem par; o par de um emoji é válido). Na **entrada** (formulário, voz, colagem) uma única função `sanitizeText` troca quebras de linha e tabulações por um espaço e remove os demais proibidos **antes** de validar; o validador da importação usa a mesma tabela de caracteres. Assim, nada que o app grave é recusado ao reimportar.
- **Enumerações fechadas:** `priority` = `alta|media|baixa`; `colorId`/`iconId` = catálogo de D-34/D-40 (nunca valor livre); `noticeText` = `generic|withTypeName` (D-47); `reason` e `usage`: ver "Domínio dos campos".

## Entidades

| Entidade (store) | Chave / índices | Campos-chave e restrições | Dados pessoais? | Retenção | Módulo dono |
|---|---|---|---|---|---|
| Tipo de rotina (`types`) | `id` | `name` (1..30, único sem diferenciar caixa), `colorId`, `iconId`, `isDefault`, `windows[]` (0..4 janelas `{start,end}`). Máx. 10 (RN-41). **`isDefault` = o tipo protegido "Outros" (RN-42): exatamente um** (I-12); não é "tipo inicial" | Sim (nomes escolhidos pela pessoa) | Até a pessoa apagar | Tipos e subrotina |
| Item fixo (`fixed`) | `id`; índice `typeId` | `title` (1..80), `typeId`, `days[]` (1..7 dias), `start` < `end`, `pairId` opcional (par que cruza a meia-noite, RN-66). Máx. 60 (RN-73) | Sim (compromissos) | Idem | Agenda |
| Atividade (`activities`) | `id`; índice `typeId` | `title` (1..80), `typeId`, `sessions` (1..7), `sessionMinutes` (15..480, múltiplo de 15), `priority`, `window` (opcional) e `windowStrict` (RN-12/13; `true` exige `window`). Total semanal é convertido em sessões ao cadastrar (RN-14). `archived` (opcional, só `true`; ausente = ativa): removida com sessão em semana passada, fica só para dar nome ao histórico, fora das listas e da proposta. Máx. 40 ativas | Sim | Idem | Agenda |
| Semana (`weeks`) | `weekStart` (primeiro dia da semana segundo `weekStartDay`) | `weekStartDay` (0=segunda..6=domingo; início com que a semana foi gravada e que ela mantém, RN-08, RF-21, D-66 pendente), `seed` (0..2.147.483.647), `accepted` (nulo ou carimbo), `adjustments` (0..10.000), `adjustmentsAtAcceptance` (nulo ou 0..10.000, congelado, RN-26), carimbos. Só existe se materializada (RN-65). Máx. 156. Janelas podem se cruzar após trocar o início: o dia é da semana gravada há mais tempo (`createdAt`; empate = início anterior), D-87 | Sim | Semanas passadas congeladas; sem apagar automático (limite avisa, RN-73); a pessoa remove semanas antigas (M8) | Agenda |
| Sessão (embutida em `weeks[].sessions`) | `id` | `activityId`, `day`, `start`, `minutes` (15..480), `locked`, `manual`, `needsReadjust` (RN-62), `reason` (RN-24, enumeração, ver domínio). Máx. 100 por semana | Sim | Com a semana | Agenda |
| Cópia de fixo (embutida em `weeks[].fixedCopy`) | `id` do fixo de origem (único na semana) | Mesmos campos de `fixed`, **incluindo `typeId`** (referência real, I-02); congela dias e horários dos fixos vigentes ao materializar (RN-65). Máx. 60 por semana | Sim | Com a semana | Agenda |
| Supressão (embutida em `weeks[].suppressed`) | `fixedId`+`day` | "Só esta ocorrência" na semana exibida (RN-60/65); `fixedId` aponta para a cópia da semana. Máx. 420 por semana (60 x 7) | Não | Com a semana | Agenda |
| Item de checklist (`subroutine_items`) | `id`; índice `typeId` | `typeId`, `text` (1..80), `position` (1..30, define a ordem, RN-84), `done`. Máx. 30 por tipo (RN-77). Não é por semana (RN-78) | Sim | Até a pessoa apagar | Tipos e subrotina |
| Tarefa do dia (`tasks`) | `id`; índice `date` | `title` (1..80), `date`, `typeId` opcional, `start`+`minutes` ambos presentes ou ambos nulos (RN-51; `start`+`minutes` <= 1440), `position` (ordem das sem horário, RN-52; nulo nas com horário), `done`, `doneAt` (nulo se pendente) | Sim | Concluídas somem após 90 dias, só ao abrir o app e após aviso (RN-53) | Tarefas do dia |
| Configurações (`kv/settings`) | chave fixa | `weekStartDay` (0=segunda..6=domingo, padrão 0; vale só para semanas ainda não gravadas, D-66 pendente), `activeStart`/`activeEnd` (padrão 360/1320), `minGap` (0, 15 ou 30), `exportReminderDays` (padrão 14), `noticeText`, `reminders[]` (`typeId`, `enabled`, `intervalMin`); faixas em "Domínio dos campos" | Sim (a estrutura da rotina aparece) | Entra na exportação | Dados |
| Uso (`kv/usage`) | chave fixa | Conjunto fechado de 2 contadores (ver domínio). Sem texto de frase | Sim (tratar como pessoal) | Entra na exportação | Dados |
| Contadores de ID (`kv/meta`) | chave fixa | `counters`: último ID por `type`, `fixed`, `activity`, `session`, `task`, `subroutineItem` | Sim (tratar como pessoal) | Entra na exportação | Dados |
| Estado do aparelho (`kv/device`) | chave fixa | `lastExportAt`, `exportSnoozedAt` (quando a pessoa tocou em "Depois" no lembrete de exportar), `voiceConsent`, `persistResult`, `cleanup` (`at`, `doneUpTo`: aviso de limpeza de tarefas concluídas, RN-53) | Não | **Fora da exportação**; apagado em "apagar tudo" | Dados |
| Marcas dos lembretes (`kv/reminders`) | chave fixa | Uma marca por tipo: `typeId`, `blockKey`, `slot`, `firedAt`, `intervalMin`, `endsAt` e `dismissed` opcional; podada quando o bloco termina. Separada de `kv/device` para a versão anterior do app continuar lendo aquele registro | Sim (tratar como pessoal) | Fora da exportação; apagada ao importar e em "apagar tudo" | Lembretes |
| Cópia de segurança (banco `rf-rotinafacil-backup`) | registro único | `{ fromVersion, targetVersion, takenAt, status: 'ready', data }`. **Temporária (G5, D-50 pendente):** existe só enquanto uma migração ou importação não foi concluída e verificada; é **apagada** ao concluir com sucesso | Sim (duplica os dados) | Ver "Cópia de segurança: retenção" | Dados |

**Contagem (M1):** 6 stores de objetos (`types`, `fixed`, `activities`, `weeks`, `tasks`, `subroutine_items`) + 6 chaves `kv` (`settings`, `usage`, `meta`, `device`, `reminders`, `replaced`) + banco de cópia. `sessions`, `fixedCopy` e `suppressed` são **embutidos** em `weeks`, não stores. **Estado do app** (aba escritora, histórico de desfazer, rascunhos, resultado do interpretador) é só memória: não é persistido nem exportado. Bem abaixo do limite de justificativa.

**Tratar o arquivo inteiro como dado pessoal** (M11): a coluna "Dados pessoais?" não isenta `settings`, `usage` nem `meta`; juntos revelam a estrutura da rotina.

## Domínio dos campos (G4)
Lista de permissão completa: **chave com valor fora da faixa é erro**, não "ajustar". Todos os valores abaixo são **proposta** até o gate, salvo os que citam RN.

| Campo | Domínio |
|---|---|
| `kv/usage` | Exatamente 2 chaves: `phrasesTotal` e `phrasesUnderstood` (frases interpretadas e frases entendidas no sentido de RN-35, para H3). Inteiros 0..1.000.000.000; `phrasesUnderstood <= phrasesTotal`. Objeto vazio é **inválido** (`MISSING_KEY`); o estado inicial é `{phrasesTotal:0, phrasesUnderstood:0}`. Semanas aceitas e ajustes vêm de `weeks`, não de contador |
| `sessions[].reason` (RN-24) | Código, nunca texto livre: `janela_atendida`, `fora_da_janela`, `unico_espaco_dia`, `sem_janela`, `ajuste_manual`. A frase em pt-BR sai de tabela por código na UI. A lista é fechada e só muda com `schemaVersion`. **Correspondência com os códigos do domínio da proposta (T-026, `PlacementReason` em `src/domain/proposal`):** `window_met` = `janela_atendida` (a janela citada na frase é derivada da atividade, não persistida), `outside_window` = `fora_da_janela`, `free_choice` = `sem_janela`. `unico_espaco_dia` e `ajuste_manual` **não são gerados** pelo domínio hoje (o primeiro por falta de contagem de candidatos, D-76; o segundo é da edição manual, T-040); ficam na lista persistida para não custar `schemaVersion` depois. Motivos de "Não coube" (`no_gap`, `no_day`, `strict_window`, `limit`) são calculados na hora e **não** são persistidos |
| `settings.activeStart`, `activeEnd` | Minutos na grade, `0 <= activeStart < activeEnd <= 1440` |
| `settings.minGap` | 0, 15 ou 30 |
| `settings.exportReminderDays` | Inteiro 1..365 |
| `settings.reminders[]` | 0..10 itens; `typeId` único e de tipo existente (RN-81, no máx. um por tipo); `enabled` booleano; `intervalMin` 15, 30, 45 ou 60. Tipo sem entrada usa o padrão (ligado, 30 min), que não é gravado |
| `weeks.seed` | 0..2.147.483.647 |
| `weeks.adjustments`, `adjustmentsAtAcceptance` | 0..10.000 |
| `settings.weekStartDay`, `weeks.weekStartDay` | Inteiro 0..6 (0=segunda..6=domingo); padrão de `settings` = 0 |
| `weeks.weekStart` | Data real, ano 2000..2100 nos dados gravados (o calendário aceita 1970..2100); deve ser o primeiro dia da semana segundo o `weekStartDay` **da própria semana** (`WEEK_START_MISMATCH`, no lugar de `NOT_MONDAY`) |
| `exportedAt` | `AAAA-MM-DDTHH:MM:SS` + `Z` ou `+HH:MM`/`-HH:MM` (deslocamento -14:00..+14:00), sem fração, data e hora reais |
| `appVersion` | 1..64 caracteres de `[0-9A-Za-z.+_-]` |
| `types[].windows` | 0..4 janelas, cada uma `start` < `end` na grade, em ordem crescente de `start`, **sem sobreposição** |
| `fixed.days`, `fixedCopy.days` | 1..7 dias; `suppressed`: 0..420 pares `{fixedId,day}` sem repetição; `fixedCopy`: 0..60; `sessions`: 0..100 |
| `tasks` | `start` múltiplo de 15, `minutes` 15..1440 múltiplo de 15; `position` >= 1 nas sem horário e nulo nas com horário |
| Quantidade de tarefas | Ativas (`done=false`) <= 1000 (RN-73). Concluídas (`done=true`, até 90 dias): sem limite de quantidade, nem no uso nem na importação (T-055, M4 da T-054: um teto na importação recusaria arquivo que o próprio app exporta); quem limita é o tamanho do arquivo (25 MB) |

## Regras de integridade
O IndexedDB não tem chave estrangeira nem `CHECK`; **o app impõe tudo** na camada `domain` (validação) e `persistence` (transação). O mesmo código de campo valida gravação, leitura (decodificador) e importação.

**Três naturezas (G1):**
- **Dura:** vale na gravação, na leitura e na importação. Violação rejeita a gravação ou a importação (`ImportError`).
- **Operação:** vale só ao gravar uma ação da pessoa (decide se a ação é permitida). **Nunca** é critério de rejeição de arquivo.
- **Aviso:** o estado existe legitimamente; a importação o **aceita**, conta no resumo (`ImportWarning`) e não altera nada.

| # | Natureza | Regra |
|---|---|---|
| I-01 | Operação | Toda gravação de um caso de uso = **uma transação readwrite**; falha = nada muda (RN-75). |
| I-02 | Dura | `typeId` aponta para um tipo existente em: `fixed`, **`weeks[].fixedCopy`**, `activities`, `tasks` (se não nulo), `subroutine_items`, `settings.reminders`. Não existe referência a tipo removido: ver "Remover tipo". |
| I-03 | Dura | `sessions[].activityId` aponta para atividade existente. Remover atividade remove suas sessões das semanas atual e futuras, não as tarefas (RN-63); as passadas não mudam (RN-65) e, se alguma a usa, o registro é arquivado (`archived`) em vez de apagado. Arquivada não conta no limite de 40 (I-07). |
| I-04 | Dura | `fixedCopy` e `suppressed.fixedId` referenciam **a cópia da própria semana** (`fixedCopy.id` da mesma semana), não o fixo atual (semana congelada, RN-65). |
| I-05 | Dura | **Forma dos horários:** múltiplos de 15, `start` < `end`, `end` <= 1440; sessão: `start`+`minutes` <= 1440; tarefa com horário idem. Só isso, nada de sobreposição. |
| I-05b | Operação | **Sobreposição ao gravar (RN-05, RN-11, RN-51):** (a) sessão sobre fixo é proibida na proposta e no ajuste manual; (b) sessão sobre sessão só no ajuste manual, com confirmação, e fica "conflito"; (c) fixo sobre fixo permitido com aviso (duplicado idêntico pede confirmação); (d) mais de uma sessão da mesma atividade no mesmo dia só se `manual` (RN-11); (e) tarefa com horário não pode ser gravada sobre fixo (RN-51). |
| I-05c | Aviso | **Sobreposição existente (RN-62, RN-05, RN-11, RN-51):** editar um fixo pode fazer sessões ficarem sobre ele (marcadas `needsReadjust`, mantidas onde estão, nada apagado, RN-62); fixo sobre fixo e sessão manual sobre sessão são legítimos; tarefa pode ficar sobre fixo editado depois. Na leitura e na importação nada disso rejeita: gera `ImportWarning` `OVERLAP_SESSION_FIXED`, `OVERLAP_SESSION_SESSION`, `OVERLAP_FIXED_FIXED`, `OVERLAP_TASK_FIXED` e `SAME_DAY_NOT_MANUAL`. O valor de `needsReadjust` é importado **como está** (a ida e volta não recalcula nem apaga a marca). O decodificador (I-11) **não** classifica sobreposição como inconsistência. |
| I-06 | Dura | Nomes de tipo únicos sem diferenciar caixa (regra de texto acima, `DUPLICATE_NAME`); no máx. 10 tipos. |
| I-07 | Operação / Dura | Limites de quantidade (RN-73, tabela abaixo): **ao gravar**, erro tipado `LIMIT_REACHED` (nunca descarta em silêncio); **na importação**, `LIMIT_EXCEEDED` (mesmo limite, arquivo rejeitado). |
| I-08 | Dura | `position`: itens de checklist, inteiros 1..30 **únicos por `typeId`**; tarefas sem horário, inteiros >= 1 **únicos por `date`** e nulo nas com horário. **Itens de checklist:** sem lacunas, sequência 1..n (o app renumera ao remover). **Tarefas:** lacunas aceitas (remover, mudar a data, dar horário e a limpeza de concluídas não renumeram); só a ordem relativa importa, e a importação não rejeita nem renumera. |
| I-09 | Dura | Todo ID gravado <= contador da sua entidade; ID único no escopo definido em "Convenções" (`sessions` globais; `fixedCopy` por semana, também <= `counters.fixed`). |
| I-10 | Dura | `accepted` nulo <=> `adjustmentsAtAcceptance` nulo (nos dois sentidos); o valor congelado nunca muda depois (RN-26; isso é Operação). |
| I-11 | Dura | Leitura defensiva: registro que não decodifica (forma, faixa, referência) não é exibido nem apagado em silêncio (erro `INCONSISTENT_RECORD`). Sobreposição **não** é motivo (I-05c). |
| I-12 | Dura | **Exatamente um** tipo com `isDefault=true` (o protegido "Outros", RN-42). Sem ele, ou com mais de um, a importação falha (`DEFAULT_TYPE_INVALID`). O app o cria na primeira abertura; ele nunca é removido (`DEFAULT_TYPE_PROTECTED`). A regra depende da marca, não do nome. |
| I-13 | Dura | Coerência de campos: `done=false` => `doneAt` nulo, `done=true` => `doneAt` presente; `windowStrict=true` => `window` presente; `pairId` nulo ou ocorrendo em **exatamente dois** registros do mesmo escopo (lista `fixed`, ou `fixedCopy` da mesma semana), igual ao menor `id` dos dois (`BAD_PAIR`); `usage.phrasesUnderstood <= phrasesTotal`; `createdAt <= updatedAt`. |
| I-14 | Operação | Operação que deixa **uma metade** de par sozinha (RN-66, editar ou remover só uma metade) zera o `pairId` da outra **na mesma transação**; `pairId` novo = menor `id` dos dois fixos do par. |

### Remover tipo (RN-42, RN-63, RN-65, RN-77) — G3
Caso de uso único, **uma transação**, um passo de desfazer (RN-64):
1. Se `isDefault`: erro `DEFAULT_TYPE_PROTECTED`.
2. A pessoa escolhe o **tipo de destino** (qualquer outro; "Outros" vem selecionado).
3. **Limite de 30 itens (RN-77):** se `itens do destino + itens do tipo removido > 30`, erro `LIMIT_REACHED` (`details`: destino, itens atuais, itens a mover, máximo 30) e **nada muda**. A UI oferece escolher outro destino, ou remover/exportar itens antes. Nunca descarta item.
4. Reatribuir o `typeId` para o destino em `fixed`, `activities`, `tasks`, `subroutine_items` (itens acrescentados ao fim do destino, mesma ordem relativa, `position` renumerada 1..n) **e em `weeks[].fixedCopy` de todas as semanas, inclusive passadas**. O congelamento de RN-65 vale para dias, horários, sessões, `seed`, `accepted` e ajustes: **nenhum desses muda**, e o `updatedAt` da semana não é tocado; só o rótulo de tipo da cópia é reatribuído, como manda RN-42. Assim nunca existe referência a tipo removido (I-02) e a importação não precisa de exceção.
5. Remover a entrada de `settings.reminders` do tipo removido (o destino mantém a sua) e, por fim, o tipo.
**D-49 (pendente):** reatribuir também nas semanas congeladas é interpretação de RN-42 x RN-65; a alternativa (manter o `typeId` antigo e exibir "tipo removido") exigiria exceção em I-02 e na importação. Aplicado como proposta até a pessoa decidir.

### Remover semanas antigas (M8)
RN-73 manda "oferecer exportar ou remover" ao atingir 156 semanas. Caso de uso exigido na construção: **remover semanas materializadas anteriores a uma data escolhida**, com confirmação e sugestão de exportar antes; as sessões removidas **não** têm ID reaproveitado (I-09); semanas passadas não materializadas continuam sem entrar nas métricas (RN-65). Sem ele, `LIMIT_REACHED` de semanas seria um beco sem saída.

### Limites (`limits.ts`, fonte única)
| Item | Limite | Origem |
|---|---|---|
| Texto de entrada / itens por interpretação | 1..2000 caracteres / 50 | RN-73 |
| Fixos / atividades | 60 / 40 | RN-73, D-28 |
| Sessões por semana / semanas materializadas | 100 / 156 | RN-73, D-28 |
| Tarefas ativas / itens de checklist por tipo / tipos | 1000 / 30 / 10 | RN-73, RN-77, RN-41 |
| Título de tarefa, de item | 1..80 | RN-50, RN-77 |
| Título de fixo e de atividade | 1..80 | **proposta, D-48 pendente** |
| Nome de tipo | 1..30 | **proposta, D-48 pendente** |
| Tarefas concluídas aceitas na importação | sem limite de quantidade (só o tamanho do arquivo) | T-055 |
| Tamanho do arquivo de importação | 25 MB (hipótese; fixar em 3x o `export-max.json` medido) | ARCHITECTURE seção 9 |

## Exemplos de registro
```json
// types ("Outros" é o único isDefault)
{ "id": 2, "name": "Outros", "colorId": "c9", "iconId": "circle", "isDefault": true,
  "windows": [], "createdAt": 1766200000, "updatedAt": 1766200000 }
{ "id": 3, "name": "Treino", "colorId": "c3", "iconId": "dumbbell", "isDefault": false,
  "windows": [{ "start": 360, "end": 540 }, { "start": 1020, "end": 1260 }], "createdAt": 1766200000, "updatedAt": 1766200000 }
// fixed (segunda a sexta, 09:00-18:00)
{ "id": 1, "title": "Expediente", "typeId": 1, "days": [0,1,2,3,4], "start": 540, "end": 1080, "pairId": null, "createdAt": 1766200100, "updatedAt": 1766200100 }
// activities (3 sessões de 60 min)
{ "id": 2, "title": "Academia", "typeId": 3, "sessions": 3, "sessionMinutes": 60, "priority": "media",
  "window": { "start": 1080, "end": 1320 }, "windowStrict": false, "createdAt": 1766200200, "updatedAt": 1766200200 }
// weeks (embutidos: fixedCopy, suppressed, sessions); a sessão abaixo sobrepõe o fixo e por isso está marcada (RN-62): estado legítimo, importável
{ "weekStart": "2026-12-21", "weekStartDay": 0, "seed": 0, "accepted": null, "adjustments": 1, "adjustmentsAtAcceptance": null,
  "fixedCopy": [{ "id": 1, "title": "Expediente", "typeId": 1, "days": [0,1,2,3,4], "start": 540, "end": 1080, "pairId": null }],
  "suppressed": [{ "fixedId": 1, "day": 2 }],
  "sessions": [{ "id": 7, "activityId": 2, "day": 0, "start": 1050, "minutes": 60, "locked": false, "manual": false, "needsReadjust": true, "reason": "janela_atendida" }],
  "createdAt": 1766200300, "updatedAt": 1766200400 }
// tasks
{ "id": 5, "title": "Pagar boleto", "date": "2026-12-21", "typeId": null, "start": null, "minutes": null, "position": 1, "done": false, "doneAt": null, "createdAt": 1766200500, "updatedAt": 1766200500 }
// subroutine_items
{ "id": 9, "typeId": 1, "text": "Responder e-mails", "position": 1, "done": false, "createdAt": 1766200600, "updatedAt": 1766200600 }
```

## Dados pessoais, retenção e apagar tudo
- **Tudo é dado pessoal** (agenda, rotina, possivelmente saúde ou trabalho), inclusive `settings`, `usage` e `meta`. Fica **só no aparelho** (RN-70); IndexedDB **não é cifrado** e o arquivo exportado é **texto claro**; ameaça de aparelho comprometido está fora do escopo (ARCHITECTURE seção 16). Não há log nem telemetria; a transcrição de voz e o áudio nunca são persistidos. O uso é pessoal, no próprio aparelho, sem operador nem compartilhamento; finalidade e base legal (LGPD, com a ressalva de que a aplicabilidade ao uso pessoal exige parecer jurídico) ficam em `LGPD_COMPLIANCE_ASSESSMENT.md`, a produzir pela área de segurança (M11).
- **Retenção:** o app não expira dados, exceto tarefas concluídas (90 dias, RN-53) e a cópia de segurança (abaixo). A pessoa controla o resto.
- **Apagar todos os meus dados (D-32, tela 24):** só a aba escritora; apaga os dois bancos (`rf-rotinafacil`, `rf-rotinafacil-backup`) por `deleteDatabase`, **verifica** reabrindo cada um e conferindo `oldVersion === 0`, descarta o estado em memória, limpa chaves `rf-*`, badge e notificações abertas. Em `blocked` (>5 s): erro honesto, sem afirmar que apagou. **Estado parcial (M12):** a mensagem diz **o que já foi apagado** e o que falta; repetir é seguro (idempotente); até os dois bancos serem verificados vazios o app **não reabre** o banco principal nem mostra os dados. **Não** apaga arquivos de exportação já baixados nem revoga permissões (a tela 24 diz isso). Fluxo completo: ARCHITECTURE seção 8.
- Cache Storage guarda só arquivos do app, nunca dado da pessoa.
- **Depois de importar:** `kv/reminders` é **apagado** (referencia IDs do conjunto antigo) e `lastExportAt` = agora (D-45).

### Cópia de segurança: retenção (G5, D-50 pendente)
Problema: manter uma duplicata dos dados "até a próxima migração" reteria para sempre o que a pessoa apagou (itens, tipos, tarefas concluídas expiradas de RN-53). **Proposta aplicada:** a cópia é **temporária**.
1. Antes de migrar ou importar, grava a cópia (como hoje, refeita a cada tentativa).
2. **Ao concluir com sucesso e verificar** (migração: banco novo abre e `loadAll` decodifica; importação: releitura confere as contagens), o app **apaga o banco de cópia** (`deleteDatabase`, com a mesma verificação e tratamento de `blocked`). Falha ao apagar não invalida a migração: a cópia vira "pendente de descarte" e é tentada de novo na abertura seguinte.
3. **Em falha**, a cópia permanece (é o que a recuperação usa), e a tela de recuperação e "Meu uso" (tela 18) mostram "cópia de segurança de AAAA-MM-DD guardada" com a ação **Descartar cópia** (`discardBackup()`, C-5) e o aviso de que ela contém dados que talvez você já tenha apagado.
4. A proteção contra perda continua sendo o **arquivo exportado** (D-10); a tela 16 já sugere exportar antes de importar. Consequência aceita: após uma importação concluída não há como voltar ao estado anterior dentro do app (só por um arquivo exportado antes).
5. Alinhamento pedido à Área 3 (UX): tela 24 e "Meu uso" declaram a retenção acima. Registrado em `AREA_HANDOFF.md`.
6. Implementação (T-053, `persistence/backup.ts`): antes de apagar, o registro passa a `status: 'discard'`; a abertura seguinte repete a remoção dessa marca. Cada cópia tem um `id`, que `replaceAll` grava em `kv/replaced` na mesma transação da substituição: cópia com esse `id` é apagada na abertura mesmo sem a marca (app encerrado antes do descarte). A migração (T-059) deve gravar `kv/replaced` dentro da transação de upgrade. `kv/replaced` é uma chave nova, fora da exportação; a versão do banco não muda. Implementado na T-059 (`persistence/migration.ts`): a cópia de uma migração marcada em `kv/replaced` só é apagada na abertura depois de a verificação passar; se falhar, ela fica (`MIGRATION_FAILED`). A produção segue na versão 1, sem etapas. Cópia refeita volta a `ready`. `data` guarda os registros crus, com chave, por store. A substituição (`persistence/exchange.replaceAll`) preserva `kv/device`, menos o aviso de limpeza de concluídas (RN-53).

### Despejo bruto da recuperação (`rotinafacil-raw`, G5)
Arquivo `rotinafacil-raw-AAAA-MM-DD.json` gerado só na tela de recuperação, com o conteúdo cru de todos os stores (e, se existir, do registro de cópia, rotulado). É **texto claro**, **não passa pelos decodificadores** (pode conter registros corrompidos) e **não é importável**: `format` = `rotinafacil-raw` e a importação o recusa com `BAD_FORMAT`. Serve a quem for recuperar dados à mão ou com suporte. A tela avisa que o arquivo contém tudo sem cifra.

## Estratégia de migração (esquema versionado)
- Versão do esquema = versão do banco (1). Migração é por **abrir sem versão → cópia no banco de backup → fechar → reabrir com a versão nova** e etapas `n→n+1` dentro de `onupgradeneeded` (atômico). `blocked` é espera, não falha; versão do banco maior que a do código = recusa (`NEWER_SCHEMA`). Falha leva à tela de recuperação com o despejo bruto; nada é apagado. Sequência completa e estados de falha: ARCHITECTURE seção 8 e ADR-0004; diagrama `update-migration.drawio`.
- Implementado na T-060: tela de recuperação (tentar de novo, despejo bruto, "Descartar cópia") para falha de migração e `NEWER_SCHEMA`; tela "Feche as outras janelas" em `blocked`. Com a cópia de uma migração não verificada guardada, uma migração seguinte é recusada até a pessoa descartar a cópia. "Tentar atualizar" e "Reparar o app" da UX ficam para as tarefas de atualização e reparo (T-066, T-067).
- T-067: a tela de recuperação de dados ganhou "Reparar o app". A tela do app que não inicia (`recover.ts`) gera o mesmo formato de `rotinafacil-raw`.
- **Migração destrutiva** (remove campo ou dado): **não existe no MVP** (v1 não tem versão anterior). Qualquer etapa futura que descarte dado exige ADR, o "sim" da pessoa e a cópia refeita antes.
- O arquivo de exportação tem a **mesma** cadeia de migração, em memória (`persistence/exchange.migrateBackup`), aplicada **antes** da validação com o esquema atual (ver validação).
- Pré-requisito: teste v1→v2 sintético em Chromium real (sucesso, falha injetada, `blocked`, morte no meio).

## Índices e desempenho
Só os índices da tabela de entidades (`typeId` em fixed, activities, subroutine_items; `date` em tasks). Volume máximo (limites acima) é da ordem de 25 mil registros embutidos; nenhuma consulta exige mais. Sem multi-tenancy.

## Formato do arquivo de exportação (`rotinafacil-AAAA-MM-DD.json`)

### Esquema (`schemaVersion` 1)
Raiz: `format` (`"rotinafacil-backup"`), `schemaVersion` (inteiro), `exportedAt`, `appVersion` (domínios acima), `data`. Em `data`, **conjunto exato de chaves**: `types`, `fixed`, `activities`, `weeks`, `tasks`, `subroutine` (`{ items }`), `settings`, `usage`, `meta` (`{ counters }`). Cada entidade tem exatamente os campos da tabela de entidades (sem `kv/device`, sem histórico de desfazer). Nenhum dicionário vazio vale como "completo": `settings`, `usage` e `counters` têm todas as chaves.

```json
{
  "format": "rotinafacil-backup",
  "schemaVersion": 1,
  "exportedAt": "2026-12-20T14:03:00-03:00",
  "appVersion": "0.1.0+abc1234",
  "data": {
    "types": [
      {"id":1,"name":"Trabalho","colorId":"c1","iconId":"briefcase","isDefault":false,"windows":[],"createdAt":1766200000,"updatedAt":1766200000},
      {"id":2,"name":"Outros","colorId":"c9","iconId":"circle","isDefault":true,"windows":[],"createdAt":1766200000,"updatedAt":1766200000}
    ],
    "fixed": [
      {"id":1,"title":"Expediente","typeId":1,"days":[0,1,2,3,4],"start":540,"end":1080,"pairId":null,"createdAt":1766200100,"updatedAt":1766200100}
    ],
    "activities": [],
    "weeks": [],
    "tasks": [
      {"id":5,"title":"Pagar boleto","date":"2026-12-21","typeId":null,"start":null,"minutes":null,"position":1,"done":false,"doneAt":null,"createdAt":1766200500,"updatedAt":1766200500}
    ],
    "subroutine": { "items": [
      {"id":9,"typeId":1,"text":"Responder e-mails","position":1,"done":false,"createdAt":1766200600,"updatedAt":1766200600}
    ] },
    "settings": {"weekStartDay":0,"activeStart":360,"activeEnd":1320,"minGap":0,"exportReminderDays":14,"noticeText":"generic","reminders":[{"typeId":1,"enabled":true,"intervalMin":30}]},
    "usage": {"phrasesTotal":0,"phrasesUnderstood":0},
    "meta": {"counters":{"type":5,"fixed":1,"activity":0,"session":0,"task":5,"subroutineItem":9}}
  }
}
```
(Exemplo ilustrativo; `colorId`/`iconId` reais saem do catálogo na construção.)

### Serialização canônica e ida e volta (RN-71)
Chaves em ordem fixa por entidade (tabela única no código), uma entidade por linha, UTF-8 sem BOM. Ordem das listas: por `id`; `weeks` por `weekStart`; dentro da semana `fixedCopy` por `id`, `suppressed` por `fixedId` e `day`, `sessions` por `id`; `reminders` por `typeId`. **Números** em decimal comum (sem expoente, sem `-0`). **Escape de JSON:** só `"` e `\` e os controles como `\u00xx` minúsculo; nenhum outro caractere é escapado (`/` e acentos saem literais); a serialização **não normaliza Unicode** (o texto já está em NFC). Ida e volta idêntica = exportar, importar e exportar gera o **mesmo texto**, ignorando só `exportedAt` (e `appVersion`). Prova: teste byte a byte com `export-v1.json` e `export-max.json`, mais "novo ID > todos os anteriores" (ARCHITECTURE seção 9). **Fixtures obrigatórias (G1):** `export-max.json` contém sessões `needsReadjust=true` sobre fixo, fixo sobre fixo, sessão manual sobre sessão, duas sessões `manual` da mesma atividade no dia, tarefa com horário sobre fixo, um par de fixos (`pairId`), uma semana aceita e um tipo reatribuído; e o texto inclui acentos, emoji e aspas.

### Regras de validação (lista de permissão; qualquer falha rejeita tudo sem alterar o banco)
Ordem (M10): formato e versão **antes** do conjunto de chaves; a migração vem antes de validar com o esquema atual.
1. `File.size` conferido **antes** de ler (limite acima); `JSON.parse` em `try`.
2. Percurso sem recursão: profundidade <= 8, total de nós limitado, listas e textos dentro de `limits.ts`; chaves `__proto__`, `constructor`, `prototype` rejeitadas em qualquer nível.
3. **Envelope e versão:** `format` = `rotinafacil-backup` (senão `BAD_FORMAT`); `schemaVersion` inteiro >= 1; maior que o atual, ausente, não inteiro ou `0` = `UNSUPPORTED_VERSION`.
4. **Migração em memória** se a versão for menor: `migrateBackup(raw: unknown)` usa apenas `Object.hasOwn`, constrói objetos novos e devolve a forma da versão atual; dado ainda **não validado** entra, a validação completa vem a seguir. Dicionários (`usage`, `counters`) são lidos de objetos sem protótipo (`Object.create(null)` ou `Map`).
5. Conjunto exato de chaves por entidade (desconhecida ou faltante = erro); o validador **constrói objetos novos campo a campo**.
6. Tipos e faixas conforme "Convenções" e "Domínio dos campos": IDs inteiros seguros 1..2.147.483.647; minutos na grade; datas reais pelo calendário próprio; `days` 0..6 crescente; carimbos na faixa e `createdAt <= updatedAt`; `weekStartDay` 0..6 e `weekStart` coerente com o `weekStartDay` da semana (`WEEK_START_MISMATCH`); anos 2000..2100; `windows` sem sobreposição.
7. Enumerações fechadas (`priority`, `noticeText`, `colorId`, `iconId`, `intervalMin`, `reason`, chaves de `usage`) e **texto** (NFC, aparado, sem caracteres proibidos, comprimento em pontos de código); nunca valor livre que vire classe, cor ou ícone.
8. **Integridade (invariantes duras):** I-02, I-03, I-04, I-05, I-06, I-08, I-09, I-10, I-11, I-12, I-13 e limites (I-07). **Sobreposição (I-05c) não é verificada como erro**: só conta avisos.
9. Só então: resumo (contagens, avisos) e confirmação (RN-72), cópia de segurança, substituição de tudo em **uma transação**; `lastExportAt` = agora (D-45); `reminderState` zerado.

### Erros e avisos tipados de importação
`ImportError` (com `path` do campo quando houver): `FILE_TOO_LARGE`, `NOT_JSON`, `BAD_FORMAT`, `UNSUPPORTED_VERSION`, `TOO_DEEP`, `TOO_MANY_NODES`, `FORBIDDEN_KEY`, `UNKNOWN_KEY`, `MISSING_KEY`, `WRONG_TYPE`, `OUT_OF_RANGE`, `NOT_IN_GRID`, `INVALID_DATE`, `WEEK_START_MISMATCH`, `INVALID_ENUM`, `CONTROL_CHARS`, `TEXT_NOT_NORMALIZED`, `DUPLICATE_ID`, `DUPLICATE_NAME`, `DANGLING_REF`, `COUNTER_BEHIND`, `BAD_POSITION` (I-08), `BAD_WINDOWS`, `BAD_PAIR`, `INCONSISTENT_FIELDS` (I-10, I-13), `DEFAULT_TYPE_INVALID` (I-12), `LIMIT_EXCEEDED`.
`ImportWarning` (não bloqueiam; só contagem no resumo): `OVERLAP_SESSION_FIXED`, `OVERLAP_SESSION_SESSION`, `OVERLAP_FIXED_FIXED`, `OVERLAP_TASK_FIXED`, `SAME_DAY_NOT_MANUAL`.
**Segurança das mensagens (M15):** a mensagem em pt-BR vem de **tabela por código**, nunca do arquivo; `path` é exibido só como texto, truncado a 80 caracteres e escapado; no máximo **20 erros** são devolvidos, com parada antecipada. A UI nunca mostra o texto do arquivo como HTML.

## Alinhamento com a arquitetura
Nesta rodada `docs/architecture/ARCHITECTURE.md` foi ajustada **só no necessário**: seção 8 (campos acrescentados às RN na tabela de stores; cópia de segurança temporária e despejo bruto; mensagem de apagar tudo parcial) e seção 9 (esqueleto sem `{}`, validação reordenada e domínio completo). O registro está na seção 16 da arquitetura e em `AREA_HANDOFF.md`.

## Rastreabilidade
Entidades e regras: RN-01..14, 20..28, 40..42, 50..54, 60..66, 70..78, 80..84; D-10, D-11, D-28, D-32, D-38, D-45, D-48 a D-50. Contratos que usam estes tipos: `docs/api/API_CONTRACTS.md`.
