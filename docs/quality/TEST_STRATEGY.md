# Estratégia de testes — RotinaFácil

> Departamento: `qa-testing` · Criado em 2026-12-20 · Área 7 (parte qualidade) · Só documentação: **nenhum teste foi escrito nem executado**; nenhum resultado é afirmado aqui.
> Restrições da pessoa (decisões confirmadas em `docs/readiness/USER_DECISIONS.md`) valem sobre este documento. Rótulos: **Fato** = vem de documento do produto; **Hipótese** = a medir ou verificar na construção.
> Fontes: PRD (RF-01..RF-29), `BUSINESS_RULES.md`, `NON_FUNCTIONAL_REQUIREMENTS.md`, `ARCHITECTURE.md` (seções 6, 7, 14, 19), `DATA_MODEL.md`, `SECURITY_REQUIREMENTS.md` (SEC-01..35).

## 1. Princípios e limites
- Prioridade por risco: perda de dados (RF-18/19, migração, apagar tudo), interpretador que "chuta" (RN-34), proposta que sobrepõe fixo (RN-04/05), segurança do arquivo importado, offline/atualização do SW.
- Cobertura de código não é métrica isolada: vale o mapeamento RN/RF -> teste (seção 4). Cada RN confirmada tem ao menos 1 teste que cita o ID **e o texto** da regra (ARCH 7, 14).
- Sem multi-tenancy, autenticação, pagamentos nem backend: não há testes de API HTTP, de contrato de serviço nem de autorização. "Contrato" aqui = contratos TypeScript entre camadas (`API_CONTRACTS.md`, C-1..C-6) e o formato do arquivo de exportação.
- Nenhum teste desativado, pulado ou "consertado" para passar sem registrar o motivo no relatório da execução.
- Dados reais da pessoa (frases do H3, exportações, prints) **nunca** entram no repositório público (D-24, SEC-27). Fixtures são fictícias.
- Testes em staging/produção, em terceiros ou agressivos: não previstos. Performance só no aparelho de referência, sem carga.

## 2. Pirâmide, ferramentas e escopo por camada
Ferramentas previstas em D-42 (confirmada; versões e licenças a conferir ao adicionar, com "sim"): Vitest, Playwright (Chromium; WebKit só como indicador, R11), axe-core, fake-indexeddb. Scripts Node próprios para camadas e tamanho. Tudo abaixo é **plano**.

| Nível | Ferramenta | Escopo | Peso |
|---|---|---|---|
| N1 Domínio puro | Vitest | RN em tabela: grade 15 min, calendário próprio (bissextos, virada de ano, 1970-2100), sobreposição, lacunas, limites RN-73 (borda e borda+1), tipos, tarefas, subrotina (30/31 itens), contagem de ajustes RN-28, relógio e semente injetáveis | Maior |
| N2 Interpretador | Vitest + corpus | Ver seção 3 | Maior |
| N3 Proposta (`propose`) | Vitest | Determinismo (mesma entrada e semente = mesma saída); embaralhar a entrada não muda a saída; os dois testes que citam o texto de RN-21(4)/RN-27 (ARCH 7, D-44); oráculo do PRD (Trabalho seg-sex 09-18, "Academia 1h 3x à noite" -> seg, qua, sex 18:00-19:00); "Não coube" com motivo e até 3 sugestões; nunca sobrepõe fixo nem remove nada; travadas intactas; "propor de novo" só muda horário no mesmo dia (D-44) e devolve "única disposição possível" quando cabe; fixture de custo máximo (NFR-02, medição, não bloqueante) |
| N4 Persistência | Vitest + fake-indexeddb | Transação atômica com falha injetada (RN-75), contadores de ID, decodificadores com registro corrompido (`INCONSISTENT_RECORD`), invariantes I-01..I-13, ida e volta de exportação, importação inválida sem alterar o banco, `apagar tudo` (unidade da verificação `oldVersion === 0`), cópia temporária (SEC-34, por estado) |
| N5 Persistência em navegador real | Playwright Chromium | O que o fake-indexeddb **não** reproduz: migração v1->v2 sintética (sucesso, falha injetada, `blocked` por 2ª aba, morte no meio), aborto de upgrade, apagar com 2 abas (e uma sem resposta), Web Locks/2ª aba somente leitura. Pré-requisito do desenho (ARCH 8) |
| N6 Lembretes e voz | Vitest, relógio e adaptadores falsos | RF-27/28/29 (09:00, 09:30, 10:00; parar ao concluir/sair do bloco/desligar; sem acúmulo; recarregar no mesmo intervalo; permissão negada e API ausente); voz: 4 caminhos de detecção, `start()` só por toque, nada persistido (SEC-15) |
| N7 UI/componentes | Vitest + DOM (a definir na construção) | Estados de cada tela (vazio, carregando, erro, sucesso, anotados nos 24 mockups), textos pt-BR do catálogo, `lang="pt-BR"`, erro por campo dos formulários, alternativa por toque/teclado ao arrastar. Hipótese: pode não precisar de biblioteca extra; qualquer dependência nova exige "sim" |
| N8 PWA/SW/offline | Playwright | Pré-cache só com os arquivos da lista; abrir offline com servidor que **realmente cai** (não só `setOffline`); atualização v1->v2 só por toque, 2 abas, edição pendente; build que não inicia -> `recover.ts`; pacote sob subcaminho (`base: './'`, manifesto, `scope`) |
| N9 E2E fluxos principais | Playwright, viewport 360 px | Seção 5 |
| N10 Acessibilidade | axe-core + roteiro manual | Seção 6 |
| N11 Segurança | Scripts + Playwright | Seção 7 |
| N12 Camadas e tamanho | Scripts Node | Regra de dependência (`ui` só `import type` do domínio), orçamento de 500 KB comprimidos (D-31; medido e registrado, não bloqueante) |
| N13 Aparelho real | Roteiro manual | Seção 9 |
| Performance | Medição pontual | NFR-01/02/03 no aparelho de referência: mediana de 10 execuções com modelo, Android e Chrome registrados. **Alvo, não bloqueante** (D-31/PRD); falha = registrar o valor e a pessoa decide |

Contrato: TypeScript estrito já cobre assinaturas; testes de contrato = teste de tipos nas fronteiras das camadas e fixtures de exportação por `schemaVersion` (`export-v1.json`, `export-v2-synthetic.json`).

## 3. Interpretador e corpus (H3, RN-35, D-26)
- Arquivo `tests/fixtures/interpreter-corpus.pt-BR.json` (**a criar na construção**), formato `{ corpusVersion, context, cases: [{ id, text, rules, expect: { items, questions, unparsed } }] }`. Mínimo 60 frases fictícias; falha por caso, com o ID da regra.
- Composição mínima (a distribuir): fixos (RF-03 a-g do PRD, dias "de X a Y", listas, "todo dia", "fins de semana", "dias úteis", "meio-dia", "meia-noite", "e meia"), atividades (RF-04: 2h/semana = 2x60, "só à noite" = restrição, "30 minutos todo dia"), subrotina (RF-26, no mínimo 5 frases "dentro de ...: a, b, c"), tarefas, prioridade (RN-15), **negativos obrigatórios** ("às 6" e "10h" sozinhos perguntam; frase fora do vocabulário -> `unparsed`; sem duração -> pergunta; plantão que cruza a meia-noite -> par RN-66; "9h07" -> 09:00 com aviso de arredondamento).
- Critério: **100% do corpus passa** (regressão, PRD). É diferente da meta **H3 >= 80%** (D-09/D-26): H3 mede frases **reais** da pessoa (mínimo 20, "entendida" = confirma sem editar após no máximo 1 pergunta), marcadas automaticamente pela revisão (D-36) e lidas em "Meu uso". As frases reais ficam em `local/`, fora do Git. O percentual de H3 é desconhecido até a pessoa usar; a estratégia só garante o instrumento (RF-23) e o teste do contador.
- Propriedades: nunca chuta (para toda entrada fora do vocabulário, `items` não contém campo "deduzido" sem regra); `interpret` é pura (mesma entrada, mesma saída); frase de 2000 caracteres e 51 itens tratados conforme RN-73; entrada vazia e só espaços; acentos e maiúsculas; mapa de posições (`span`) aponta para o trecho certo.
- Tempo: NFR-01 (< 200 ms) é medição no aparelho, não bloqueante.

## 4. Matriz RF -> teste (rastreabilidade)
Níveis: N1 domínio, N2 interpretador/corpus, N3 proposta, N4/N5 persistência, N6 lembretes/voz, N7 UI, N8 PWA, N9 E2E (fluxos E-xx, seção 5), N10 acessibilidade, N11 segurança, M = manual em aparelho (seção 9). "D-xx" = decisão da qual o caso depende.

| RF | Prio. | Testes previstos | Observação |
|---|---|---|---|
| RF-01 | M | N2 (limites 1/2000 caracteres, 50 itens), N7 (mensagem de limite), N9 E-01 offline | RN-73 |
| RF-02 | S | N6 (detecção, sem rede/negada/sem suporte desabilita com a linha explicativa; sem `start()` fora de toque), N11 SEC-15/16/32; **M V4** para voz real | Voz fora do offline automatizado |
| RF-03 | M | N2 corpus (a-g do PRD), N1 horários RN-34 | D-22, D-26 |
| RF-04 | M | N2 corpus (todos os exemplos do PRD), N1 divisão 2h = 2x60 | D-23 |
| RF-05 | M | N7 cartões com trecho de origem e avisos, N9 E-02 (nada gravado antes de "Confirmar"; confirmar 8 itens = 1 passo de desfazer) | RN-64 |
| RF-06 | M | N1 (início >= fim, 15 min a 8 h, fim 24:00, duplicado), N7 formulário só com múltiplos de 15 | RN-05 |
| RF-07 | M | N1 lacunas sobre a união dos fixos, N3 nunca sobrepõe fixo | RN-03/04/09 |
| RF-08 | M | N3 (oráculo, determinismo, limites do dia, intervalo 0/15/30), N9 E-03; desempenho: medição NFR-02 | D-29, D-44 |
| RF-09 | M | N3 ("Não coube", "2 de 3 couberam", até 3 sugestões), N7 | RN-22..24 |
| RF-10 | M | N1 validações (fixo bloqueia; sessão sobre sessão confirma; fora do dia confirma; intervalo = aviso), N7 alternativa por toque/teclado, N9 E-03, contagem RN-28 em N1 | D-25, D-35 |
| RF-11 | S | N3 semente, "única disposição possível", N1 contador congelado ao aceitar, N9 E-03 | RN-26/27 |
| RF-12 | M | N1 (máx. 10 tipos, "Outros" não removível, janelas editáveis), N4 reatribuição ao remover (D-49 pendente), N9 E-07 | D-19 |
| RF-13 | M | N7 estados, N9 E-03 a 360 px sem rolagem horizontal, coluna >= 44 px, texto >= 12 px (medidos no DOM), N10 | RN-33, RN-43 |
| RF-14 | M | N7, N9 E-04 (hora atual com relógio falso, "Adicionar aqui", alvos 44 px) | |
| RF-15 | M | N1 (horário só em lacuna, pendentes, descarte; 90 dias com aviso de 7 dias por relógio simulado), N4 reordenar, N9 E-05 offline | D-18 |
| RF-16 | M | N1 ("só esta ocorrência" = só a semana exibida; "todas" = atual e futuras; passadas intactas; par de meia-noite; sessões viram "precisa reajustar"), N4, **N9 E-11** | D-21, D-28 |
| RF-17 | S | N1 histórico de 20 passos, aviso 10 s (relógio falso), desconto de ajuste, **N9 E-11** | RN-28 |
| RF-18 | M | N4 (atômico, falha injetada, armazenamento cheio avisa sem apagar), N5 (2ª aba somente leitura), N9 E-08 (reabrir), **M V7 (persist)** | RN-75; iPhone em V1/V3 |
| RF-19 | M | N4 ida e volta byte a byte (`export-v1.json`, `export-max.json`), N11 fixtures hostis, N9 E-06; **M V2** | RN-71, D-45 |
| RF-20 | M | N8 (offline, instalável: manifesto, ícones, `scope`), N9 E-08; **M V1, V8, V9** | HTTPS só em localhost até D-07 |
| RF-21 | S | N1 (itens fora do novo limite sinalizados, não movidos), N7, **N9 E-12** | |
| RF-22 | S | N9 E-01 (estado vazio, 3 frases de exemplo, convite de instalação em iPhone/Safari simulado por user agent; real em M) | |
| RF-23 | C | N1 contadores (semanas aceitas, ajustes, H3), N4 entram na exportação, N7 "Meu uso" | D-36 |
| RF-24 | M | N1 relógio simulado 14 dias (adiável, alterável), N7 aviso do iPhone; **M V3** | D-27, D-45 |
| RF-25 | M | N1 (CRUD, 1-80 caracteres, 30 itens ok e 31º recusado, estado sobrevive à virada de semana), N4, N9 E-09 | RN-77/78/83 |
| RF-26 | S | N2 corpus (5+ frases "dentro de ..."), N7 revisão antes de gravar | RN-79 |
| RF-27 | M | N6 (com relógio falso), N9 E-09; **M V5** | RN-80 |
| RF-28 | S | N1/N7 (lista fechada 15/30/45/60), N4 exportação, N6 estados da permissão, **N9 E-12** | D-41 |
| RF-29 | M | N6 (permissão negada, API ausente, no máximo 1 lembrete por intervalo, badge ou contagem no ícone); **M V5, V6** | RN-82 |

Regras RN sem RF dedicado (RN-01..RN-84): rastreadas por ID nos testes N1; a matriz RN -> teste será gerada por script que lê os IDs citados nos nomes dos testes e falha se uma RN confirmada não tiver teste (portão G6, seção 8). RN propostas pendentes não bloqueiam até a confirmação. **A confirmar (decisões pendentes):** a linha de RF-12 (remoção de tipo e reatribuição) depende de D-49 e o caso "cópia de segurança apagada após sucesso" de RF-18/SEC-34 depende de D-50; esses casos entram só quando D-49/D-50 forem confirmadas, e E-07 cobre apenas o que já é regra confirmada.

## 5. E2E dos fluxos principais (Playwright, Chromium, 360x640)
| ID | Fluxo | Cobre |
|---|---|---|
| E-01 | Abrir vazio -> escrever a rotina fixa -> revisar -> confirmar (offline) | RF-01, 03, 05, 22 |
| E-02 | Frase ambígua ("academia às 6") -> pergunta -> resposta -> revisão; frase não entendida -> "Não entendi" -> cadastro manual | RF-05, 06 |
| E-03 | Montar semana -> ver "Não coube" -> ajustar por toque -> travar -> propor de novo -> aceitar | RF-08..11, 13 |
| E-04 | Visão do dia, lacuna "Adicionar aqui" | RF-14 |
| E-05 | Tarefas do dia, reordenar, pendentes, mover para hoje | RF-15 |
| E-06 | Exportar -> apagar tudo (2 abas) -> importar -> conteúdo igual; arquivo inválido não altera nada | RF-19, SEC-28 |
| E-07 | Tipos: criar, renomear, remover em uso (escolher destino) | RF-12 |
| E-08 | Fechar e reabrir; servidor cai; atualização v1->v2 por toque; build que não inicia | RF-18, 20, SEC-13 |
| E-09 | Subrotina: criar por texto, marcar, lembrete a cada 30 min (relógio falso), permissão negada | RF-25..29 |
| E-10 | Percurso das 24 telas sem `securitypolicyviolation` e sem requisição de outra origem | SEC-03/04 |
| E-11 | Editar e remover item fixo/atividade ("todas" x "só esta ocorrência"; passadas intactas), desfazer (inclui o aviso de 10 s e o desconto de ajuste); remoção não perde dados fora do escopo escolhido | RF-16, RF-17 |
| E-12 | Configurações: mudar o intervalo de lembrete (15/30/45/60) e o limite do dia; itens fora do novo limite são sinalizados, não movidos; valores sobrevivem a recarregar e entram na exportação | RF-21, RF-28 |

Relógio, semente e armazenamento são controlados pelo teste. Falha: reprodução por passos + trace do Playwright (sem dados reais).

### 5.1 E2E com o servidor desligado (N8, T-065)
Faixa: `tests/e2e/pwa-*.spec.ts` (projeto `chromium`, dentro de `npm run test:e2e`; exige `npm run build`). O app abre sob subcaminho em perfil persistente, o service worker assume, o servidor próprio do teste é encerrado e, nos fluxos, o navegador também fica sem rede. Relógio fixo, dados fictícios. Apoio comum em `tests/e2e/pwa.ts`. Não é o app instalado em janela própria, nem aparelho real, nem o modo avião de um telefone (seção 9).

| RF | Sem servidor | Onde |
|---|---|---|
| RF-06 a RF-11 | Formulário, fixos reservados, montar, "Não coube", mover, propor de novo, aceitar | `pwa-flows` |
| RF-12 | Criar tipo, usá-lo num item e filtrar a semana. Renomear e remover com destino só em `types.spec` (rede cortada, sem service worker) | `pwa-flows` |
| RF-13, RF-14 | Grade da semana (sem as medidas de tela, que ficam em `week.spec`), dia e "Adicionar aqui" | `pwa-flows` |
| RF-15, RF-16 | Tarefas (criar, reordenar, concluir, remover, pendente para hoje); editar e remover "só esta ocorrência". "Todas" só em `edit-remove.spec` | `pwa-flows` |
| RF-17 | Só o "Desfazer" que já existe (ajuste e tarefa); o aviso de 10 s e o histórico são de T-082 | `pwa-flows` |
| RF-18 | Recarregar, fechar e abrir janela, segunda janela só leitura. Armazenamento cheio só em `storage.spec` | `pwa-flows` |
| RF-19, RF-24 | Exportar, apagar tudo, importar, lembrete | `pwa-offline` |
| RF-20 | Abrir sem servidor, cache igual ao pacote, sem `eval`, `new Function` ou `importScripts` no `sw.js` | `pwa-flows`, `pwa-package` |
| RF-23 | Só a tela "Meu uso" base (armazenamento). Contadores e taxa na tela são de T-049 | `pwa-flows` |

Não cobertos: RF-01, RF-03 a RF-05 (entrada por texto removida por D-81) e RF-02 (voz, removida por D-81); RF-21 (T-081), ainda não feita; RF-22 e o convite de instalação (T-068) estão em `first-run.spec.ts` (instalação simulada; aparelho real pendente); RF-25 a RF-29 fora do escopo de T-065. Atualização v1->v2 e build que não inicia (E-08) são de T-066 e T-067.

## 6. Acessibilidade (WCAG 2.2 AA, D-32, NFR-08)
- **Automático (axe-core nas 24 telas e nos estados principais):** zero violações de impacto `serious`/`critical`; nenhum controle sem nome acessível; `lang="pt-BR"`; contraste das combinações cor/ícone da paleta fechada calculado em teste (as estimativas dos mockups devem ser **reverificadas**, Área 3).
- **Verificações próprias:** alvos >= 44 px, texto >= 12 px, zoom de texto a 200% sem perda de função, informação nunca só por cor (tipo = cor + ícone + nome; fixo sólido x sessão tracejada), alternativa por toque e teclado a toda ação de arrastar, foco visível e ordem de foco, modais com foco preso e devolução do foco.
- **Manual:** roteiro com TalkBack (Android) nos fluxos E-01, E-03, E-06 e E-09; leitura do cartão de revisão e da grade da semana. **A conformidade WCAG 2.2 AA não é afirmável só com axe**; só se declara após o roteiro manual registrado.

## 7. Segurança, CSP e importação hostil
Cada SEC verificável tem teste previsto (itens B bloqueiam o primeiro deploy, conforme `SECURITY_REQUIREMENTS.md`):
| SEC | Teste |
|---|---|
| 01, 09 | `check-sinks.mjs` (inclui `sw.ts`); E2E com nome `<img onerror=...>` vira texto; chave extra/faltante na importação |
| 02, 03 | Teste de build: `<meta>` CSP é o primeiro filho do `<head>` e idêntica à especificada; E2E sem violação (E-10) |
| 04, 30 | Todas as requisições do E2E são de mesma origem; sem telemetria/cookies |
| 05 | E2E em iframe de mesma origem e de outra origem não renderiza; confirmação do "apagar" com `Cancelar` padrão |
| 07 | Decodificador com registro corrompido; mensagem inválida do `BroadcastChannel` ignorada |
| 08, 10, 14 | `tests/fixtures/hostile/`: maior que o limite, string de 10 MB, `__proto__`/`constructor.prototype` em vários níveis, tipos trocados, `colorId` = `red;background:url(x)`, `1e309`, minuto 7, `2026-02-30`, caracteres de direção, HTML/`<script>` em nomes. Resultado esperado: rejeitada, **banco idêntico antes e depois**, mensagem curta com `path` e sem o valor |
| 11, 34 | Importação em duas fases com falha em cada estado (cópia gravada, substituição, verificação); cópia apagada após sucesso verificado |
| 12, 13 | Cache Storage `rf-*` só com URLs do pré-cache; `postMessage` inválido ignorado; `recover.ts` nunca apaga o IndexedDB |
| 15, 16, 17, 32 | Sem `start()` fora de toque; nada de áudio/transcrição persistido; nenhuma chamada a `requestPermission` sem toque; sem pedido de permissão na abertura |
| 18..23 | Scripts de CI: `npm ls --omit=dev` só com a lista aprovada; `.npmrc ignore-scripts`; `npm audit --omit=dev --audit-level=high`; busca por `pull_request_target` e `uses:` sem SHA; `check-icons.mjs` falha com SVG malicioso de teste |
| 24..27 | Varredura de segredos e de `rotinafacil-*.json` fora de `tests/fixtures/`. Depende de SEC-25 ser executada (ação restrita; "sim" na hora) |
| 28, 29, 31, 33, 35 | "Apagar tudo" (inclui falha parcial, aba travada, "Limpar dados do site" como última saída); frases obrigatórias nas telas 24, 16 e recuperação (lista fixa no teste); privacidade (D-52, pendente) |
Fora do escopo por desenho: DAST, Trivy, MASVS, testes de autorização (sem servidor, contêiner ou login). SEC-06 e SEC-22 (origem compartilhada, proteção da `main`) são verificações **manuais** da configuração do GitHub, a registrar em relatório.

## 8. Critérios de entrada, saída e portões do CI
**Entrada (para testar uma tarefa):** critérios de aceite do RF/RN citados na tarefa; estágio `development` com Readiness Gate aprovado (regra da Factory); fixtures da camada disponíveis; sem dependência nova sem "sim".
**Saída (tarefa pronta para revisão):** testes do escopo da tarefa passam e citam RF/RN/SEC; nenhuma suíte pulada sem motivo registrado; tipos sem erro (lint só se aprovado, ver G1); `/saas-test` registrado no commit testado; revisão por outro agente; mesclagem conforme D-30.
**Saída (primeiro deploy / release):** todos os itens "B" de SEC verificados; N5 (migração em Chromium real) e E-08 verdes; axe sem `serious`/`critical`; V1, V2, V8 e V9 registrados **ou** limitação declarada na tela e no relatório (V1-V3 só afetam iPhone, ver D-57); falha conhecida aceita só com decisão registrada da pessoa. **Ordem (G1 da revisão da Área 7):** V1, V2, V8, V9 e o ensaio de rollback acontecem no **deploy de ensaio** (D-62, `INFRASTRUCTURE_PLAN.md`), que precede o deploy valendo; o deploy de ensaio exige só a parte automatizada desta saída (B de SEC, N5, E-08, axe) mais a saída da fase 1 do checklist, e o deploy valendo exige os registros manuais completos.

**Portões previstos (todos "a criar", nenhum existe hoje):**
| # | Portão | Tipo |
|---|---|---|
| G1 | Tipos (`tsc --noEmit`). **Lint: fora do plano** (nenhuma ferramenta de lint está nas decisões, D-42); só entra se a pessoa aprovar a dependência (proposta, "sim" na hora). Até lá, `check:static` cobre as regras que importam (camadas, sinks) | Bloqueia |
| G2 | N1-N4, N6 (Vitest) 100% passando | Bloqueia |
| G3 | Corpus do interpretador 100% | Bloqueia |
| G4 | Camadas (`check-layers`), sinks, ícones, CSP de build, `npm audit` alto/crítico, lista de dependências | Bloqueia |
| G5 | Playwright E2E + N5 + N8 passando | Bloqueia |
| G6 | Rastreabilidade: toda RN confirmada tem teste que cita o ID. Comando: `npm run check:trace` (script Node próprio, a criar) e também chamado por `check:static` | Bloqueia (D-56) |
| G7 | Cobertura de linhas do núcleo (domain, interpreter, propose, persistence): **alvo >= 80%** (NFR-15, hipótese). Não mede UI. Valor medido registrado; se bloqueia, ver D-56 | Alvo |
| G8 | axe: zero `serious`/`critical` | Bloqueia (D-56) |
| G9 | Tamanho (500 KB comprimidos) e tempos (NFR-01/02/03) | Informativo, registra o medido |
| G10 | WebKit (Playwright) | Informativo (R11): não substitui iPhone |

**G10, como rodar (T-008):** `npm run build` e `npm run test:webkit` (suíte `webkit`, `"required": false`; projeto `webkit` de `playwright.config.ts`, separado do `chromium` obrigatório). Saída 0 passou; 1 rodou com falha; 2 **não executado** (sem o navegador, sem `dist` ou ambiente), nunca conta como aprovação. O CI não roda. `install.spec.ts` fica fora (abre o próprio Chromium). **O WebKit do Playwright não substitui o Safari do iPhone (R-03):** um resultado verde não verifica V1 a V8.

**Primeira execução (2026-12-23, Windows):** 76 passaram e 40 falharam. 32 falharam só no fim, por violação de CSP (`style-src-elem`) causada pelo estilo que o próprio Playwright injeta no WebKit ao fotografar a tela (conferido: o app carregado não gera violação; cada `screenshot` gera uma): limitação da ferramenta. As outras 8 **não têm causa confirmada** (a investigar; nada foi corrigido):
- `shell` (Tab não foca o link) e `tutorial` (foco não volta ao botão "Rever o tutorial"): hipótese de comportamento padrão do WebKit;
- `my-use` ("Proteção concedida") e `storage` (`persist()` não contado): hipótese de o substituto de `navigator.storage.persist` do teste não valer no WebKit;
- `adjust` e `e03`: estouraram 30 s ("Desfeito." não apareceu em `e03`);
- `home` (virada da noite: relógio fixado não refletido na tela) e `types` (diálogo de remover não fechou): **possíveis defeitos do app**, a reproduzir.
SonarQube não é previsto (custo e complexidade; COMPLEXITY_POLICY); a decisão fica com a pessoa se quiser.
Testes instáveis: nova execução não vale como correção; instável é registrado e investigado, nunca repetido até passar.

## 9. O que só pode ser manual em aparelho real
Nada abaixo foi executado. Cada item só vira "verificado" com: aparelho e modelo, versão do sistema e do navegador, data, passos, resultado, evidência. Antes de afirmar qualquer texto das telas que dependa deles, o texto fica cauteloso (ARCH 19).

| ID | Aparelho | Roteiro (passos) | Resultado esperado / o que decide |
|---|---|---|---|
| V1 | iPhone (Safari e PWA instalado) | 1. No Safari, cadastrar 1 fixo e 1 tarefa. 2. Exportar. 3. Adicionar à Tela de Início. 4. Abrir o app instalado. | Aparecem os dados do Safari? Se não, armazenamento é separado: texto da tela 02 "instale antes de cadastrar" passa a fato |
| V2 | iPhone instalado | Baixar arquivo (`<a download>`), escolher arquivo (`<input type=file>`), compartilhar (Web Share com arquivo), copiar texto do JSON; importar de volta | Cada caminho funciona ou não; se nenhum, exportar/importar fica bloqueado nesse alvo (R16) |
| V3 | iPhone instalado | Cadastrar, não abrir por mais de 7 dias, abrir | Dados sobrevivem? Decide a mitigação de R1 |
| V4 | Android Chrome (e iPhone) | `pt-BR` local disponível? `install()`? Ditar 10 frases do corpus; comparar transcrição | Registrar qualidade; alimenta H3 e o texto da voz (SEC-16) |
| V5 | Android e iPhone instalados | Permitir avisos; bloco do tipo ativo com pendentes; observar com app aberto, em segundo plano e fechado | Quando o aviso chega; texto genérico na tela de bloqueio (D-47) |
| V6 | Android e iPhone instalado | Badge com contagem de pendentes | Existe e atualiza? Senão, só contagem no ícone dentro do app |
| V7 | Cada aparelho | Uso real e leitura de "Meu uso" | `persist()` concedido ou negado |
| V8 | Android e iPhone instalados | Publicar v2; atualizar por toque; duas janelas; app que nunca fecha | Sem perda de edição; sem aba antiga gravando |
| V9 | GitHub Pages (no deploy de ensaio, D-62) | `Cache-Control` do `sw.js`, minutos de Actions, ambiente restrito à `main`, republicar commit antigo (e `workflow_dispatch`), tempo do revert até o ar, revert após migração (D-63) | Confirma hipóteses de ARCH 10/13 (precisa do "sim" para ativar o Pages e criar o ambiente real) |
Dependência de V1-V3, V8 e V9: só podem ser feitos após o "sim" do deploy de ensaio (precisam de HTTPS acessível); usar perfil de navegador separado e apagar os dados do site depois, para não misturar com dados reais (V3 e V8 usam uso real).
Complementos manuais: modo avião (RF-20, todos os fluxos exceto voz); TalkBack; 360 px real e zoom 200%; medição NFR-01/02/03 e do primeiro carregamento no Android de entrada (modelo ainda **desconhecido**, bloqueia a medição, ver D-57).
Matriz mínima (D-31): Chrome Android e Safari iPhone, 2 últimas versões principais estáveis no dia do teste; desktop apenas para desenvolvimento. Seção Mobile da Factory não se aplica (produto é PWA, sem app nativo, D-01); Maestro/Detox/XCUITest não se aplicam.

### 9.1 iPhone: V1, V2 e V3 não verificados (T-073, D-57)
Registro de 2026-12-24. A pessoa informou que não tem iPhone. Nenhum passo foi executado em iPhone: não há aparelho, versão, resultado nem evidência.

| ID | O que fica em aberto | Situação | Risco |
|---|---|---|---|
| V1 | Armazenamento do app instalado, separado ou não do Safari | **não verificado** | R-02, R-03 |
| V2 | Baixar arquivo, escolher arquivo, compartilhar e copiar o texto | **não verificado** | R-03 |
| V3 | Dados após 7 dias sem abrir | **não verificado** | R-02 |

- Os textos do app sobre iPhone (tela 02, lembrete de exportar de T-062, "Sobre" de T-084, termos, "Meu uso" e lembretes) continuam **hipótese**: usam "pode" ou dizem que não foi testado. Instalação, uso sem internet, avisos e número no ícone no iPhone também não foram verificados.
- O WebKit do Playwright (G10) e o user agent de iPhone simulado nos E2E **não substituem** o aparelho: nenhum resultado deles verifica V1, V2 ou V3.
- Alternativa registrada, sem data: iPhone emprestado, com o roteiro da tabela acima (seção 9), dados fictícios, apagados depois. V3 exige 7 dias de espera.

## 10. Dados de teste, fixtures e ambientes
| Fixture (a criar na construção) | Uso |
|---|---|
| `tests/fixtures/interpreter-corpus.pt-BR.json` | N2, seção 3 |
| `tests/fixtures/export-v1.json`, `export-max.json` | Ida e volta; limites RN-73 (156 semanas, 60 fixos, 40 atividades, 100 sessões/semana, 1000 tarefas, 30 itens por tipo), com sobreposições e `needsReadjust`; mede o tamanho para recalibrar o limite de 25 MB |
| `tests/fixtures/export-v2-synthetic.json` + esquema v2 fictício | Migração em Chromium real |
| `tests/fixtures/hostile/*` | Seção 7 |
| Cenário de desempenho (15 fixos, 10 atividades, 30 sessões) | NFR-01/02, mesma fixture versionada |
Todos fictícios e gerados por script quando grandes. Relógio, semente e fuso fixos (hora local, semana na segunda, D-17). Ambientes: local (Node + Chromium do Playwright) e CI do GitHub Actions (hipótese; `pages.yml` job `build` antes de `deploy`, D-24/D-30). Aparelhos reais para a seção 9. Sem staging, sem produção, sem dados reais. O pacote publicado sob subcaminho é testado servindo a `dist` em subcaminho local.

## 11. Como o /saas-test usa isto
O `/saas-test` roda as suítes listadas em `docs/quality/test-commands.json`, grava `.factory/test-runs/<data>.json` com o commit testado e o fim da saída. Formato: lista (executável + argumentos); só `npm`, `npx`, `node` etc.; argumentos só com letras, números e `. _ / \ - : = , @ % +`; `unit` obrigatória, as demais com `"required": true`; saída 0 passou, 1 falhou, 2 sem configuração válida. **O arquivo hoje está vazio (`"suites": {}`) de propósito: os comandos abaixo ainda não existem** e só entram no JSON na construção, quando o `package.json` e os testes existirem (senão o `/saas-test` falharia por configuração, não por defeito).

Comandos previstos, **a criar na construção** (nomes sujeitos ao `package.json` real):
| Suíte | Comando previsto | Obrigatória |
|---|---|---|
| `unit` | `npm run test:unit` (Vitest: N1-N4, N6, corpus) | sim |
| `typecheck` | `npm run typecheck` | sim |
| `static` | `npm run check:static` (camadas, sinks, ícones, lista de dependências, CSP de build, `pull_request_target` e `uses:` sem SHA, `.npmrc`, rastreabilidade G6 via `check:trace`) | sim |
| `e2e` | `npm run test:e2e` (Playwright: N5, N8, N9, N10 axe) | sim |
| `audit` | `npm run audit:prod` | sim |
| `coverage` | `npm run test:coverage` | informativa |
Cada comando de uma só palavra de script evita caracteres proibidos. Browsers do Playwright e dependências exigem "sim" da pessoa (ADR/D-42). `/saas-test` roda no local; o CI repete as mesmas suítes (um conjunto só de comandos). **Pré-requisito:** a suíte `e2e` precisa dos browsers do Playwright instalados (download, "sim" de D-42); sem eles o `/saas-test` falha **por ambiente**, e o relatório deve dizer isso, não tratar como defeito do app. O manual (seção 9) fica fora do `/saas-test`: o resultado entra em relatório com a evidência.

## 12. Relato de execução e falhas
Relatório por execução: commit, data, comando, suítes, resultados, o que foi pulado e por quê, tamanho medido, aparelho (se manual). Falha: passos de reprodução, esperado x obtido, RF/RN/SEC afetado, severidade. O parecer de qualidade da release só é emitido depois das execuções; este documento **não** é parecer e não afirma que algo passa.

## 13. Riscos e limitações desta estratégia
- Playwright WebKit difere do Safari do iPhone (R11): conforto falso se tratado como prova.
- `fake-indexeddb` não reproduz `blocked`/aborto: por isso N5.
- Sem pessoas usuárias além da autora: H2/H3 são autorrelato e contador local; sem validação estatística.
- Modelo do aparelho de referência desconhecido: metas de tempo continuam hipóteses.
- Ferramentas de teste ainda não instaladas nem com versão conferida (ARCH 18).
- Decisões pendentes que mudam este plano: **D-56** (portões bloqueantes e cobertura, G6/G7/G8), **D-57** (aparelhos disponíveis; sem iPhone, V1-V3 "não verificado"), **D-62** (deploy de ensaio, onde V1-V3, V8, V9 e o ensaio de rollback acontecem) e **D-63** (sem rollback por revert após mudança de esquema; o caso "revert após migração" entra no ensaio).
- D-48, D-49, D-50 (pendentes) afetam casos de limite, remoção de tipo e cópia temporária; os testes dessas regras só entram quando confirmadas.
