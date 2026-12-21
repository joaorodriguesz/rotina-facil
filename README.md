# RotinaFácil

> SaaS criado pela Micro-SaaS Engineering Factory v0.4.1 em 2026-12-20.

**Estado:** desenvolvimento iniciado (T-001). Existe só o **esqueleto**: Vite, Preact e TypeScript
compilando, com as pastas das camadas em `src/`. Não há tela nem regra de negócio ainda.
Testes: Vitest 5.1.2 (T-005) para o núcleo; os testes anteriores seguem em `node --test`.

## Como rodar
Requisitos: Node 22.18 ou superior e npm 10 ou superior.

```
npm ci --ignore-scripts   # instala as dependências exatas do package-lock.json
npm run dev               # servidor local de desenvolvimento
npm run build             # tipos + build em dist/ (scripts/build.mjs injeta a CSP por <meta>, único dono)
npm run preview           # serve o dist em http://127.0.0.1:4173 (vite preview)
npm run test:e2e          # Playwright a 360 px com o Edge já instalado (precisa do dist: rode build antes)
npm run check:size        # tamanho gzip do dist (G9, informativo, não bloqueia; referência 500 KB)
npm run typecheck         # só a verificação de tipos
npm run test:unit         # Vitest (tests/unit/**/*.test.ts)
npm run test:unit-node    # node --test (tests/unit/**/*.test.mjs)
npm run test:coverage     # Vitest + cobertura de linhas do núcleo (T-006, G7: registro, não bloqueio)
npm run check:trace       # rastreabilidade RN -> teste (G6, D-56)
npm run check:static      # check-layers + check-sinks + check-icons + check-trace
npm run check:static:selftest   # roda as fixtures de violação e as limpas das verificações
```

## CI (T-009)
- `.github/workflows/ci.yml`: roda em `pull_request` e em `push` na `main`; `permissions: contents: read`, sem segredos; `npm ci --ignore-scripts`, tipos, `test:unit`, `test:unit-node`, `check:static`, `npm audit --audit-level=high`, build, E2E e `check:size` (informativo). Ações fixadas por SHA: `actions/checkout` v7.0.1 (`3d3c42e5…`) e `actions/setup-node` v7.2.0 (`8fccf151…`), conferidos em 2026-12-21 no repositório oficial.
- O E2E usa o Google Chrome já presente no `ubuntu-latest` (`PW_CHANNEL=chrome`; sem a variável, `playwright.config.ts` usa o Edge). Nenhum navegador é baixado.
- `.github/dependabot.yml`: `npm` e `github-actions`, semanal, minor/patch agrupados. Que Dependabot seja gratuito aqui é **hipótese**.
- **Estado:** o workflow nunca rodou no GitHub e não foi passado por `actionlint` (não instalado). Marcar o job `build` como verificação obrigatória da `main` é **passo manual** com "sim" da pessoa na hora (T-011); a Factory não faz isso.

## Verificações estáticas (T-002)
Scripts Node sem dependências em `scripts/`; falham com código 1 e listam `arquivo:linha [regra]`.
Não há comentário de supressão: exceção exige mudar a regra (com ADR).

**`check-layers`** (varre `src/`; `src/main.tsx` é a raiz de composição e não é restrito). Só `import type` / `export type ... from` conta como tipo; `import { type X }`, `import()` e `require()` contam como valor.

| Camada | Pode importar |
|---|---|
| `domain` | só `domain` (nenhum pacote, nem `node:`) |
| `interpreter` | `domain` só com `import type` |
| `persistence` | `domain` |
| `platform` | `domain` só com `import type` |
| `app` | `domain`, `interpreter`, `persistence`, `platform` |
| `ui` | `app`; `domain` e `interpreter` só com `import type` (valor reprova com `ui-value-import`) |
| `pwa` | só `pwa` |

Pacotes de terceiros só são barrados no `domain`. Regras: `forbidden-layer-dependency`, `ui-value-import`, `domain-external-import`, `import-outside-layer` (sai da raiz ou importa arquivo solto da raiz, como `main.tsx`).

**`check-sinks`** (varre `src/` e `public/`; comentários e conteúdo de strings são ignorados). Regras: `html-injection` (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `dangerouslySetInnerHTML`, `srcdoc`, `createContextualFragment`, `document.write`), `dynamic-code` (`eval`, `new Function`, `Function(...)`, `setTimeout`/`setInterval` com string), `dynamic-url-attr` (`href`, `src`, `srcset`, `action`, `formAction`, `poster`, `xlink:href` em JSX, em `.attr =` ou em `setAttribute`, e `location.assign/replace`, `window.open`: só string literal simples, sem `${}` nem concatenação), `javascript-url`, `inline-style` (prop `style`, `.style =`, `cssText`, `setAttribute('style')`; `style.setProperty` é permitido), `inline-handler` (`onclick="..."`, `setAttribute('on...')`) e `script-element`.
Não cobre: objetos `{ href: x }` repassados a `h`/`createElement`, acesso por nome dinâmico (`el[nome] = x`), atributos inline do `index.html` e literais de regex com aspas; esses casos dependem de revisão e do E2E com CSP (T-007).

**Fixtures:** `tests/fixtures/static/<verificador>/<regra>/{violation,clean}/` (fora de `src/`, nunca varridas no código real). O self-test exige, para cada regra, que cada arquivo de `violation/` seja reprovado por aquela regra e que `clean/` passe sem violações.

**`check-icons`** (T-004; D-40, SEC-19, SEC-23; varre `src/ui/icons/` e procura hosts/CDN em `src`, `public` e `index.html`). Regras: `icon-not-approved` (ícone fora de `approved-icons.json`), `icon-no-license` (sem cabeçalho Font Awesome Free / CC BY 4.0, entrada aprovada sem origem/licença/estilo ou `ATTRIBUTION` ausente), `icon-external-source` (URL em arquivo de ícone; CDN como fontawesome, cdnjs, jsdelivr, unpkg, googleapis em qualquer arquivo verificado) e `icon-unsafe-content` (caminho SVG com caracteres fora da lista de comandos; `<script>`, `<style>`, `<foreignObject>`, `<use>`, `on*` e `href` em `.svg`). Não confere se o desenho é idêntico ao original (a origem é registrada, não recalculada).

## Ícones e cores dos tipos (T-004)
- **Atribuição (CC BY 4.0):** os ícones são do Font Awesome Free 6.7.2 (estilo solid), https://fontawesome.com, copyright 2024 Fonticons, Inc., licença Creative Commons Attribution 4.0 International. Texto completo e origem em `src/ui/icons/ATTRIBUTION`; lista aprovada em `src/ui/icons/approved-icons.json`. Foram embutidos como dados (`viewBox` e caminho) em `src/ui/icons/fa-solid.ts`, com o cabeçalho de licença de cada arquivo oficial preservado; nada é carregado de CDN. O app deve mostrar "Ícones: Font Awesome Free, CC BY 4.0" em Mais (20) e nas Boas-vindas (01) (T-084).
- **Catálogo de tipos:** `src/domain/model/type-catalog.ts` (ids `colorId`/`iconId`, cinco tipos iniciais, validadores) e `src/ui/styles/type-palette.ts` (cores). Contrastes calculados em `docs/ux/TYPE_PALETTE_CONTRAST.md`.
- **Domínio (T-014):** `src/domain/time/calendar.ts` (datas `AAAA-MM-DD` como valor puro, 1970..2100, bissextos, soma de dias, dia da semana 0 segunda..6 domingo, primeiro dia da semana com `weekStart` padrão segunda), `time/grid.ts` (24 h, grade de 15 min, arredondamento com aviso, rejeição fora da grade), `time/week.ts` (a semana gravada mantém o `weekStartDay` com que nasceu), `model/types.ts` (tipos conforme DATA_MODEL) e `limits.ts` (RN-73, RN-41, RN-77, D-48). Sem `Date`, `Math.random` nem imports de fora do domain.
- **Regras de itens (T-015):** `src/domain/rules/intervals.ts` (união de fixos, lacunas livres sobre a união em 24 h, sessão sobre fixo proibida; intervalos meio abertos: encostar não sobrepõe), `rules/fixed-overlap.ts` (fixo sobre fixo permitido com aviso `conflict` ou `duplicate`, só nos dias em comum) e `rules/overnight.ts` (fixo que cruza a meia-noite vira par de blocos; "às 00:00" é 24:00, bloco único; data da 2ª metade pela virada de semana/ano). Funções puras que devolvem `Result` ou avisos, sem lançar. Testes de tabela em `tests/unit/rules-*.test.ts`. Os testes citam `RN-05a`, `RN-05c`, `RN-05d` e `RN-66a` (o regex da rastreabilidade não os conta como `RN-05`/`RN-66`): RN-05 e RN-66 seguem em `trace-pending.json` porque a alínea (b) de RN-05 (sessão sobre sessão no ajuste manual) e a edição/remoção/supressão do par de RN-66 ficam para tarefas futuras (T-027/T-035, T-019/T-024/T-047).
- **Forma do caso de uso e store (T-016):** `src/app/use-case.ts` (interface `UseCase<S>` com `run`, `inverse(before)` e `adjustDelta`; uma ação = um passo, D-25, RF-17), `src/app/store.ts` (`createStore`: estado, `subscribe` com cancelamento, `execute` e a marca `editing` de NFR-19, TypeScript puro sem Preact). **Regra para todo caso de uso posterior (T-019, T-024, T-029, T-040, T-046, T-047...):** implementar `inverse` e declarar `adjustDelta` (o inverso devolve o oposto, `0 - x`, nunca `-0`), e citar este critério (desfazer não é retrofit) no teste e na entrega. `execute` é serializado (fila: cada execução começa quando a anterior termina, com o `before` lido na vez; falha não trava a fila) e cada ouvinte é isolado (erro de ouvinte não faz `execute` rejeitar; hook opcional `onListenerError`). Sem pilha de desfazer nem interface (T-082). Testes em `tests/unit/app-store.test.ts`, com caso de uso de exemplo só nos testes; citam RF-17, D-25 e NFR-19, não RN-64, que segue em `trace-pending.json` (aviso de 10 s, histórico de 20 passos e o "1 passo" de cada fluxo são de T-082, T-024 e T-029). `app` não entra na medição de cobertura.
- **Camada de dados mínima (T-017):** sem tela. `src/persistence/db.ts` abre o banco `rf-rotinafacil` (versão 1) com os 6 stores do DATA_MODEL (`types`, `fixed`, `activities`, `weeks`, `tasks`, `subroutine_items`, com os índices `typeId` e `date`) e o store `kv` (`kv/meta` com os contadores nasce com o banco; `settings` e `usage` são de T-018 e nascem ao gravar; `device` é de outra tarefa). `runTransaction(db, stores, modo, fn)` é **uma transação por caso de uso**: `fn` devolvendo `err`, lançando ou falhando um `Tx` faz `abort` e nada muda (I-01). Dentro de `fn` só se aguardam métodos de `Tx` (aguardar timer ou rede deixa a transação confirmar sozinha). IDs são inteiros crescentes: `tx.create(store, build)` / `tx.nextId(contador)` gravam o contador de `kv/meta` na **mesma** transação e nunca reutilizam ID. Toda leitura (`tx.get`, `tx.getAll`) e toda gravação (`tx.put`) passa pelo decodificador da entidade; registro que não decodifica devolve `INCONSISTENT_RECORD` (leitura; `details.count` = quantos) ou `INVALID_RECORD` (gravação) com **códigos e caminhos, nunca o valor**, e **nada é apagado nem consertado**. O limite de quantidade ao gravar (`LIMIT_REACHED`, I-07) é dos repositórios de cada entidade (T-019 e seguintes), não de `db.ts`. Versão do banco maior que a do código = `NEWER_SCHEMA`; migração (T-059) e cópia (T-053) não existem ainda.
- **Resultados e erros:** `src/domain/result.ts` (`Result`, `ok`, `err`; antes `Result` morava em `rules/intervals.ts`, agora é importado de lá por todos) e `src/domain/model/data-error.ts` (`DataError` com código fechado e `FieldIssue`). `src/domain/text.ts` (tabela única de caracteres proibidos, NFC e aparado) e `src/domain/model/stored-ranges.ts` (datas gravadas 2000..2100, carimbos 2000..2100, ID até 2.147.483.647).
- **Decodificadores:** `src/persistence/decoders/` (`common.ts` com os leitores de campo; `entities.ts` com `decodeRoutineType`, `decodeFixedItem`, `decodeActivity`, `decodeWeek`, `decodeTask`, `decodeChecklistItem`, `decodeMeta`). Conjunto exato de chaves, objetos novos campo a campo, carimbos e datas na faixa, semana com `weekStart` coerente com o `weekStartDay` **da própria semana**, e as invariantes de registro (I-05 forma dos horários, I-10, I-13, e I-04 dentro da semana). Sobreposição (I-05c) **não** é inconsistência. Referência entre stores (I-02 `typeId` existe, I-03 `activityId` existe), I-06, I-07, I-08 (unicidade de `position`), I-12 e a validação de arquivo ficam para T-055 e para os repositórios. Camada (D-68): o validador de importação (T-055) fica em `persistence/exchange`, chamando estes decodificadores, e `app` orquestra.
- **Configurações e uso (T-018):** `src/domain/model/settings.ts` tem os padrões (`DEFAULT_SETTINGS`: segunda, dia ativo 06:00-22:00, intervalo 0, lembrete de exportar em 14 dias, aviso genérico, sem lembretes; `DEFAULT_USAGE`: zeros) e as listas fechadas. `kv/settings` tem exatamente as chaves `weekStartDay`, `activeStart`, `activeEnd`, `minGap`, `exportReminderDays`, `noticeText`, `reminders[]` (0..10 itens, um por tipo, `intervalMin` 15/30/45/60, ordenados por `typeId`; tipo sem entrada = ligado, 30 min, não gravado). `kv/usage` tem exatamente `phrasesTotal` e `phrasesUnderstood` (0..1.000.000.000, entendidas <= total); semanas aceitas e ajustes por semana vêm de `weeks`. Ausente = padrão (nada é gravado ao ler); presente e inválido = `INCONSISTENT_RECORD` sem valor, e nada é consertado; gravação inválida = `INVALID_RECORD`, e `reminders[].typeId` inexistente = `DANGLING_REF` (I-02). Repositórios em `src/persistence/repositories/`; cada operação é uma transação. Os contadores só crescem por `recordPhrase` (RN-35, RN-70, SEC-30: nada sai do aparelho). T-054, T-080 e T-081 usam o esquema e não o alteram. Não verificado: a leitura não checa se o `typeId` ainda existe (só a gravação), e a remoção do lembrete ao remover um tipo (DATA_MODEL, "Remover tipo") é do caso de uso de remoção de tipo.
- **Nomes de armazenamento:** `src/persistence/storage-keys.ts` é a única fonte (banco `rf-rotinafacil`, cópia `rf-rotinafacil-backup`, cache `rf-<build>`, canal `rf-channel`, lock `rf-writer`, nomes dos stores e chaves de `kv`). `tests/unit/storage-keys.test.ts` varre `src/` e falha se um nome `rf-` ou um nome literal passado a `indexedDB.open`, `BroadcastChannel`, `caches`, `locks` ou Web Storage aparecer fora dali. O prefixo `rf-` vale para tudo, inclusive Web Storage (D-67, pendente de confirmação); nenhuma chave de Web Storage existe (o app não guarda dado nele).
- **Canal entre abas:** `src/persistence/channel.ts`: mensagem `{ type }` com `type` de lista fechada (`close-connection`, `data-changed`, `data-erased`), forma exata, e só duas ações possíveis (fechar a conexão, mostrar "recarregue"); qualquer outra coisa é ignorada (SEC-07). Não há tipo que apague ou importe. O escritor único (Web Locks, RN-75 segunda aba somente leitura) **não** está feito.
- **Relógio:** `src/platform/clock.ts` (`Clock`, `systemClock`, `createFakeClock`). A persistência e o domínio não leem hora: o caso de uso passa o carimbo (segundos desde 1970).
- **Testes da camada de dados:** `tests/unit/{db,decoders,settings-usage,storage-keys,channel,clock}.test.ts`, com `fake-indexeddb` (cada teste usa um `new IDBFactory()`). `fake-indexeddb` **não** reproduz aborto de upgrade, `blocked` nem várias abas (ARCHITECTURE seção 8); isso fica para o teste em Chromium real. Os títulos citam `RN-75a` (só a parte da gravação atômica; o regex da rastreabilidade não conta como `RN-75`): RN-75 segue em `trace-pending.json` porque a segunda aba somente leitura é de T-044.
- **Testes sem dependência:** `npm run test:unit-node` (`node --test`, precisa de Node com remoção de tipos nativa, 22.18 ou mais novo). Os dois testes existentes (`*.test.mjs`) continuam em `node:test`; testes novos do núcleo usam Vitest.

## Testes e rastreabilidade (T-005)
- **Vitest 5.1.2** (MIT), versão exata, `vitest.config.ts`: ambiente `node` (domain, interpreter, persistence), sem jsdom por enquanto, só `tests/unit/**/*.test.ts`. `npm run test:unit` roda `vitest run`. Cobertura (T-006): `@vitest/coverage-v8` 5.1.2 (MIT, versão exata igual à do Vitest, instalado com `--ignore-scripts`, autorizado por João no chat). `npm run test:coverage` mede `src/domain`, `src/interpreter` e `src/persistence` (a proposta entra quando viver nesses diretórios) e não mede `ui`, `app`, `pwa` nem `platform`; imprime texto e grava `coverage/coverage-summary.json` (pasta ignorada pelo Git). O alvo de 80% de linhas (G7) é só registro: não há `thresholds`, o comando não falha por limite. Limite conhecido: arquivos testados só por `node --test` (ex.: `type-catalog.ts`) aparecem com 0%, pois o provedor mede só a execução do Vitest. A suíte `coverage` em `docs/quality/test-commands.json` é `required: false`.
- **Formato de citação de RN (G6):** o ID `RN-NN` vai no **título** de `it`/`test`/`describe`, na mesma linha da chamada, ex.: `it('RN-02: arredonda 09:07 para 09:00', ...)`. Vários IDs no mesmo título valem (`RN-10 e RN-14`); faixa (`RN-01..RN-05`) não vale. ID em comentário ou no corpo não conta. Exemplo: `tests/unit/trace-citation.test.ts` (testa o leitor e não cita RN no título).
- **`npm run check:trace`** (`scripts/check-trace.mjs`, também chamado por `check:static`): fonte das RN = tabela de `docs/requirements/BUSINESS_RULES.md`; é **confirmada** a RN cujo status começa por "Confirmada" (inclui "Confirmada (conceito); limite = hipótese"; "Proposta", "Hipótese" e "Meta: Confirmada ...; contagem: Proposta" não bloqueiam até serem confirmadas). Falha quando uma RN confirmada não tem teste que cita o ID e não está na lista a cobrir. Procura em `tests/` (exceto `fixtures/`) arquivos `*.test.{ts,tsx,js,mjs,mts}`.
- **Lista "a cobrir":** `docs/quality/trace-pending.json` (dono: `qa-testing`). O script aceita a RN listada, mas imprime a contagem (hoje 43 de 49 confirmadas; T-014 cobriu RN-01, RN-02 e RN-08; T-015 cobriu RN-03, RN-04 e RN-09, e só parte de RN-05 e RN-66, que continuam pendentes). Falha também se a lista tiver RN que já tem teste, que não é confirmada ou que não existe (a lista só encolhe de forma honesta). **A T-088 (fechamento) falha se a lista não estiver vazia.**
- **Self-test:** fixtures em `tests/fixtures/static/trace/<regra>/{violation,clean}/` (regras `uncovered-confirmed-rn` e `stale-pending`), rodadas por `npm run check:static:selftest`.
- `docs/quality/test-commands.json` lista só comandos que existem e rodam: typecheck, build, static, static-selftest, ux, unit, unit-node e trace.

## Dependências (versões exatas, conferidas no registro npm em 2026-12-20)
| Pacote | Versão | Licença | Uso |
|---|---|---|---|
| `preact` | 11.3.0 | MIT | produção (UI) |
| `typescript` | 7.1.2 | Apache-2.0 | desenvolvimento |
| `vite` | 8.4.4 | MIT | desenvolvimento |
| `fake-indexeddb` | 6.2.9 | Apache-2.0 | desenvolvimento (testes de IndexedDB; sem dependências nem script de instalação; T-017, autorizado por João no chat) |
| `@playwright/test` | 1.66.1 | Apache-2.0 | desenvolvimento (E2E; traz `playwright` e `playwright-core`, ambos 1.66.1 Apache-2.0, sem script de instalação) |

O `.npmrc` usa `ignore-scripts=true` e `save-exact=true`. Os navegadores do Playwright NÃO são baixados: o E2E usa o Microsoft Edge instalado (`channel: 'msedge'`; para Chrome, troque o channel em `playwright.config.ts`). Sem o navegador, o E2E falha por ambiente, e isso não é verde. WebKit fica para T-008.

## Documentação
- [Contexto do projeto](PROJECT_CONTEXT.md)
- [Product Brief](docs/discovery/PRODUCT_BRIEF.md) · [PRD](docs/discovery/PRD.md) · [Roadmap](docs/discovery/PRODUCT_ROADMAP.md)
- [Arquitetura](docs/architecture/ARCHITECTURE.md) · [ADRs](docs/architecture/adr/README.md)
- [Readiness Gate](docs/readiness/README.md)
- [Changelog](CHANGELOG.md)

Este README é atualizado conforme o produto evolui. Ele nunca deve anunciar funcionalidade que
ainda não existe.
