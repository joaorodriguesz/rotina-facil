# Arquitetura — RotinaFácil

> Departamento: `software-architecture` · Área 4 · 2026-12-20 (revisada após as revisões de engenharia e de segurança) · Status: **proposta**, aguarda o Readiness Gate e a aprovação da pessoa (a arquitetura não se aprova sozinha).
> Decisões: [ADR-0001](adr/ADR-0001-architecture-style.md) (estilo e código próprio), [ADR-0002](adr/ADR-0002-ui-preact.md) (Preact), [ADR-0003](adr/ADR-0003-hosting-ci-supply-chain.md) (hospedagem, CI, cadeia de suprimentos, origem compartilhada), [ADR-0004](adr/ADR-0004-update-and-migration.md) (atualização do app e migração). Restrições vêm de `docs/readiness/USER_DECISIONS.md` (D-01, D-02, D-04, D-05, D-06, D-07, D-10, D-24, D-30, D-31, D-32, D-38, D-40, D-41, D-42, D-43 confirmadas; D-44 a D-47 **pendentes**, ver seção 16).
> Rótulos: **Fato** = verificado em fonte oficial em 2026-12-20; **Hipótese** = não verificado, precisa de teste ou leitura na construção. Nada aqui foi executado em aparelho.

## 1. Visão geral

RotinaFácil é uma PWA **somente de front-end**: um pacote estático (HTML, JS, CSS, ícones) servido por HTTPS; tudo o mais acontece no aparelho. Não há backend, banco remoto, conta, chave de API, cobrança nem telemetria. O padrão da Factory (monólito modular) é cumprido em sua forma mínima: **um único artefato implantável com módulos de fronteira clara**, sem serviço distribuído.

Diagramas (draw.io, XML sem compressão):
- Contexto e camadas: `docs/architecture/diagrams/context.drawio`
- Fluxo de dados: `docs/architecture/diagrams/data-flow.drawio`
- Atualização do app, migração de dados e "apagar tudo" (sequência entre abas, SW e bancos): `docs/architecture/diagrams/update-migration.drawio`

Resumo do contexto: a pessoa usa o navegador do aparelho; o app vem de GitHub Pages (somente arquivos); os dados ficam em IndexedDB; a única saída de dados possível é a voz quando o aparelho não reconhece localmente (D-43); notificações e badge são locais e opcionais; GitHub Actions testa e publica, com portão de testes antes do deploy.

## 2. Estilo e camadas

Monólito modular front-end only. Regra de dependência (só aponta para dentro): `ui → app → {domain, interpreter, persistence(portas), platform(portas)}`; `domain` não depende de nada (nem DOM, relógio, armazenamento ou rede). Dois scripts em Node, sem dependência, falham o build: `check-layers.mjs` (imports) e `check-sinks.mjs` (APIs proibidas, seção 9).

**Exceção declarada (M3):** `ui` pode fazer `import type` de `domain` e `interpreter` (só tipos, apagados na compilação); `import` de valor de `domain`/`persistence` na `ui` continua proibido. `check-layers` distingue os dois.

| Camada | Responsabilidade | Pode usar | Não pode usar |
|---|---|---|---|
| `domain` | Modelos, calendário próprio (seção 5), grade de 15 min, regras RN-xx, proposta (RN-21/27), política de lembretes (RN-80), formato, validação, canonicalização e migração em memória do arquivo de exportação (regras puras, sem I/O; o validador de arquivo fica em `persistence/exchange`, D-68) | só TypeScript | DOM, `Date`, `Math.random`, IndexedDB, rede |
| `interpreter` | Texto pt-BR → itens, perguntas e "não entendido" (RN-01, 15, 31, 34, 35, 79) | `domain` (tipos) | DOM, relógio, armazenamento |
| `persistence` | Repositórios sobre IndexedDB, transações, migração do banco, cópia de segurança, leitura e substituição atômicas do estado completo (`persistence/exchange`), apagar tudo | `domain` | UI, interpretador |
| `platform` | Adaptadores: relógio, voz, notificações, badge, `storage.persist`, instalação, escritor único (abas), arquivo (baixar, escolher, compartilhar) | APIs do navegador | regras de negócio |
| `app` | Casos de uso (uma ação = um passo de desfazer), store, desfazer, driver de lembretes, orquestração de exportar/importar/apagar | todas as camadas acima | componentes de UI |
| `ui` | 24 telas, componentes, i18n pt-BR, ícones, estilos | `app`; `import type` de `domain` | gravar em `domain`/`persistence` |
| `pwa` | Service worker, registro, fluxo de atualização, recuperação, manifesto | Cache Storage | dados da pessoa (o SW nunca lê IndexedDB) |

**Quem faz o quê na exportação (M4, D-68):** `persistence/exchange` contém `validate(unknown) → resultado` (chama os decodificadores de `persistence/decoders`), `canonicalize(estado) → texto` e a cadeia `migrateBackup`, e também lê o estado completo (uma transação) e o substitui (uma transação) em termos de tipos do domínio. `domain` só guarda regras puras do arquivo sem I/O (tamanho, versão de esquema). `platform` entrega e recebe o arquivo. `app` orquestra os passos da seção 9.

Relógio e semente são **injetados** (NFR-15): o domínio recebe `now` e `seed` como parâmetro; os carimbos de criação/edição (seção 8) vêm do relógio injetado nos casos de uso, nunca do domínio.

## 3. Stack escolhida e justificativa

| Camada | Escolha | Justificativa curta | ADR |
|---|---|---|---|
| Linguagem | TypeScript (modo estrito) | Contratos entre camadas verificados em compilação; evita erros de data/minuto | ADR-0001 |
| Build/dev | Vite, `base` relativo (`./`) em desenvolvimento **e** produção | Build com hash de arquivo; uma só configuração de caminhos (M11); funciona no subcaminho do Pages sem variável de ambiente | ADR-0001 |
| UI | Preact + JSX (**D-42 confirmada**; tamanho de ~4 KB = hipótese, medir) | 24 telas com estado reativo | ADR-0002 |
| Estado, rota, i18n, datas | Código próprio pequeno (store, rota por hash, catálogo pt-BR, `Intl`, calendário) | Zero dependência a mais | ADR-0001 |
| Persistência | IndexedDB direto, camada própria (estimativa revisada na tabela abaixo) | Sem biblioteca; transações multi-store | ADR-0001 |
| PWA | Service worker próprio + manifesto; sem plugin de PWA | Controle da atualização por toque (RN-74) e da recuperação | ADR-0001, ADR-0004 |
| Testes | Vitest, Playwright (Chromium; WebKit só indicador), axe-core, fake-indexeddb | Cobrem NFR-05, 06, 08, 11, 12 | ADR-0001 |
| Ícones | Font Awesome Free 6.7.2 solid, SVG copiado (CC BY 4.0, D-40), revisado como código (seção 13) | Offline, sem CDN | D-40 |
| CI/CD | GitHub Actions: portão de testes, build, deploy | Sem custo em repositório público (**hipótese**) | ADR-0003 |

**Custo real do código próprio (M1).** A estimativa anterior ("~100 linhas", "algumas centenas no total") subestimava. Estimativa revisada (**hipótese**, sem medição): camada IndexedDB com contadores, cópia, migração, `blocked`/`versionchange` e Web Locks: 300 a 500 linhas; SW + atualização + recuperação: 200 a 300; validador e canonicalizador: 300 a 500; calendário: ~100; `check-layers`, `check-sinks`, `build-precache`, `check-size`, varredura de i18n: 300 a 400 no total. Soma: ordem de 1.200 a 1.800 linhas **mais seus testes**. Alternativas que reduziriam parte disso, **não adotadas e não adicionadas** sem o "sim" da pessoa (D-42 cobre só a lista aprovada): `idb` (envoltório de IndexedDB) e um plugin de PWA/Workbox. Critério de reavaliação: se a camada IndexedDB passar de 500 linhas ou o SW ultrapassar 300, reabrir a questão em ADR com custo de licença e reputação conferidos.

As 8 perguntas da política de simplicidade estão nos ADRs 0001 a 0004.

## 4. Estrutura de pastas (planejada; só documentação agora)

```
rotina-facil/
  src/
    domain/        model/ time/(calendar.ts) rules/ proposal/ reminders/   (puro; o validador de importação fica em persistence/exchange, D-68)
    interpreter/   Interpreter.ts  rule-based/  vocab/pt-BR/
    persistence/   db.ts  repositories/  decoders/  migrations/  backup.ts  exchange/  delete-all.ts
    platform/      clock.ts speech.ts notifications.ts badge.ts storage-persist.ts install.ts single-writer.ts file-io.ts
    app/           usecases/  store.ts  undo.ts  reminder-driver.ts
    pwa/           sw.ts  register.ts  update-flow.ts  recover.ts
    ui/            screens/ (01..24)  components/  i18n/pt-BR.ts  icons/  styles/
    main.tsx
  public/          manifest.webmanifest  icons/
  tests/           unit/  e2e/  fixtures/ (interpreter-corpus.pt-BR.json, export-v1.json, export-max.json, export-v2-synthetic.json, hostile/, week-scenarios/)
  scripts/         build-precache.mjs  check-size.mjs  check-layers.mjs  check-sinks.mjs  check-icons.mjs
  .github/         workflows/ci.yml  workflows/pages.yml  dependabot.yml          (descritos na seção 13; não criados)
  .gitignore       .env*  local/  rotinafacil-*.json (exceto tests/fixtures/**)  test-results/  playwright-report/
  .npmrc           ignore-scripts=true
```

## 5. Módulos e limites de domínio

| Módulo | Responsabilidade | Dados que possui | Depende de |
|---|---|---|---|
| Calendário (M8) | Aritmética de `AAAA-MM-DD` própria: data real (bissexto), dia da semana, soma de dias, primeiro dia da semana (segundo `weekStartDay`, 0=segunda..6=domingo, padrão 0), comparação. Aceita anos 1970..2100; os decodificadores de dados gravados (T-017) restringem a 2000..2100. Nada de `Date` no domínio | nada (funções) | — |
| Tipos e subrotina | Tipos (cor, ícone, janelas), itens de checklist, ordem, limite 30 (RN-40..42, 77..78, 84) | `types`, `subroutine_items` | domain |
| Agenda | Fixos, atividades, sessões, semanas materializadas, travas, supressões (RN-01..14, 60..66) | `fixed`, `activities`, `weeks` | Calendário |
| Proposta | `propose()` puro (RN-20..27) | nada (função) | Agenda (tipos) |
| Interpretador | Frase → itens/perguntas/não entendido | nada | tipos do domínio |
| Tarefas do dia | Tarefas com ou sem horário (RN-50..54) | `tasks` | domain |
| Lembretes | Política RN-80 pura + driver + adaptadores | `kv/reminders` (persistido, M5) | Tipos e subrotina, Agenda |
| Dados | Esquema, migração, cópia, exportar, importar, apagar tudo (RN-70..76, D-32) | `kv` (`settings`, `usage`, `meta`, `device`) | persistence |
| PWA | Cache do app, atualização, recuperação, instalação | Cache Storage | — |

O calendário tem **teste em tabela** (anos bissextos, 28/29 de fevereiro, virada de ano, séculos, 1970 a 2100, dia da semana de datas conhecidas, soma de ±N dias) e é o único lugar que faz conta de data.

Entidades persistidas e campos: seção 8. Horários = **minutos do dia (inteiros, múltiplos de 15)** e datas locais `AAAA-MM-DD`; o domínio nunca usa `Date` nem fuso, o que dispensa tratar horário de verão (**Hipótese** de que o app não precisa dele; a conversão para agora fica só no adaptador de relógio).

## 6. Interpretador: interface e corpus

Interface (assíncrona para permitir trocar por um modelo local maior no futuro, D-04; o núcleo v1 é síncrono por dentro). O resultado usa **união discriminada por `kind`** (M9), para que o compilador exija os campos certos de cada tipo de item:

```ts
interface Interpreter {
  readonly id: string;            // "rules-pt-BR"
  readonly version: string;       // muda quando o vocabulário muda
  interpret(input: InterpretInput): Promise<InterpretResult>;
}
interface InterpretInput {
  text: string;                                   // 1..2000 caracteres (RN-73)
  context: { today: string; weekStart: string; types: TypeRef[]; activeDay: { start: number; end: number } };
  answers?: Partial<Record<QuestionId, Answer>>;  // respostas às perguntas anteriores
}
interface InterpretResult { items: ParsedItem[]; questions: Question[]; unparsed: Unparsed[]; }   // items: máx. 50 (RN-73)
interface Field<T> { value: T; origin: 'explicit' | 'deduced' | 'rounded'; span: [number, number]; note?: string }
type ParsedItem =
  | { kind: 'fixed';          fields: { title: Field<string>; typeId?: Field<number>; days: Field<Weekday[]>; start: Field<Minute>; end: Field<Minute> };               missing: FixedField[] }
  | { kind: 'activity';       fields: { title: Field<string>; typeId?: Field<number>; sessions: Field<number>; minutes: Field<number>; priority?: Field<Priority>; window?: Field<Window> }; missing: ActivityField[] }
  | { kind: 'task';           fields: { title: Field<string>; date?: Field<string>; start?: Field<Minute> };                                                                missing: TaskField[] }
  | { kind: 'subroutineItem'; fields: { text: Field<string>; typeId?: Field<number> };                                                                                       missing: SubroutineField[] };
```

(Os nomes exatos dos campos acompanham as RN na construção; o ponto é que cada `kind` tem campos e `missing` próprios, sem `Record<string, unknown>`.)

Contrato: função **pura** (mesma entrada, mesma saída), sem relógio nem armazenamento (a data de hoje vem no contexto). Cada campo traz o trecho de origem e o aviso (arredondado, deduzido) exigidos pela tela de revisão 06. O que está fora do vocabulário fechado (RN-15, 79) vai para `unparsed` ou vira pergunta; **nunca é suposto**. Perguntas (RN-34): campo faltante ou ambíguo.

Pipeline v1: normalizar (minúsculas, sem acento só para comparar, mantendo mapa de posições) → separar cláusulas → classificar o tipo de item por pistas → extrair campos com vocabulário fechado → resolver horário pela tabela RN-34 → arredondar a 15 min com aviso (RN-02) → devolver itens, perguntas e não entendido.

Corpus: `tests/fixtures/interpreter-corpus.pt-BR.json` (60 ou mais frases, D-26), criado na construção, formato `{ corpusVersion, context, cases: [{ id, text, rules, expect: { items, questions, unparsed } }] }`. O executor compara a saída com `expect` e falha por caso; casos negativos (horário ambíguo "às 6" → pergunta; frase fora do vocabulário → `unparsed`) são obrigatórios. **As frases reais da pessoa (H3, 20 ou mais) não entram no repositório** (público, D-24): ficam em `local/` ignorado pelo Git; o repositório só tem frases fictícias.

## 7. Proposta de horários (RN-21, RN-27)

> `RN-29` não existe em `BUSINESS_RULES.md` (os IDs saltam de RN-28 para RN-30); o algoritmo segue RN-20, 21, 22, 25 e 27. **Esta seção implementa o texto confirmado de RN-21(4) e RN-27 ao pé da letra** (a versão anterior divergia; corrigido). Divergência desejada seria proposta de mudança de RN, não ajuste silencioso.

`propose(entrada, semente) → { sessões, naoCoube[] }`, função pura. Entrada: fixos da semana (cópia da semana), atividades, sessões travadas, configurações (dia ativo, intervalo mínimo), semente.

1. Lacunas livres por dia (RN-09), em minutos do dia, descontando fixos e travadas (+ intervalo).
2. Ordem das atividades: RN-20 (prioridade; depois restrição mais estreita, maior duração, ID crescente = ordem de cadastro).
3. Para cada atividade, sessões i = 1..k, uma por vez: gerar todos os candidatos (dia 0..6, início em passos de 15 min) que caibam; descartar dia que já tem sessão dessa atividade e violação de "só".
4. Escolher a menor chave lexicográfica de RN-21(4), na ordem exata do texto: **(a)** fora da janela preferida (0 dentro, 1 fora); **(b)** distância em dias ao dia-alvo da sessão i, e, **em empate de distância, o dia mais cedo**; **(c)** início diferente do início da 1ª sessão da atividade (não se aplica à 1ª); **(d)** menor carga do dia; **(e)** início mais cedo; **(f)** dia mais cedo. Implementação: tupla `(a, distância, dia, c, d, e, f)`.
5. Semente s > 0 (RN-27): entre os candidatos empatados em (a) a (d), escolher o de índice `s mod m` (m = número de empatados) **em ordem de início**. Se o resultado for igual ao atual, tentar s+1, s+2... até 10 vezes; se nenhum diferir, avisar "esta é a única disposição possível".
6. Sem retrocesso; o que não coube vai para `naoCoube` com motivo e até 3 sugestões (RN-22).

**Consequência da leitura literal (registrada, não corrigida; D-44 pendente):** como (b) já fixa o dia (distância e depois dia mais cedo), dentro do dia escolhido a carga (d) e o dia (f) são constantes e nunca desempatam; e a semente s > 0 só altera o **horário de início dentro do mesmo dia**, nunca o dia (o exemplo de RN-27, 18:00 para 18:15, é coerente com isso). Se a pessoa quiser que "propor de novo" mude também o dia, isso é mudança de RN-21/27, a decidir por ela, e não desta arquitetura.

Determinismo garantido por: só inteiros; ordenações com desempate total (ID); nenhum `Math.random`, `Date` nem iteração de coleção sem ordem; embaralhar a ordem de entrada não muda a saída (teste). **Testes que citam o texto das RN** (além do ID): (i) dois dias empatados em distância ao dia-alvo e com cargas diferentes escolhem o mais cedo, não o menos carregado; (ii) semente s escolhe o índice `s mod m` na ordem de início, com m candidatos de horários diferentes no mesmo dia.

**Custo (M6):** por tentativa, no máximo 40 atividades × 7 sessões × 7 dias × 64 inícios ≈ 125 mil candidatos (conta conferida). "Propor de novo" repete até 10 tentativas (RN-27): **até ~1,25 milhão de candidatos** no pior caso. **Hipótese** de caber em 1 s (NFR-02, não bloqueante). Medido em T-028 nesta máquina de desenvolvimento, Edge com CPU limitada a 4x e 6x (**não** no aparelho de referência): `propose` e "propor de novo" abaixo de 1 s (pior 485 ms); `explainProposal` com sugestões acima (até 8,2 s); ver `docs/quality/PROPOSAL_PERFORMANCE.md` e ADR-0005 (proposto). Saída prevista se falhar: mover para Web Worker (viável: função pura) ou podar candidatos (como (b) fixa o dia, basta o melhor início por dia-alvo; mesma saída, menos custo, a provar por teste de equivalência).

## 8. Armazenamento, esquema e migração

**Nomes (R13, seção 13):** banco principal `rf-rotinafacil`; cópia `rf-rotinafacil-backup`; caches `rf-<idDoBuild>`; canal `rf-channel`; lock `rf-writer`; qualquer chave de `localStorage`/`sessionStorage` começa com `rf-` (prefixo único, D-67) e está listada em um único arquivo (`storage-keys.ts`). A versão numérica do banco é a versão do esquema (1 no MVP).

**Stores e campos (G6).** Campos mínimos derivados das RN; a lista final fica em `docs/data/DATA_MODEL.md` e no código, mas é **fechada** (lista de permissão) e muda só com `schemaVersion`. Todo registro editável tem `createdAt` e `updatedAt`: **inteiros, segundos desde 1970 UTC**, fornecidos pelo relógio injetado do caso de uso (o domínio não lê relógio).

| Store | Chave | Campos |
|---|---|---|
| `types` | `id` | `name`, `colorId`, `iconId` (enumerações do catálogo D-34/D-40), `isDefault` (exatamente um: o tipo protegido "Outros"), `windows[]` (início/fim em minutos), carimbos |
| `fixed` | `id` | `title`, `typeId`, `days[]` (0 a 6, crescente, sem repetição), `start`, `end`, `pairId` ou nulo (RN-66), carimbos |
| `activities` | `id` | `title`, `typeId`, `sessions` (1 a 7), `sessionMinutes`, `priority` (`alta`/`media`/`baixa`), `window` ou nulo, `windowStrict` (RN-12/13), carimbos |
| `weeks` | `weekStart` (primeiro dia da semana segundo `weekStartDay`, `AAAA-MM-DD`) | `weekStartDay` (0..6, o início com que a semana foi gravada; `Settings.weekStartDay`, padrão 0, só vale para semanas ainda não gravadas, D-66 pendente), `seed`, `accepted`, `adjustments` (RN-28), `adjustmentsAtAcceptance`, `fixedCopy[]` (cópia dos fixos com `typeId` e `pairId`, ordenada por `id`), `suppressed[]` (ordenada por `fixedId`), `sessions[]` (`id`, `activityId`, `day`, `start`, `minutes`, `locked`, `manual`, `needsReadjust` (RN-62), `reason` (RN-24, código de lista fechada); ordenada por `id`), carimbos |
| `tasks` | `id` | `title` (até 80), `date`, `typeId` ou nulo, `start`/`minutes` ou nulos, `position` (RN-52), `done`, `doneAt` ou nulo, carimbos |
| `subroutine_items` | `id` (índice por `typeId`) | `typeId`, `text`, `position` (1 a 30, define a ordem, RN-84), `done`, carimbos |
| `kv/settings` | — | `weekStartDay` (0..6, padrão 0), dia ativo, intervalo mínimo, intervalo do lembrete de exportar, `reminders[]` (`typeId`, `enabled`, `intervalMin`; ordenada por `typeId`), opção de texto dos avisos (D-47) |
| `kv/usage` | — | contadores de "Meu uso" (RF-23): conjunto fechado de chaves inteiras >= 0 |
| `kv/meta` | — | **`counters`**: último ID por entidade (`type`, `fixed`, `activity`, `session`, `task`, `subroutineItem`) |
| `kv/device` | — | **estado deste aparelho, fora da exportação**: `lastExportAt`, aceite do aviso de voz, resultado de `persist()` |
| `kv/reminders` | — | marcas dos lembretes da subrotina (uma por tipo), fora da exportação; chave separada para uma versão anterior do app continuar lendo `kv/device` |

- **IDs:** inteiros crescentes controlados pelo app; o contador de cada entidade vive em `kv/meta.counters` e é gravado **na mesma transação** da criação. IDs de sessão são únicos entre todas as semanas. Como os contadores **entram na exportação**, depois de importar um novo ID nunca repete o de um item removido (RN-20 usa o ID como ordem de cadastro).
- **Gravação atômica (RN-75, NFR-11):** cada caso de uso grava numa **única transação readwrite** sobre os stores envolvidos; falha = nada muda. Desfazer (até 20 passos, só em memória) regrava o estado anterior em outra transação.
- **Leitura defensiva (R13):** todo registro lido passa por um decodificador (`persistence/decoders`, o mesmo código de campo do validador de importação). Registro que não decodifica não é exibido nem apagado em silêncio: o app mostra "dados inconsistentes" e oferece exportar a cópia bruta. Toda exibição é como texto (JSX), nunca HTML.
- **Escritor único (RN-75):** uma aba obtém o papel de escritora via Web Locks (`navigator.locks`, lock `rf-writer`, com `BroadcastChannel` como alternativa); as demais abrem somente leitura com aviso. Só a escritora grava, migra, importa, apaga e dirige os lembretes. **Hipótese:** suporte a Web Locks nos navegadores-alvo (D-31) não verificado hoje.
- **Mensagens entre abas:** `BroadcastChannel` é da origem inteira. Mensagens têm `type` de uma lista fechada, são validadas e só causam ações **não destrutivas** (fechar conexão, mostrar "recarregue"); nunca "apagar" nem "importar".

### Migração (RN-74, NFR-11) — sequência executável

Todo o fluxo é da aba escritora, e o diagrama está em `update-migration.drawio` (parte B).

1. Abrir `rf-rotinafacil` **sem número de versão** (abre a versão atual). Se `db.version` for menor que a versão do código, seguir; se for maior, recusar com mensagem ("dados de uma versão mais nova do app").
2. **Cópia:** gravar em `rf-rotinafacil-backup` um único registro `{ fromVersion, targetVersion, takenAt, status: 'ready', data }` numa só transação (o registro só existe completo). Reler e conferir a contagem por store. **A cópia é sempre refeita antes de cada tentativa**; nunca se reaproveita cópia anterior.
3. Fechar a conexão e reabrir com a **versão nova**. Outras abas recebem `versionchange` e fecham a conexão (mostram "recarregue"). Se alguma não fechar, o `open` dispara `blocked`: a UI mostra "Feche as outras janelas do app para concluir a atualização" e espera (a migração não é falha). **Fato (MDN, 2026-12-20):** `open()` pode disparar `upgradeneeded`, `blocked` e `versionchange`; o comportamento de `blocked` vem da especificação, não da página consultada (**hipótese**, testar).
4. `onupgradeneeded` executa as etapas `n → n+1` na transação de upgrade, que é atômica: abortar mantém o banco na versão anterior (**hipótese**, vem da especificação; teste de falha injetada em navegador real).
5. **Falha ou app encerrado no meio:** o banco fica na versão antiga (passo 4 atômico) e a cópia fica como está; na próxima abertura o passo 1 detecta de novo `db.version` menor e refaz tudo (idempotente). Estados possíveis: (i) morreu entre 2 e 3: banco antigo, cópia "ready"; (ii) morreu em 3/4: banco antigo; (iii) migrou: banco novo, cópia com `targetVersion` = versão atual, mantida até a próxima migração. Cópia velha nunca é aplicada automaticamente.
6. Em falha, o app mostra a **tela de recuperação**: "Seus dados continuam como estavam", **Baixar meus dados** (despejo bruto de todos os stores, em formato `rotinafacil-raw`, que não depende da migração; texto claro, não passa pelos decodificadores e **não é importável**, `DATA_MODEL.md`), **Tentar de novo**, **Descartar cópia**; e nada é apagado sem a pessoa pedir.
7. **Cópia temporária (proposta, D-50 pendente):** ao concluir a migração (ou a importação) com sucesso e verificar, o app **apaga** `rf-rotinafacil-backup`; a cópia só permanece após falha, para a recuperação, e aparece em "Meu uso" com a ação "Descartar cópia". Assim o banco de cópia não retém o que a pessoa apagou depois (itens, tipos, tarefas concluídas expiradas).

**O que a cópia protege e o que não protege.** Ela vive na mesma origem e no mesmo armazenamento: protege contra **bug de migração**, não contra o apagamento do navegador (R1) nem contra outra página da mesma origem (R13). "Apagar tudo" a remove e, enquanto existe, ela **duplica o volume** de dados (limitado por RN-73; da ordem de alguns MB no máximo, hipótese). A proteção contra perda real continua sendo exportar (D-10).

**Teste exigido antes de aprovar o desenho:** migração sintética v1 → v2 (fixture `export-v2-synthetic.json` e um esquema v2 fictício com uma mudança real de campo) com sucesso, com falha injetada, com `blocked` por segunda aba e com morte no meio, em **Chromium real (Playwright)**; `fake-indexeddb` cobre a lógica, mas **não** aborto de upgrade, `blocked` nem várias abas.

### Persistência, quota e iPhone

- **`persist()`:** o app chama `navigator.storage.persist()` após uso real (não no primeiro toque) e mostra o resultado em "Meu uso" (tela 18). **Fato (MDN, 2026-12-20):** retorna `true` só se concedido; Safari e Chromium aprovam ou negam sozinhos por histórico de interação, sem aviso, e o Firefox pergunta. O app nunca assume `true`.
- **Quota:** **Fato (MDN, 2026-12-20):** em Safari com iOS 17 / macOS 14+, cerca de 60% do disco por origem; os dados do app são minúsculos (limites RN-73). Falha de gravação por espaço vira o estado "armazenamento cheio" da tela 19.
- **Safari iPhone, apagamento em 7 dias:** **Fato (WebKit, 2020; relido em 2026-12-20):** com prevenção de rastreamento ativa, dados criados por script (inclusive IndexedDB) são apagados após 7 dias de uso do Safari sem interação com o site; apps da Tela de Início "não fazem parte do Safari" e têm contagem própria de dias de uso, e a WebKit diz **não esperar** que percam dados. MDN **não** afirma a isenção: tratar como **hipótese** até teste no aparelho.
- **iPhone, PWA instalado: armazenamento separado = hipótese a testar em aparelho (G3).** É conhecido de forma geral (não verificado em fonte oficial) que o app instalado pode ter armazenamento **separado** do Safari: quem usou o app no Safari e depois instala pode começar **vazio**. Este documento **não afirma** isso: registra como **verificação pendente** (seção 19). Consequências de projeto, valendo nos dois casos: (a) a tela 02 deve mandar **instalar antes de cadastrar dados** e, para quem já usa no Safari, **exportar antes de instalar** e importar depois; (b) exportar e importar são a única proteção real (D-10), então a **passagem de arquivo no PWA instalado** é requisito bloqueante a testar: `<a download>` + `<input type="file">`, com plano B (Web Share API com arquivo, se `navigator.canShare({ files })` existir, e, se nada servir, "copiar texto" do JSON e "colar para importar"; **hipótese**, nenhum dos três verificado). O texto de (a) é alinhamento pedido à Área 3 (UX), ver `AREA_HANDOFF.md`.

### Apagar tudo (D-32, tela 24) — fluxo completo (segurança G6)

Só a aba escritora executa; em aba somente leitura o botão fica desativado com a explicação. Diagrama: `update-migration.drawio`, parte C.

1. Confirmação explícita (com sugestão de exportar antes) e `Cancelar` como padrão.
2. Avisar as outras abas pelo `rf-channel` (elas fecham a conexão e mostram "dados apagados, recarregue"); a escritora fecha a sua conexão, para o driver de lembretes e cancela temporizadores.
3. `deleteDatabase('rf-rotinafacil')` e depois `deleteDatabase('rf-rotinafacil-backup')`. **Fato (MDN, 2026-12-20):** se uma conexão não fechar em resposta a `versionchange`, a remoção fica **bloqueada**, o `success` não dispara e dispara `blocked`; a remoção fica pendente. Em `blocked`: aguardar até 5 s mostrando "fechando outras janelas"; se persistir, **erro honesto** ("não foi possível apagar tudo; feche as outras janelas do app e toque de novo"), sem dizer que apagou. Se só um dos bancos foi apagado, a mensagem diz o que já foi apagado; repetir é seguro e o app não reabre o banco principal até os dois serem verificados vazios.
4. **Verificação:** reabrir cada nome e conferir `oldVersion === 0` (banco vazio recém-criado), então apagá-lo de novo. Só depois mostrar sucesso.
5. **Estado em memória:** descartar store, histórico de desfazer, marcas de lembrete, resultados do interpretador e qualquer rascunho; recarregar na tela de boas-vindas.
6. **Outros armazenamentos:** o app não guarda dado da pessoa em `localStorage`/`sessionStorage`; as chaves `rf-*` existentes (se houver) são removidas. O Cache Storage só contém arquivos do app: regra **testada** (teste lista as entradas `rf-*` e afirma que cada URL está na lista de pré-cache).
7. **Avisos e badge:** `clearAppBadge()` se existir; fechar notificações abertas (`registration.getNotifications()`); nada fica agendado (não há agendamento local).
8. **O que o app não consegue fazer** (a tela 24 deve dizer, alinhamento com a Área 3): revogar permissão de notificação ou de microfone (a pessoa faz nas configurações do navegador), nem apagar **arquivos de exportação já baixados** ou cópias em nuvem do aparelho.
9. Teste E2E "apagar com duas abas abertas" (e com uma terceira que não responde), e unidade da verificação.

## 9. Formato do arquivo de exportação e importação (RN-71)

Um arquivo JSON legível, nome `rotinafacil-AAAA-MM-DD.json`, tipo `application/json`, em **texto claro, sem criptografia** (a tela 16 avisa; criptografia opcional fica fora do MVP e não está feita). Serialização **canônica**: chaves em ordem fixa por entidade (tabela única no código), **uma entidade por linha**, UTF-8, listas em ordem definida, sem espaços variáveis.

```json
{
  "format": "rotinafacil-backup",
  "schemaVersion": 1,
  "exportedAt": "2026-12-20T14:03:00-03:00",
  "appVersion": "0.1.0+<build>",
  "data": {
    "types": [], "fixed": [], "activities": [], "weeks": [], "tasks": [],
    "subroutine": { "items": [] },
    "settings": { "activeStart": 360, "activeEnd": 1320, "minGap": 0, "exportReminderDays": 14, "noticeText": "generic", "reminders": [] },
    "usage": { "phrasesTotal": 0, "phrasesUnderstood": 0 },
    "meta": { "counters": { "type": 0, "fixed": 0, "activity": 0, "session": 0, "task": 0, "subroutineItem": 0 } }
  }
}
```

- **O que fica fora do arquivo:** histórico de desfazer e o `kv/reminders` e todo o `kv/device` (`lastExportAt`, aceite de voz, resultado de `persist()`), que é estado do aparelho. Isso torna a ida e volta verificável: nada no arquivo muda só por exportar.
- **Ordem:** `types`, `fixed`, `activities`, `tasks`, `subroutine.items`: por `id`; `weeks`: por `weekStart` crescente (a semana não tem `id`); dentro da semana: `fixedCopy` por `id`, `suppressed` por `fixedId`, `sessions` por `id`; `settings.reminders` por `typeId`; a ordem dos itens de subrotina é o campo `position` (RN-84), não a posição no arquivo.
- **Ida e volta idêntica (RN-71, NFR-12)** = exportar, importar e exportar de novo gera o **mesmo texto**, ignorando só `exportedAt` (e `appVersion`, se a versão do app mudar). **Prova exigida:** teste que (1) carrega `export-v1.json` e `export-max.json` (limites de RN-73: 156 semanas, 60 fixos copiados por semana, 100 sessões por semana, 1000 tarefas, 40 atividades, 30 itens por tipo), (2) importa, (3) lê o estado do banco e compara com o esperado, (4) exporta e compara byte a byte com o original, (5) cria um item novo e confere que o ID é maior que todos os anteriores. Em Chromium real e em `fake-indexeddb`.
- **Tamanho (G6):** a versão anterior propunha 5 MB como limite. Estimativa **não medida**: 156 × (60 + 100) ≈ 25 mil entidades × 150 a 200 bytes ≈ 4 a 5 MB, ou seja, o limite de 5 MB poderia rejeitar um backup legítimo. Limite inicial proposto: **25 MB** (hipótese); recalcular com `export-max.json` e fixar em 3× o tamanho medido.

**Importação — passos (segurança G3).** Qualquer erro até o passo 8 não altera nada.
1. Só a escritora importa. Conferir `File.size` **antes de ler**; maior que o limite → rejeitar.
2. Ler como texto; `JSON.parse` em `try`.
3. Percorrer a árvore **sem recursão**, com limites: profundidade máxima 8, total de nós máximo (da ordem de 2 milhões, a calibrar com `export-max.json`), comprimento máximo de cada lista (RN-73) e de cada string (tabela única `limits.ts`: texto 1..2000, título de tarefa 1..80, itens 1..30, demais campos de texto até 200: **proposta**). Rejeitar qualquer chave `__proto__`, `constructor` ou `prototype` em qualquer nível.
4. **Lista de permissão:** cada entidade tem conjunto exato de chaves; chave desconhecida ou faltante → rejeitar. O validador **constrói objetos novos campo a campo**; nunca `Object.assign`, spread ou `structuredClone` do objeto importado dentro de objeto de domínio.
5. **Enumerações fechadas:** `colorId` e `iconId` só do catálogo (paleta de D-34, SVGs de D-40), `priority`, `kind` e demais; nunca valor livre que vire classe CSS, cor ou ícone. IDs: `Number.isSafeInteger`, em faixa; minutos: inteiros múltiplos de 15 em 0..1440 (RN-02); datas `AAAA-MM-DD` **reais** (calendário próprio); caracteres de controle e de direção de texto (U+202A a U+202E, U+2066 a U+2069) rejeitados em textos.
6. Integridade referencial (tipo, fixo, atividade existem), IDs únicos, contadores >= maior ID, limites de quantidade.
7. `schemaVersion` inteiro: menor → migrar **em memória** pela cadeia; maior ou desconhecido → rejeitar. **Ordem real (ajuste da Área 5):** `format` e `schemaVersion` e a migração em memória vêm **antes** dos passos 4 a 6, que validam com o esquema atual; as invariantes de sobreposição são avisos, não erros; domínio completo dos campos em `DATA_MODEL.md`.
8. Mostrar resumo e pedir confirmação (RN-72); sugerir exportar antes.
9. Cópia de segurança (a mesma da migração) e **substituir tudo numa transação**. Depois, `kv/device.lastExportAt` = agora (proposta, **D-45 pendente**: a data antiga do arquivo dispararia o lembrete de exportar logo em seguida); avisar as outras abas ("dados mudaram, recarregue").

**Proibições verificadas por script (`check-sinks.mjs`, falha o build):** em `src/` (exceto uma lista curta e revisada de exceções) nenhum `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `dangerouslySetInnerHTML`, `eval`, `new Function`, `setTimeout`/`setInterval` com string, `importScripts` com valor dinâmico, nem `href`, `src` ou `style` (atributo ou `setAttribute`) montados a partir de dado. O mesmo vale para o `sw.ts`.

**Fixtures hostis (`tests/fixtures/hostile/`):** arquivo maior que o limite; string de 10 MB; `__proto__` e `constructor.prototype` em vários níveis; tipos trocados (número onde vai texto, objeto onde vai lista); chave desconhecida e chave faltante; HTML e `<script>` em nomes (deve aparecer como texto, E2E confirma que nenhum elemento é criado); `colorId` como `red;background:url(x)`; ID fora de faixa, repetido, fracionário, `1e309`; minuto 7, 1441, negativo; data `2026-02-30`; referência pendente; contador menor que o maior ID; aninhamento de 10 mil níveis; lista acima do limite; `schemaVersion` maior, string, ausente, `0`; BOM; arquivo vazio; não-JSON; caracteres de direção. Todas devem ser rejeitadas **sem alterar o banco** (teste confirma o estado antes e depois).

## 10. Offline, service worker e atualização

### Build do SW e pré-cache (G1)
- O `sw.ts` é compilado como **entrada separada** do Vite, com saída de nome **fixo** `sw.js` (sem hash) na raiz do pacote. Depois do empacotamento, `build-precache.mjs` (a) lista os arquivos com hash, (b) injeta no `sw.js` a **lista de pré-cache** (URLs relativas, resolvidas contra `registration.scope`) e o **identificador do build** (hash do commit, NFR-17) e (c) injeta no `index.html` a `<meta>` da CSP, como **primeiro** filho do `<head>`. Um teste de build falha se `sw.js` não existir com esse nome, se a lista estiver vazia, se algum arquivo do `dist` faltar na lista ou se a CSP não for o primeiro elemento.
- `base` é `./` em desenvolvimento e produção (M11), então pré-cache, `start_url` (`./`) e `scope` (`./`) são relativos e iguais nos dois ambientes; o E2E roda servindo o pacote sob um subcaminho (`/rotina-facil/`) para provar isso.
- **Sem importação dinâmica em tempo de execução:** todo o JS está nos arquivos do pré-cache (teste).

### Estratégia de resposta (política do SW)
- Responde **somente** `GET` de mesma origem dentro do escopo; cache-first nos arquivos do pré-cache `rf-<idDoBuild>`; qualquer outra requisição passa direto à rede, e **nada de outra origem é cacheado**. O SW **nunca** lê IndexedDB nem guarda dado da pessoa.
- Mensagens (`postMessage`) só são aceitas com `{ type: 'SKIP_WAITING' }` vindas de um cliente do próprio escopo; qualquer outra é ignorada.
- `sw.js` não usa `importScripts`, `eval` nem `Function` (coberto por `check-sinks`).
- O Pages serve `sw.js` sem CSP própria, então **o SW fica sem política de CSP** (**hipótese**; a página consultada do GitHub não trata de cabeçalhos). A mitigação é o item acima: SW mínimo, sem entradas dinâmicas.

### Atualização com várias abas (G1; M12)
- **Detecção:** registro com `navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })`. **Fato (MDN, 2026-12-20):** `'none'` faz o navegador não usar o cache HTTP para o script principal do SW nem para seus imports. O padrão da opção não consta na página consultada. **Hipótese:** cabeçalho `Cache-Control` que o Pages aplica a `sw.js` (não documentado nas páginas consultadas); com `none` isso deixa de importar para a detecção. Verificação de nova versão ao abrir o app e ao voltar ao primeiro plano (no máximo 1 vez por hora).
- **Aviso:** o SW novo fica em `waiting`; qualquer aba mostra "Nova versão disponível: atualizar". Sem `skipWaiting` automático.
- **Toque (RN-74):** a aba só envia `SKIP_WAITING` se não houver edição não salva (caso contrário pede para concluir). Participa a aba escritora: se a aba que tocou for leitora, ela pede à escritora (via `rf-channel`) que feche a conexão e conclua gravações pendentes antes de a troca acontecer.
- **`controllerchange`, em todas as abas:** aba sem edição → recarrega; aba com edição não salva → **não recarrega sozinha**: fecha a conexão com o banco, fica somente leitura e mostra "Atualização aplicada: salve ou descarte e recarregue" (nenhuma perda). Assim nenhuma aba continua com JS antigo gravando em esquema novo e nenhuma pede arquivo apagado: o novo SW ativa e **só então** apaga `rf-*` antigos; as abas antigas já têm todo o JS em memória (sem importação dinâmica) e as imagens vêm de novo do cache novo após o recarregamento.
- **"Ou ao reabrir" (NFR-06/RN-74):** sem `skipWaiting`, o navegador ativa o SW em espera quando **todas** as abas/janelas do app fecham; é o que "ao reabrir" significa aqui. No iPhone, o app instalado pode nunca fechar por completo; lá a troca depende do toque, e a faixa de aviso continua visível.
- **Como ficou na T-066 (difere dos dois itens acima em dois pontos):** (1) em vez de mensagens no `rf-channel`, a aba com algo sem salvar segura o Web Lock compartilhado `rf-unsaved`, e o toque em qualquer aba consulta `navigator.locks.query()` antes de enviar `SKIP_WAITING`; (2) a aba que mesmo assim recebe a troca com texto na tela fica somente leitura e pede para **copiar** o que quiser guardar e recarregar (salvar já não é possível sem gravar com código antigo). A conexão não é fechada por isso; se a versão nova migrar o esquema, o `versionchange` a fecha.

### Recuperação de um build ruim (G1)
- `recover.ts` é um **arquivo separado**, não módulo (sem `import`), carregado antes do app, pré-cacheado: se o app não marcar `window.__rfBooted = true` em 8 s, mostra "Não foi possível iniciar o app" com **Tentar atualizar** e **Reparar**.
- **Tentar atualizar** chama `registration.update()` e, se houver SW em espera, envia `SKIP_WAITING` e recarrega **sem pedir confirmação** (aqui não há edição a perder, porque o app nem iniciou). **Reparar** desregistra o SW, apaga os caches `rf-*` (nunca o IndexedDB) e recarrega pela rede.
- "Reparar" também fica em "Meu uso" (tela 18) para o caso em que o app inicia mas se comporta mal. Alinhamento pedido à Área 3.
- **Como ficou na T-067:** `recover.ts` sai como `dist/recover.js` (textos e nomes entram pelo `define` do build) e traz as próprias rotinas de despejo bruto, "Descartar cópia" e "Apagar". "Reparar" confere antes se o servidor responde e exige uma só janela do app aberta (lock compartilhado `rf-open`): com outra janela, o navegador reaproveita o registro antigo com o cache já vazio e o app deixaria de abrir sem internet (visto no E2E). "Reparar o app" aparece na tela 18 e na tela de recuperação de dados.
- **Reversão de uma publicação ruim:** seção 13. Quem já tem a versão boa não é afetado até tocar em atualizar.
- **Teste E2E obrigatório:** duas versões publicadas (v1 e v2), duas abas; v2 com edição pendente em uma aba; versão ruim que não inicia; `controllerchange`; verificação de que nenhuma aba pede arquivo inexistente. Servidor local que **realmente cai** para o teste offline (M7), porque `setOffline` pode não afetar o `fetch` do SW (**hipótese** conhecida, validar).

### Segurança do documento (CSP e vizinhos)
CSP via `<meta http-equiv="Content-Security-Policy">`, gerada no build, como primeiro elemento do `<head>`:

`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`

mais `<meta name="referrer" content="no-referrer">`.

- **Fato (MDN, 2026-12-20):** `base-uri` **não** herda de `default-src`; sem a diretiva qualquer `<base>` é aceito. **Hipótese** (vem da especificação, não de página consultada): `form-action`, `frame-ancestors` e `sandbox` também não herdam, e `frame-ancestors`, `report-uri` e `sandbox` são ignorados em `<meta>`; por isso `form-action` e `base-uri` estão explícitos.
- `img-src` sem `data:` (os SVG são arquivos do app); se um teste mostrar necessidade, acrescenta-se com justificativa.
- **Sem `style` inline:** a CSP bloqueia `style="..."` e `setAttribute('style')`. Regra: estilos só por classes e propriedades CSS. Posição dinâmica na grade usa classes ou `element.style.setProperty` (CSSOM). **Hipótese:** o Preact aplica `style` por CSSOM e isso passa na CSP; **não** usar a prop `style` até o E2E com a CSP ativa provar.
- **Teste E2E** "carrega e percorre as telas sem violação de CSP" (escuta `securitypolicyviolation`) e teste de build que falha se a `<meta>` sumir ou deixar de ser a primeira.
- **Cabeçalhos:** **Hipótese** de que o Pages não permite cabeçalhos personalizados (a página de limites consultada não trata disso). Logo `frame-ancestors` e `Permissions-Policy` (inclusive `on-device-speech-recognition`) ficam indisponíveis. **Clickjacking:** impacto baixo (sem login; a única ação grave, "apagar tudo", tem confirmação); mitigação barata: se `window.top !== window.self`, o app não monta a interface.
- **Identificador do build** exibido em "Meu uso"/Mais; é o hash do commit (NFR-17), sem segredo.

## 11. Voz, lembretes e plataforma

### Voz (RF-02, RN-70, D-06, D-43 confirmada)
Adaptador `SpeechInput` (porta em `platform`). **Fato (MDN, 2026-12-20):** `SpeechRecognition` tem `processLocally`, os métodos estáticos `available()` e `install()` e `continuous` (padrão `false`); a página marca o recurso como "Limited availability"; em alguns navegadores o áudio vai a um serviço web e não funciona offline, salvo `processLocally`. **Fato (caniuse, 2026-12-20):** suporte "parcial" no Chrome desktop e Android, Safari desktop (14.1+) e iOS (14.5+), desativado por padrão no Firefox. Os nomes exatos dos estados devolvidos por `available()` e se `pt-BR` existe localmente em cada aparelho são **hipótese**: o adaptador **detecta por recurso** e não depende da API.

Ordem de escolha (D-43), com a **digitação sempre em primeiro plano** (o campo de texto fica à vista; o microfone é ação secundária):
1. API de reconhecimento no aparelho existe e informa `pt-BR` disponível → usar com `processLocally = true`; sem aviso de privacidade (o áudio não sai), mas com a indicação "reconhecimento no aparelho".
2. Informa `pt-BR` **baixável** → oferecer, **por toque**, "Baixar pacote de voz" (`install()`, avisando que pode usar dados e espaço); nunca automático; se falhar, cair em 3.
3. Sem reconhecimento local → usar o serviço do navegador, **depois de um aviso prévio por toque**: "O áudio pode ser enviado ao fabricante do navegador para reconhecimento. Você pode digitar em vez disso." com os botões "Entendi, usar voz" e "Digitar". O aceite fica em `kv/device` (por aparelho, fora da exportação) e **é pedido de novo se o motor mudar** de local para serviço. É transparência e controle, **não** base legal; o aviso também fica acessível em Configurações.
4. Desabilitada sem rede ou com erro `network` (RN-70), com a mensagem da regra.

Controles fixos: ditado **só por toque** (nunca em escuta contínua; `start()` só dentro do manipulador de toque, coberto por teste); `continuous = false`; parar no `onend` e abortar se a página ficar oculta; um ditado por toque; a transcrição vai só ao campo editável (a pessoa revisa antes de interpretar) e **nunca é persistida nem registrada**, nem o áudio; a permissão de microfone é por origem (R13). Testes: adaptador com falsos (API ausente, local disponível, baixável, só serviço), e roteiro em aparelho (seção 19).

### Lembretes da subrotina (RF-27..29, RN-80..82, D-38, D-41)
O que existe sem servidor, verificado hoje quando houver fonte:

| Mecanismo | O que faz | Serve? |
|---|---|---|
| Faixa dentro do app + contador no ícone do tipo | Aparece ao abrir, voltar ao primeiro plano e a cada tick de 30 s com o app aberto | **Sim, base obrigatória** (RN-82) |
| `Notification` pela página ou `registration.showNotification()` | Aviso do sistema com permissão; **Fato (MDN):** exige contexto seguro e permissão pedida por gesto; no Android o construtor `new Notification` pode não funcionar e deve-se usar `showNotification` (**hipótese**, MDN não confirma) | **Sim, opcional**, só enquanto a página estiver viva |
| Badging API (`setAppBadge`) | Número no ícone do app instalado; **Fato (MDN):** disponibilidade limitada. **Fato (WebKit):** iOS 16.4+ em apps da Tela de Início, ligado em Ajustes de Notificações | **Sim, se existir**; com detecção, sem depender |
| Web Push | Aviso com o app fechado | **Não**: exige servidor de push; **Fato (WebKit):** no iOS só para apps da Tela de Início, via Apple Push; contraria D-02/D-05 |
| Notification Triggers | Aviso agendado localmente | **Não**: **Hipótese** (fonte secundária obtida por busca; a página oficial do Chrome não foi aberta): só Chrome, em teste de origem, não é padrão |
| Periodic Background Sync | Acorda o SW de tempos em tempos | **Não**: **Fato (MDN):** disponibilidade limitada, experimental, só app instalado no Chrome, intervalo não garantido |
| `setInterval` no service worker | — | **Não**: **Hipótese** (conhecimento geral): o SW é encerrado quando ocioso |

Conclusão: **não é possível prometer alarme com o app fechado** (RN-82, D-38). Desenho:
1. Política pura `dueReminders({ now, blocks, items, settings, marks })` (RN-80): para cada tipo ligado, com item pendente e um bloco cobrindo agora (blocos de ontem e de hoje, sem os fixos suprimidos, `continued` na 2ª metade do par noturno), dispara na entrada e quando o intervalo contado do início avança; no máximo 1 por intervalo, sem acumular perdidos; um lembrete por tipo, agrupados por quem mostra.
2. **Estado persistido (M5):** **uma marca por tipo** (`typeId`, `blockKey` = início do trecho, índice do intervalo, hora do aviso, intervalo, fim do bloco e `dismissed` quando a pessoa fechou a faixa) fica em `kv/reminders` (fora de `kv/device`, que a versão anterior do app decodifica com chaves fechadas), gravada pela aba escritora sem disparar o pedido de `persist()`, podada quando o bloco termina e zerada ao importar. Assim, recarregar a página ou abrir uma segunda janela **não** repete o aviso do mesmo intervalo. A aba somente leitura mostra a faixa sem gravar.
3. Driver (`app/reminders.ts`, T-078) avalia nas telas de consulta (Início, Semana, Dia, Tarefas e Mais): ao abrir ou trocar de tela, a cada 30 s com a página visível e em `visibilitychange`.
4. Saídas: faixa no topo (tela 23) sempre; se `Notification.permission === 'granted'`, também `showNotification` (via registration do SW) **quando a página estiver oculta**; badge com a contagem de pendentes, se existir.
5. **Nunca durante edição de formulário (NFR-19):** a store mantém a marca `editing`; com ela ligada a faixa **não aparece nem muda o foco ou o layout** até a edição acabar (o aviso do sistema só sai com a página oculta, ou seja, sem edição em primeiro plano).
6. **Permissão (D-41 confirmada):** só pedida quando a pessoa tocar em "Ativar avisos do sistema" em Configurações (tela 15), nunca na abertura; negada = só a faixa, sem insistir.
7. **Conteúdo do aviso (D-47 pendente):** o texto aparece na tela de bloqueio, e o nome do tipo é dado pessoal. Padrão proposto: texto **genérico** ("RotinaFácil: você tem itens pendentes"); mostrar o nome do tipo é opção em Configurações.
8. Verificação: política testada com relógio falso (unidade), inclusive recarregar no mesmo intervalo. Comportamento real **não verificado em aparelho**: roteiro em Android (Chrome, PWA instalado) e iPhone (PWA instalado), com app aberto, em segundo plano e fechado, antes de qualquer afirmação "funciona".

**Instalação:** `beforeinstallprompt` (Chromium) capturado quando existir; no iPhone, instruções manuais (tela 02, com o texto de G3). Sem esse evento, nada é prometido.

## 12. Internacionalização (NFR-13)

Idioma único pt-BR. Catálogo tipado `ui/i18n/pt-BR.ts` (chave → texto, com `{param}`), plurais por `Intl.PluralRules('pt-BR')`, datas e números por `Intl.DateTimeFormat`/`NumberFormat('pt-BR')`, `<html lang="pt-BR">`, 24 h, semana começa na segunda (D-17). Nenhum texto fixo em componente (teste simples varre JSX). O vocabulário do interpretador é separado em `interpreter/vocab/pt-BR/`; outro idioma exigiria outra implementação de `Interpreter`, não só tradução.

## 13. Build, CI, publicação e cadeia de suprimentos

**Fatos (documentação do GitHub, consultada em 2026-12-20):**
- Pages com conta GitHub Free exige repositório **público** (compatível com D-24). A página consultada não lista os demais planos.
- Sites `github.io` são servidos por HTTPS automaticamente; há "Enforce HTTPS".
- Limites: site até 1 GB; banda 100 GB/mês (brando); 10 builds por hora (brando; **não vale** para workflow próprio); implantação expira em 10 min. Uso proibido: negócio, comércio ou SaaS comercial; transações sensíveis. O app é pessoal, gratuito e sem transações.
- Publicação por GitHub Actions: Source = GitHub Actions; `actions/checkout`, `actions/upload-pages-artifact`, `actions/deploy-pages`; ambiente `github-pages`. **Fato (GitHub Docs, 2026-12-20):** o job de deploy precisa de **no mínimo** `pages: write` e `id-token: write` (o exemplo oficial também usa `contents: read`); o passo de deploy é ignorado em pull request.
- **Fato (GitHub Docs, 2026-12-20):** recomenda-se fixar ações de terceiros por **SHA de commit** (verificando que o SHA vem do repositório da ação, não de um fork) e conceder ao `GITHUB_TOKEN` o **mínimo** de permissões, elevando só nos jobs que precisam.
- **Fato (GitHub Docs, 2026-12-20):** secret scanning roda automaticamente e **de graça** em repositórios públicos. Push protection: **não confirmado** (hipótese).
- **Fato (npm Docs, 2026-12-20):** `ignore-scripts=true` faz o npm não executar scripts do `package.json` (aplica-se também ao `npm ci`).

**Hipóteses a verificar na construção:** minutos de Actions gratuitos em repositório público; se a conta da pessoa é Free; cabeçalhos HTTP no Pages; Dependabot gratuito em repositório público; se o ambiente `github-pages` aceita restringir implantação à `main` pela interface; se reexecutar a execução de um commit antigo republica esse commit.

### Workflows (descritos; **não criados** nesta etapa)
- Em todos: `permissions: contents: read` no topo; ações fixadas por **SHA** com a versão em comentário; `package-lock.json` versionado; **`npm ci --ignore-scripts`** (e `.npmrc` com `ignore-scripts=true`). Se algum pacote exigir script de instalação, registra-se a exceção e pede-se o "sim". Nunca `pull_request_target`, nem executar código de PR de fora com token de escrita.
- `ci.yml` (em `pull_request` e em `push` fora da `main`): token somente leitura; `check-layers` → `check-sinks` → `check-icons` → tipos → Vitest → build → `check-size` (orçamento de 500 KB, D-31, não bloqueante) → `npm audit --omit=dev --audit-level=high` (**bloqueante**: em produção só há Preact) e `npm audit` completo (informativo) → Playwright contra `vite preview` do build (Chromium, 360 px; WebKit só indicador, **não** equivale ao Safari do iPhone). Sem segredos no job; versão do Playwright fixa no lockfile e navegadores baixados no próprio job.
- `pages.yml` (em `push` na `main`):
  - **Job `build`** (`contents: read`): repete **todos** os passos do `ci.yml`, inclusive os E2E, sobre o pacote que será publicado; só então `upload-pages-artifact`. Falha de qualquer passo impede o deploy.
  - **Job `deploy`** (`needs: build`; `pages: write`, `id-token: write`, `contents: read` **somente aqui**; ambiente `github-pages`, restrito à `main`).
  - `concurrency` sem cancelar implantação em andamento.
- **`dependabot.yml`:** `npm` e `github-actions`, semanal. Atualizar versão de dependência já aprovada passa pelos mesmos portões; **adicionar** dependência nova continua exigindo o "sim" (D-42, NFR-15).
- Antes do "sim" para qualquer dependência: conferir **licença e reputação** na fonte oficial na hora (nada foi conferido hoje).

### Proteção da `main`, segredos e conta (ações restritas: exigem o "sim" na hora)
- D-30 autoriza mesclar PR sem revisão da pessoa depois de testes e revisão por outro agente; **por isso** a `main` precisa de proteção que garanta o portão: PR obrigatório, check `build` obrigatório e verde, sem force-push e sem apagar o ramo. Mudar proteção de ramo, secret scanning e demais configurações do repositório é restrito: só com o "sim" explícito.
- Ligar secret scanning (de graça em repositório público, Fato acima) e, se existir, push protection. A pessoa deve ter **2FA** na conta GitHub (orientação; a Factory não altera a conta).
- `.gitignore` cobre `.env*`, `local/`, `rotinafacil-*.json` (exceto `tests/fixtures/**`), `test-results/`, `playwright-report/`. Regra: nenhuma chave, token ou URL com credencial no repositório. Garante-se **sem dado pessoal real no repositório público (D-24)**: fixtures só fictícias, **frases reais e exportações reais ficam fora do Git**; prints e logs de CI não podem mostrar dados reais.
- **Ícones SVG copiados do Font Awesome Free:** tratados como código; `check-icons.mjs` falha se um SVG tiver `<script>`, `<style>`, `<foreignObject>`, atributo `on*`, `href`/`xlink:href` para fora ou `<use>` externo.

### Publicação ruim e reversão
Publicar sem revisão da pessoa (D-30) significa que uma versão ruim pode ir ao ar mesmo com testes verdes. Plano:
1. **Reverter o commit** na `main` (PR de reversão passando pelos mesmos portões) e deixar o `pages.yml` republicar. A execução de um commit antigo também pode republicar (**hipótese**, a testar).
2. Quem já tem a versão boa **não é afetado** até tocar em atualizar. Quem recebeu a ruim: se ela não inicia, `recover.ts` busca a correção sozinho (seção 10); se inicia, a pessoa toca em "atualizar" quando a correção sair. A pessoa só recebe a correção por **toque** ou por reabertura total (seção 10).
3. Dados: a migração só roda após a troca autorizada; a cópia de segurança e o despejo bruto cobrem bug de migração (seção 8).
4. Criar o repositório remoto, ativar o Pages e o primeiro deploy são ações restritas já autorizadas em D-24 e D-30 apenas no momento em que a pessoa pedir; esta arquitetura não as executa.

### Origem compartilhada `joaorodriguesz.github.io` (risco R13)
IndexedDB, Cache Storage, permissões (microfone, notificação) e `BroadcastChannel` são por **origem**, não por caminho; o escopo do SW em `/rotina-facil/` não protege dados. Qualquer outra página no mesmo usuário do Pages (outro repositório, um site de teste, uma página com falha de XSS) roda na mesma origem e **pode ler ou apagar** os bancos do app. Medidas:
- **Regra:** nenhum outro conteúdo sob `joaorodriguesz.github.io` (nem site de usuário, nem outro projeto de Pages) a não ser conteúdo estático próprio, sem JavaScript de terceiros, revisado. Se isso mudar, usar **domínio próprio** (origem separada) para o RotinaFácil: custo e conta nova, exige o "sim" (**hipótese** de que um domínio personalizado separa a origem; custo não pesquisado).
- Prefixo `rf-` em bancos, caches, canal, lock e chaves (seção 8): evita colisão acidental, **não** impede acesso malicioso.
- **Não confiar em dados da origem:** registros lidos passam por decodificador; mensagens do canal são validadas e não destrutivas; arquivo importado passa pelo validador completo; saída sempre como texto.
- **Risco residual aceito pela pessoa (D-46, confirmada):** não há como eliminar sem origem separada; a segurança depende da regra acima.

## 14. Estratégia de testes

| Nível | Ferramenta | Cobre |
|---|---|---|
| Unidade do domínio | Vitest | Cada RN Confirmada com ao menos 1 teste citando o ID **e o texto** (seção 7); determinismo; limites (borda e +1); calendário em tabela |
| Corpus do interpretador | Vitest | 60+ frases fictícias, casos negativos, ID de regra por caso |
| Proposta | Vitest | Os dois testes da seção 7; embaralhar a entrada; equivalência da poda (se adotada); medição de custo com fixture de máximo |
| Persistência (lógica) | Vitest + fake-indexeddb | Transação atômica com falha injetada, contadores de ID, decodificadores, ida e volta, importação inválida |
| Persistência (navegador real) | Playwright (Chromium) | Migração v1→v2 sintética com sucesso, falha, `blocked` por segunda aba e morte no meio; apagar tudo com duas abas (e uma que não responde); aborto de upgrade (o `fake-indexeddb` **não** reproduz isso) |
| Exportação | Vitest + Playwright | Ida e volta byte a byte com `export-v1.json` e `export-max.json`; tamanho medido; fixtures hostis sem alterar o banco |
| Segurança | Scripts + E2E | `check-sinks`, `check-icons`; E2E sem `securitypolicyviolation`; HTML em nomes vira texto; `<meta>` CSP primeiro no `<head>`; Cache Storage só com arquivos do pré-cache |
| Lembretes | Vitest, relógio falso | RN-80, sem acumulação, agrupamento por tipo, recarregar no mesmo intervalo, `editing` ligado |
| Voz | Vitest com falsos | Quatro caminhos de detecção; sem `start()` fora de toque |
| E2E | Playwright | Fluxos principais, offline com servidor que cai (não só `setOffline`), atualização com duas versões e duas abas, build que não inicia, segunda aba somente leitura, 360 px, pacote sob subcaminho |
| Acessibilidade | axe-core + roteiro manual (TalkBack) | NFR-08 (WCAG 2.2 AA não afirmável sem auditoria manual) |
| Aparelho real | Roteiro manual | Seção 19 |
| Camadas e tamanho | Scripts Node próprios | Regra de dependência (com a exceção `import type`); orçamento de bytes |

Cobertura do núcleo >= 80% é hipótese (NFR-15). Nenhuma meta de tempo foi medida.

## 15. Integrações externas

| Integração | Uso | Dados enviados | Estado |
|---|---|---|---|
| GitHub Pages | Hospedagem estática | nenhum dado da pessoa; o GitHub vê o IP no acesso aos arquivos | Condicionada (D-07, D-24); não implantada |
| GitHub Actions | CI e publicação | código do repositório | Descrita, não criada |
| Reconhecimento de voz | Ditado (RF-02) | Local: nada sai. Serviço do navegador: áudio, possivelmente ao fabricante, com aviso prévio | Exceção declarada (RN-70); **não verificada em aparelho** |
| Notificações e badge do sistema | Lembretes (opcional) | nada sai do aparelho | **Não verificadas em aparelho** |

Nenhuma integração com calendários, nuvem, IA externa, pagamento ou analytics.

## 16. Decisões, privacidade e trade-offs

Ver `docs/architecture/adr/`. Principais trade-offs: (a) sem backend = sem sincronização, sem push, risco de perda (D-10) mitigado por exportar/importar; (b) Preact em vez de vanilla (D-42); (c) guloso sem retrocesso troca otimalidade por previsibilidade e testabilidade; (d) lembrete só confiável com o app vivo; (e) cache-first com recuperação em vez de rede primeiro, para o app abrir offline.

**Decisões da pessoa em `USER_DECISIONS.md`:** **confirmadas:** D-44 leitura literal de RN-21/27 e suas consequências; D-45 `lastExportAt` depois de importar; D-46 risco da origem compartilhada; D-47 texto genérico nos avisos do sistema. **Pendentes:** D-48 limites de texto; D-49 remover tipo reatribui também as cópias de fixo de semanas congeladas; D-50 cópia de segurança temporária (apagada após migração/importação bem-sucedida).

**Ajustes da Área 5 nesta arquitetura (2026-12-20, só o necessário):** seção 8 (campos acrescentados às RN na tabela de stores, cópia temporária, despejo bruto, apagar tudo parcial) e seção 9 (esqueleto sem objetos vazios, ordem de validação). Detalhe em `DATA_MODEL.md`.

**Privacidade e LGPD (uso pessoal; não é parecer jurídico).** **Fato (Planalto, 2026-12-20):** o art. 4º, I, da Lei 13.709/2018 exclui da LGPD o tratamento realizado por pessoa natural para fins exclusivamente particulares e não econômicos. **Hipótese:** isso cobre o uso atual, enquanto só a própria pessoa usa e nenhum dado chega ao autor. Ponto de **reavaliação** (registrado aqui e no ADR-0003): se outras pessoas passarem a usar o app público, ou surgir qualquer coleta, reavaliar; mesmo sem backend, convém uma nota de privacidade curta no app (o que fica no aparelho, a voz como exceção, o GitHub vendo o IP). Declarações de limite, para não sugerir proteção que não existe: o IndexedDB **não é cifrado** (ameaça de aparelho comprometido está fora do escopo) e o arquivo exportado fica em **texto claro** em Downloads ou na nuvem do aparelho.

## 17. Riscos técnicos

| # | Risco | Efeito | Tratamento |
|---|---|---|---|
| R1 | Safari iPhone apaga dados de site não instalado (~7 dias); PWA instalado pode ter armazenamento separado (hipótese) | Perda total ou começar vazio | Instalar **antes** de cadastrar; exportar antes de instalar; lembrete a cada 2 semanas; `persist()`; testar em aparelho (seção 19) |
| R2 | Voz indisponível, parcial ou com áudio enviado a servidor | Voz inútil ou privacidade | Local primeiro (D-43); aviso prévio por toque; digitação sempre; sem gravação |
| R3 | Sem push: lembrete não chega com o app fechado | Expectativa quebrada | Degradado aceito (D-38); texto honesto nas telas 15/23; roteiro em aparelho |
| R4 | Pages não aceita cabeçalhos | Sem `frame-ancestors`/`Permissions-Policy`; CSP só por `<meta>`; SW sem CSP | Aceito (sem login; ação grave com confirmação; SW mínimo); reavaliar com outra hospedagem |
| R5 | Atualização do SW com edição pendente ou várias abas | Perda de edição, JS antigo gravando em esquema novo | Só por toque; `controllerchange` seguro em todas as abas; seção 10 |
| R6 | Plano da conta, Actions ou permissões diferentes | Não publica | Verificar no primeiro uso; fallback local (D-07) |
| R7 | Interpretador não cobre as frases reais (H3) | Produto frustrante | Corpus + frases reais fora do Git; interface trocável; "Não entendi" + cadastro manual |
| R8 | Guloso deixa "Não coube" algo que caberia | Proposta pior que a possível | Limitação aceita (RN-21(5)) |
| R9 | Desempenho em aparelho de entrada (não medido; só CPU limitada por software em T-028, `docs/quality/PROPOSAL_PERFORMANCE.md`); até ~1,25 milhão de candidatos | Lentidão | Núcleo puro movível a Web Worker; poda; metas não bloqueantes |
| R10 | Cadeia de suprimentos npm e Actions | Código malicioso, licença | Lista mínima e "sim" (D-42); lockfile; `npm ci --ignore-scripts`; audit; Dependabot; ações por SHA; permissões mínimas |
| R11 | Playwright WebKit difere do Safari iPhone | Falso conforto | Aparelho real |
| R12 | Web Locks e demais APIs podem faltar em algum alvo | Duas abas gravando | Alternativa `BroadcastChannel`; teste nos alvos |
| R13 | Origem compartilhada `github.io` | Outra página lê ou apaga dados e permissões | Seção 13; risco aceito (D-46, confirmada) |
| R14 | Build ruim publicado e preso no cache | App não inicia | `recover.ts`; reversão; portão de testes; seção 10 |
| R15 | Migração falha ou é interrompida | Perda de dados | Cópia antes, upgrade atômico, recuperação, teste em navegador real; cópia não protege contra apagamento do navegador |
| R16 | Exportar/importar pode não funcionar no PWA instalado do iPhone | Única proteção quebrada | Plano B (compartilhar, copiar texto); teste bloqueante em aparelho |

## 18. Fontes consultadas (2026-12-20)

- GitHub Docs: Pages limits; Creating a GitHub Pages site; Securing your Pages site with HTTPS; Configuring a publishing source; Custom 404 page; Using custom workflows with GitHub Pages (permissões do deploy); Security hardening for GitHub Actions (SHA, menor privilégio); About secret scanning.
- MDN: Web Speech API / `SpeechRecognition` (`processLocally`, `available`, `install`, `continuous`); `StorageManager.persist()`; Storage quotas and eviction criteria; Notification; Badging API; Periodic Background Synchronization API; CSP `base-uri`; `IDBFactory.open()`; `IDBFactory.deleteDatabase()`; `ServiceWorkerContainer.register()` (`updateViaCache`).
- WebKit: "Full Third-Party Cookie Blocking and More" (7 dias, 2020, relido); "Web Push for Web Apps on iOS and iPadOS" (iOS 16.4).
- npm Docs: `npm ci` e `ignore-scripts`. Planalto: Lei 13.709/2018, art. 4º, I.
- caniuse: speech-recognition. Chrome for Developers: Notification Triggers (via busca; página não aberta).
- **Não verificado hoje:** cabeçalhos e `Cache-Control` do Pages; planos além do Free; Dependabot e push protection gratuitos; suporte a Web Locks; comportamento de `blocked`/aborto de upgrade (só especificação); `form-action`/`frame-ancestors` em `<meta>`; Preact sob CSP; versões e licenças de Preact/Vite/Vitest/Playwright; armazenamento do PWA instalado no iPhone; exportar/importar no PWA instalado; comportamento real de notificação, badge e voz nos aparelhos.

## 19. Verificações pendentes (roteiro em aparelho; bloqueantes antes de afirmar)

Nada abaixo foi executado. Cada item só passa a "verificado" com registro (aparelho, versão do sistema e do navegador, data, resultado).

| # | O que verificar | Bloqueia a afirmação de |
|---|---|---|
| V1 | iPhone: dados criados no Safari aparecem no app instalado? (armazenamento separado) | RN-76; texto da tela 02 |
| V2 | iPhone PWA instalado: baixar o arquivo (`<a download>`), escolher arquivo (`<input type=file>`), compartilhar (Web Share com arquivo) e copiar texto | RN-72, RN-76 estarem atendidas |
| V3 | iPhone instalado: dados sobrevivem a mais de 7 dias sem abrir? | Mitigação de R1 |
| V4 | Voz: `pt-BR` disponível localmente? `install()` funciona? Qualidade da transcrição | D-43 na prática; H3 |
| V5 | Notificação: com app aberto, em segundo plano e fechado; Android Chrome instalado e iPhone instalado | RF-27..29 |
| V6 | Badge: existe e atualiza (Android, iPhone instalado) | RN-82 |
| V7 | `persist()` concedido ou negado em cada aparelho | "Meu uso" |
| V8 | Atualização do SW em aparelho real: toque, duas janelas, app instalado que nunca fecha | NFR-06 |
| V9 | Pages: `Cache-Control` do `sw.js`, minutos de Actions, ambiente restrito à `main`, republicar commit antigo | Seções 10 e 13 |
