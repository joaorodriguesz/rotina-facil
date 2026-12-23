# Contratos de API — RotinaFácil

> Departamento: `software-architecture` · Área 5 · 2026-12-20 · Status: **proposta**
> Fonte principal: `docs/architecture/ARCHITECTURE.md` (seções 2, 6, 7, 8, 9); este documento **detalha, não contradiz**. Tipos de dados: `docs/data/DATA_MODEL.md`.

## Não existe API HTTP

O produto **não tem backend** (D-04, D-05): **não há endpoints, OpenAPI, autenticação, paginação, webhooks nem integração de servidor**, e nenhum será inventado. Os "contratos de API" deste produto são **interfaces TypeScript tipadas entre camadas** do mesmo pacote estático, mais o **formato do arquivo de exportação**. A única chamada de rede possível é a voz do navegador (RN-70, D-43), fora destes contratos. As regras de camada (quem pode importar quem) estão em ARCHITECTURE seção 2 e são verificadas por `check-layers.mjs`.

## Convenções
- **Versionamento:** interpretador por `id`/`version` (muda com o vocabulário); arquivo de exportação por `schemaVersion` (1); banco por versão do esquema. Não há versão de API HTTP.
- **Erros tipados, sem exceção para fluxo normal:** operações que podem falhar por regra ou por ambiente devolvem `Result<T, E>`; `throw` só para erro de programação.
  ```ts
  type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
  ```
- **Funções puras** (`interpret`, `propose`, `validate`, `canonicalize`, `dueReminders`): mesma entrada, mesma saída; relógio (`now`) e semente (`seed`) são parâmetros; sem `Date`, `Math.random`, DOM ou rede.
- **Autorização:** não há usuário. O único controle é o **escritor único**: só a aba que detém o lock `rf-writer` grava, migra, importa, apaga e dirige lembretes; as demais recebem `NOT_WRITER`.
- **Idempotência:** cada caso de uso grava uma transação atômica (um passo de desfazer, RN-64/75); repetir após falha é seguro porque nada mudou.
- **Entidades de persistência nunca chegam à UI como objeto mutável compartilhado**; a UI só faz `import type` do domínio (exceção declarada em ARCHITECTURE seção 2).

## Contratos do fluxo principal

| # | Contrato | Entre camadas | Objetivo | Requisito |
|---|---|---|---|---|
| C-1 | `Interpreter.interpret` | `app` -> `interpreter` | Texto pt-BR em itens, perguntas e não entendido | RF-01, 04, 05 |
| C-2 | `propose` | `app` -> `domain` | Montar/propor de novo a semana | RF-08, 09, 11 |
| C-3 | `Repositories` / `Tx` | `app` -> `persistence` | Ler e gravar o estado em transação atômica | RF-18 |
| C-4 | `exchange` (`validate`, `canonicalize`, `migrateBackup`) e `ExchangePort` | `app` -> `domain`/`persistence` | Exportar e importar o arquivo JSON | RF-19, RN-71/72 |
| C-5 | `DataLifecycle` (migrar, apagar tudo) | `app` -> `persistence` | Migração e "apagar todos os meus dados" | RF-20, D-32 |
| C-6 | Portas de `platform` (`Clock`, `SpeechInput`, `Notifier`, `FileIo`) | `app` -> `platform` | Relógio, voz, avisos, arquivo | RF-02, 24, 27..29 |

### C-1 Interpretador
Interface, tipos de entrada/saída (`InterpretInput`, `InterpretResult`, `ParsedItem` como união discriminada por `kind`, `Field<T>` com `origin` e `span`) estão em **ARCHITECTURE seção 6**; não são repetidos aqui. Garantias do contrato:
- Pura e determinística; `text` 1..2000 caracteres, no máx. 50 itens (RN-73); texto fora desses limites devolve erro `INPUT_TOO_LONG`/`INPUT_EMPTY` em vez de truncar.
- Nunca chuta: campo faltante ou ambíguo vira `Question` (RN-34); trecho fora do vocabulário vira `Unparsed` (RN-15, 79).
- Cada campo carrega o trecho de origem e o aviso de arredondamento (RN-02) para a revisão (tela 06).
- Assíncrona, para trocar o motor por um modelo local no futuro sem mudar chamadores (D-04).
```ts
type InterpretError = { code: 'INPUT_EMPTY' | 'INPUT_TOO_LONG' };   // Result<InterpretResult, InterpretError>
```

### C-2 Proposta de horários
Função pura do domínio (algoritmo em ARCHITECTURE seção 7; leitura literal de RN-21/27, D-44).
```ts
function propose(input: ProposeInput, seed: number): ProposeResult;
interface ProposeInput {
  fixed: FixedCopy[];            // cópia da semana, sem as suprimidas
  activities: Activity[];
  locked: Session[];             // travadas: tratadas como bloqueios (RN-25)
  settings: { activeStart: Minute; activeEnd: Minute; minGap: 0 | 15 | 30 };
  types: TypeRef[];              // janelas padrão por tipo
}
interface ProposeResult { sessions: Session[]; notFit: NotFit[] }
interface NotFit { activityId: number; missingSessions: number; reason: NotFitReason; suggestions: Suggestion[] }  // até 3 (RN-22)
```
- `seed` inteiro >= 0; 0 = primeira proposta; s > 0 = "propor de novo" (RN-27). Sem `Date` nem aleatoriedade; embaralhar a entrada não muda a saída.
- Nunca remove fixos nem travadas; o que não cabe vai a `notFit` com motivo (RN-22). Sem erros: todo resultado é válido, no máximo vazio.
- Quem grava o resultado (semana, semente, contador de ajustes) é o caso de uso em `app`, via C-3.

### C-3 Repositórios de persistência
Portas definidas em `domain`/`persistence`, implementadas sobre IndexedDB. **Uma unidade de trabalho = uma transação**:
```ts
interface Repositories {
  tx<T>(scope: Scope[], fn: (tx: Tx) => T): Promise<Result<T, DataError>>;   // atômica; falha = nada muda
  loadAll(): Promise<Result<AppState, DataError>>;                           // leitura defensiva com decodificadores
}
interface Tx {
  types: Repo<TypeRec>; fixed: Repo<FixedRec>; activities: Repo<ActivityRec>;
  weeks: WeekRepo;      tasks: Repo<TaskRec>;  subroutine: Repo<SubItemRec>;
  settings: KvRepo<Settings>; usage: KvRepo<Usage>;
  nextId(entity: EntityName): number;        // incrementa o contador na mesma transação
}
interface Repo<T> { get(id: number): T | undefined; list(): T[]; put(rec: T): void; remove(id: number): void }
```
Os casos de uso em `app` compõem as operações (criar fixo, confirmar revisão, mover sessão, remover tipo com reatribuição etc.); a lista de casos de uso nasce do PRD na construção e não é fixada aqui.

**Erros (`DataError`)** — `code` fechado, com `message` pt-BR e `details` opcional:
| code | Quando |
|---|---|
| `NOT_WRITER` | aba somente leitura tentou gravar |
| `LIMIT_REACHED` | limite de RN-73/77 atingido (nada é descartado). Inclui reatribuir ao remover tipo se o destino passaria de 30 itens (`details`: destino, itens atuais, itens a mover) |
| `DUPLICATE_NAME` | nome de tipo repetido (sem diferenciar caixa, NFC) |
| `DEFAULT_TYPE_PROTECTED` | tentativa de remover o tipo padrão "Outros" (I-12) |
| `TYPE_IN_USE` | remover tipo sem escolher destino de reatribuição |
| `DUPLICATE_ID` | ID repetido no escopo da entidade (erro de programação ou dado corrompido) |
| `STALE_PREVIEW` | `confirmImport` com banco diferente do da prévia |
| `FILE_UNREADABLE` | o navegador não leu o arquivo escolhido (nada muda) |
| `IMPORT_NOT_VERIFIED` | a importação já substituiu os dados, mas a conferência posterior falhou (a cópia fica guardada) |
| `BACKUP_DISCARD_FAILED` | não foi possível descartar a cópia de segurança (tentada de novo na abertura seguinte) |
| `NOT_FOUND` | referência a registro inexistente |
| `STORAGE_FULL` | cota/espaço (tela 19) |
| `INCONSISTENT_RECORD` | registro não decodifica; oferecer exportar cópia bruta |
| `NEWER_SCHEMA` | banco com versão maior que o código |
| `MIGRATION_BLOCKED` / `MIGRATION_FAILED` | outra aba segura o banco / falha na migração (dados preservados) |
| `DELETE_BLOCKED` / `DELETE_NOT_VERIFIED` | "apagar tudo" bloqueado ou sem verificação (nunca diz que apagou) |

### C-4 Exportação e importação
```ts
// persistence/exchange (funções puras, D-68); ExportHeader = { exportedAt, appVersion }, em domain/model/export-format
function canonicalize(state: AppState, header: ExportHeader): string;        // texto canônico, uma entidade por linha
function parseEnvelope(raw: unknown): Result<{ schemaVersion: number; raw: unknown }, ImportError[]>;  // format e versão, antes de tudo
function migrateBackup(raw: unknown, fromVersion: number): Result<unknown, ImportError[]>;            // recebe dado NÃO validado; cadeia em memória vN -> atual; só Object.hasOwn, objetos novos
function validate(raw: unknown): Result<{ backup: BackupV1; warnings: ImportWarning[] }, ImportError[]>;  // esquema atual: lista de permissão, domínio, invariantes duras; sobreposição só vira aviso
// ordem do app: parseEnvelope -> migrateBackup (se menor) -> validate
// persistence/exchange
interface ExchangePort {
  readAll(): Promise<Result<AppState, DataError>>;                           // uma transação de leitura
  replaceAll(s: AppState): Promise<Result<void, DataError>>;                 // cópia de segurança + uma transação readwrite
}
// app (orquestra; exportedAt e appVersion vêm de Clock e do build)
exportData(): Promise<Result<{ filename: string; text: string }, DataError>>;
previewImport(file: File): Promise<Result<ImportSummary, ImportError[] | DataError>>;   // nada é alterado
confirmImport(summary: ImportSummary): Promise<Result<{ backupDiscarded: boolean }, DataError>>;  // RN-72; lastExportAt = agora (D-45)
markExported(): Promise<Result<void, DataError>>;                                        // a tela chama após baixar ou compartilhar; após copiar, só quando a pessoa confirma que guardou (D-45, T-062)
```
Esquema do arquivo, exemplo, regras de validação, domínio dos campos e códigos de `ImportError`/`ImportWarning`: **DATA_MODEL.md, seção "Formato do arquivo de exportação"**.
```ts
interface ImportSummary {
  readonly state: AppState;                    // estado JÁ validado, congelado (Object.freeze profundo); confirmImport usa ESTE objeto e não relê o arquivo
  readonly counts: Record<EntityName, number>;
  readonly warnings: Record<ImportWarningCode, number>;   // só contagens (sobreposições legítimas, G1); não bloqueiam
  readonly schemaVersion: number;              // do arquivo
  readonly exportedAt: string;                 // já validado (ISO 8601 com deslocamento); exibido como texto
  readonly basedOnDbVersion: number;           // versão do banco no momento da prévia
}
```
- `confirmImport` confere de novo que a aba **ainda é a escritora** e que a versão do banco **não mudou** desde a prévia (senão `READ_ONLY`, o `NOT_WRITER` do contrato, ou `STALE_PREVIEW`); só então faz a cópia temporária, substitui tudo numa transação, zera `reminderState`, e **apaga a cópia** ao verificar o sucesso (DATA_MODEL, "Cópia de segurança: retenção", D-50).
- Garantia: qualquer erro até a confirmação **não altera o banco**; `exportData` seguido de `previewImport` + `confirmImport` e nova exportação produz o mesmo texto (RN-71), inclusive com sessões `needsReadjust` e sobreposições legítimas (RN-62, RN-05, RN-11).
- **Erros de importação (M15):** `ImportError.path` é só para exibir como texto (truncado a 80 caracteres e escapado); a mensagem vem de tabela por código; no máximo 20 erros por tentativa, com parada antecipada.
- **`LIMIT_REACHED` x `LIMIT_EXCEEDED`:** o primeiro é erro de **gravação** (a pessoa tentou criar além do limite; nada muda e a UI oferece exportar ou remover); o segundo é de **importação** (o arquivo traz mais que o limite; arquivo rejeitado).

### C-5 Ciclo de vida dos dados
```ts
interface DataLifecycle {
  open(): Promise<Result<OpenOutcome, DataError>>;                           // migra se preciso (cópia antes); 'blocked' = espera
  deleteAll(confirm: true): Promise<Result<void, DataError>>;                // fluxo e verificação: ARCHITECTURE seção 8
  discardBackup(): Promise<Result<void, DataError>>;                         // "Descartar cópia" (G5, D-50); só a escritora
  exportRaw(): Promise<Result<{ filename: string; text: string }, DataError>>;  // despejo bruto da recuperação (`rotinafacil-raw`): texto claro, sem decodificadores, não importável
}
type OpenOutcome = { mode: 'writer' | 'readonly'; migratedFrom?: number; backupPresent?: { takenAt: number } };
```
`deleteAll` exige o literal `true`, que é **só conferência de tipo** (evita chamada acidental), **não** autorização: o controle real é ser a aba escritora e a confirmação da tela 24. Se um banco for apagado e o outro não, o erro informa o que já foi apagado; repetir é seguro.

**Casos de uso exigidos na construção (lista não fechada):** remover tipo com reatribuição (uma transação; DATA_MODEL "Remover tipo"), remover semanas antigas (saída para `LIMIT_REACHED` de 156 semanas, M8).

### C-6 Portas de plataforma (resumo)
`Clock.now(): number` (segundos); `SpeechInput` (detecção por recurso, ditado só por toque, transcrição só para o campo editável, ARCHITECTURE seção 11); `Notifier` (`show(summary)` com texto genérico por padrão, D-47; `setBadge(n)`); `FileIo` (baixar, escolher, compartilhar). Todas devolvem `Result` com erro `UNAVAILABLE`/`DENIED`/`FAILED`; nada é afirmado como funcional sem teste em aparelho (ARCHITECTURE seção 19).

## Endpoints essenciais
**Nenhum.** Não há método, caminho nem autorização HTTP. Se um dia houver backend, será nova arquitetura com ADR e aprovação humana (fora do escopo, D-04/D-05).

## Webhooks e integrações
Nenhum webhook. Integrações externas (GitHub Pages para hospedar, Actions para CI, voz do navegador, avisos do sistema) estão em ARCHITECTURE seção 15 e não expõem contrato de API do produto.
