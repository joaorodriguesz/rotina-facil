# Resumo de passagem entre áreas — RotinaFácil

> Criado em 2026-12-20. Cada área, ao fechar, acrescenta sua seção com **no máximo 15 linhas**: decisões, números-chave e onde está cada coisa.
> Os agentes das áreas seguintes leem este resumo primeiro e abrem só os documentos de que precisam.
> Economia de tokens: ver a skill `/saas-create`, seção "Economia de tokens".

## Área 1 — Negócio e mercado
- Produto: mini agenda inteligente mobile-first (PWA), pessoal, gratuita, offline; sem monetização nem pagamentos (D-02).
- Persona única: a própria pessoa. Sem entrevistas nem usuários reais: registrado como risco/limitação, nada de validação inventada.
- Critério de sucesso: uso pessoal contínuo; limiar sugerido (3 de 4 semanas) pendente em D-08.
- MVP: texto/voz -> interpretação local por regras -> proposta de horários livres -> ajuste; semana/dia; rotinas por tipo; dados só no aparelho.
- Fora do MVP: login, sincronização, backend, notificações push, integração com calendários, IA em nuvem, apps nativos.
- Custo esperado: R$ 0 (hospedagem ainda indefinida, D-07).
- Concorrentes (preços US$, 2026-12-20): Motion US$ 19-29/mês; Reclaim grátis limitado, US$ 10-15; Todoist grátis, Pro US$ 5; Sunsama US$ 17 sem grátis; Structured Pro variável. Google Agenda já agenda tarefas.
- Mercado: celular em 99,5% dos domicílios com internet (IBGE 2021); tamanho de mercado desconhecido, não estimado.
- Risco técnico-chave: Web Speech API tem disponibilidade limitada e pode usar servidor; digitação sempre completa.
- Onde: `docs/discovery/` (PRODUCT_BRIEF, MARKET_RESEARCH, COMPETITOR_ANALYSIS, BUSINESS_VALIDATION). Decisão nova: D-08 em `USER_DECISIONS.md`.

## Área 2 — Requisitos e regras
- PRD: 24 requisitos RF-01..RF-24 (corrigido após revisões de arquitetura e QA). Must: texto, interpretador, revisão, cadastro manual, reserva, montar semana, "Não coube", ajuste, tipos, semana, dia, tarefas, editar/remover, persistência, exportar/importar, PWA offline, lembrete de exportar (RF-24). Should: voz, propor de novo, configurações, onboarding, desfazer. Could: RF-23.
- Regras: 53 regras em `docs/requirements/BUSINESS_RULES.md`; IDs por tema, não contíguos (RN-01..09, 10..15, 20..28, 30..35, 40..43, 50..54, 60..66, 70..76). Confirmadas: D-11..D-23. Propostas (D-25..D-29): RN-15, 21, 27, 28 (contagem), 34, 35, 65, 72, 73, 76.
- Números-chave: grade 15 min (interpretador arredonda com aviso; formulário só oferece múltiplos), dia ativo 06-22, sessão 15 min a 8 h, divisão automática até 90 min ("2h/semana" = 2x60), máx. 7 sessões, 10 tipos, lembrete de exportar a cada 2 semanas.
- Proposta: gulosa e determinística, desempate fixo, "propor de novo" por semente; nunca remove fixos; o que não cabe vai a "Não coube". Janela = preferência; só vira restrição com "só/somente/apenas/exclusivamente".
- Interpretador nunca chuta (horário ambíguo pergunta, RN-34); corpus `tests/fixtures/interpreter-corpus.pt-BR.json` (60+ frases) a criar na construção.
- Dados: semanas são gravadas ao ter proposta/edição/aceitação; exportação JSON `schemaVersion` 1; voz é a única exceção a offline/privacidade (precisa de rede).
- Referência de testes: Android de entrada com Chrome atual, 360 px; metas de tempo (200 ms, 1 s) são alvos não bloqueantes, ainda sem medição.
- Subrotina (D-38): RF-25..RF-29 e RN-77..RN-84 (checklist por tipo, criação por texto/voz, lembrete a cada 30 min com bloco do tipo ativo, config por tipo). Sem duração/cronômetro (futuro, RN-83).
- Para a área 4 (hipótese): sem push, notificações só confiáveis com app aberto/instalado; iPhone exige PWA instalado; fallback = lembrete dentro do app + badge (RN-82). Verificar Notification API, service worker e badge.
- Pendente (pessoa): D-07 hospedagem; PWA, offline e voz exigem HTTPS ou localhost (G1 de arquitetura segue aberto). Decisões novas D-25..D-29 pendentes.
- Para UX: telas = entrada texto/voz, revisão, semana, dia, tarefas, Não coube, formulário, tipos, configurações, exportar/importar, lembrete, meu uso, onboarding/instalação iPhone.
- Para arquitetura: NFR detalhado ainda não escrito; formato JSON e interface do interpretador a definir.

## Área 3 — UX/UI
- Spec: `docs/ux/UX_UI_SPECIFICATION.md` (9 jornadas, 24 telas numeradas, princípios de design minimalista, tabela de ícones e licença, acessibilidade). Fluxo: `docs/ux/diagrams/screen-flow.drawio` (24 telas, 2 inícios, 72 setas). Revisão sre-operations resolvida: `docs/ux/reviews/AREA3_REVIEW_sre-operations.md`.
- Mockups: cobertura = **todas** (D-03), 24 HTML em `docs/ux/mockups/` + `index.html`, ícones SVG em `mockups/assets/icons/`; dados fictícios; cada um tem anotação de estados (vazio, carregando, erro, sucesso). Prints: não gerados (agente sem shell); rodar `node scripts/lib/mockup-screenshots.mjs rotina-facil` na Factory.
- Navegação: barra inferior Semana · Dia · [+ Adicionar] · Tarefas · Mais; Mais = Tipos, Configurações, Exportar/importar, Meu uso, Instalar, Boas-vindas.
- Telas: 01 Boas-vindas, 02 Instalar, 03 Entrada texto/voz, 04 Voz, 05 Pergunta, 06 Revisão, 07 Semana, 08 Dia, 09 Não coube, 10 Ajustar, 11 Remover, 12 Cadastro manual, 13 Tarefas, 14 Tipos, 15 Configurações, 16 Exportar/importar, 17 Lembrete, 18 Meu uso, 19 Estados, 20 Mais, 21 Subrotina de um tipo, 22 Criar itens da subrotina, 23 Lembrete da subrotina, 24 Apagar todos os meus dados (a partir de 16).
- Subrotina (D-38/D-39): lista de checagem por tipo; abre pelo cartão do tipo no Dia (08), por Tipos (14) e atalho em Tarefas (13); itens por texto/voz passam pela revisão (22); lembrete a cada 30 min como faixa no topo de Semana/Dia (23) e, se permitido, notificação; configuração por tipo em 15; estado degradado sem permissão/app fechado (RF-29).
- Design (direção da pessoa): minimalista e intuitivo, uma ação por tela, cor só por tipo, ícones Font Awesome Free (CC BY 4.0, atribuição obrigatória no app, D-40), sem emojis.
- Visual: cor + ícone + nome por tipo; fixo sólido, sessão tracejada, travada = cadeado, conflito = triângulo; alvos de 44 px; a 360 px a coluna do dia da semana tem cerca de 45 px (blocos pequenos só com ícone, toque abre o ajuste).
- Ajuste por toque é o caminho principal; arrastar é opcional (D-35). Sem tema escuro no MVP (D-37).
- Para arquitetura/engenharia: estado “segunda aba somente leitura”, “nova versão”, “armazenamento cheio/limite” e “voz desabilitada sem rede” precisam de sinais da camada de dados; interpretador deve devolver aviso por campo (arredondado/deduzido) e trecho de origem para a revisão (06).
- Decisões D-33..D-37, D-39 e D-40 (UX) estão **confirmadas**. Pendente (pessoa): só a aprovação formal da identidade visual. Crédito Font Awesome (CC BY 4.0) no rodapé de Mais (20) e Boas-vindas (01). Contrastes são estimativas: reverificar com ferramenta na construção.

## Área 3 — Arquitetura e dados

### NFR
- `docs/requirements/NON_FUNCTIONAL_REQUIREMENTS.md`: 20 NFRs (NFR-01..20; NFR-19 lembretes sem push com degradado aceito em D-38, NFR-20 subrotina offline/limite 30/exportar/apagar). Nenhuma meta medida; tempos (200 ms, 1 s, 100 ms de UI) e 500 KB são hipóteses não bloqueantes.
- Offline: service worker pré-cacheia o app inteiro; atualização só por toque (RN-74); manifesto e `scope` para o subcaminho do Pages; sem telemetria, diagnóstico local em "Meu uso".
- Segurança: CSP, sem CDN/terceiros, importação validada, sem `innerHTML` com texto da pessoa; Pages não configura cabeçalhos (a verificar).
- D-31 (versões de navegador, orçamento de tamanho) e D-32 (WCAG 2.2 AA e "apagar todos os dados", tela 24) estão **confirmadas**. Bloqueio de medição: modelo do aparelho de referência desconhecido.
- Para arquitetura: núcleo (interpretador, proposta) puro com relógio/semente injetáveis; avaliar Web Worker se NFR-01/02 falharem.

## Área 4 — Arquitetura (software-architecture, 2026-12-20)
- Revisada após engenharia e segurança (G1-G6, M1-M14 / G1-G6, M1-M10 resolvidos). Docs: `docs/architecture/ARCHITECTURE.md`, ADR-0001 a 0004 (estilo, Preact, hospedagem/CI, atualização e migração), diagramas `context`, `data-flow`, `update-migration`. Status: proposta (gate e pessoa aprovam). D-41 a D-47 confirmadas.
- Estilo: monólito modular só front-end, um artefato estático; camadas domain/interpreter/persistence/platform/app/ui/pwa; `ui` só `import type` do domínio. Stack: TS + Vite (`base: './'`) + Preact; IndexedDB e SW próprios; custo do código próprio ~1.200-1.800 linhas mais testes.
- Proposta (§7) alinhada ao texto de RN-21/27; consequência (carga e dia nunca desempatam; "propor de novo" só muda o horário no mesmo dia): D-44 confirmada. Custo até ~1,25 milhão de candidatos, hipótese.
- Dados: bancos `rf-rotinafacil` e `rf-rotinafacil-backup`; migração = abrir sem versão, copiar, fechar, reabrir com versão nova (`blocked` tratado); teste v1→v2 sintética em Chromium real é pré-requisito. Exportação canônica com contadores de ID, sem `lastExportAt` (D-45 confirmada); validador por lista de permissão e fixtures hostis; limite 25 MB (hipótese).
- SW: `sw.js` fixo, `updateViaCache: 'none'`, `controllerchange` seguro em várias abas, `recover.ts` para build que não inicia. CSP completa por `<meta>` (sem `style` inline); Pages sem cabeçalhos (hipótese). "Apagar tudo" com `blocked` e verificação.
- CI: `pages.yml` com job `build` (todos os testes e E2E) antes do `deploy`; `contents: read`, `pages/id-token: write` só no deploy; ações por SHA; `npm ci --ignore-scripts`; audit, Dependabot; proteção da `main` e secret scanning são ações restritas (exigem "sim"). Reversão por revert.
- Origem compartilhada github.io (R13): mitigada, risco aceito (D-46 confirmada). Voz local primeiro, aviso prévio por toque (D-43); aviso do sistema genérico: D-47 confirmada.
- iPhone PWA instalado: armazenamento separado = hipótese; verificações V1-V9 em aparelho pendentes (§19), nada afirmado. Fatos conferidos em 2026-12-20 (GitHub Docs, MDN, WebKit, npm, Planalto).
- Para a Área 3 (UX, alinhar texto): tela 02 "instale antes de cadastrar; exporte antes de instalar"; tela 24 diz que não revoga permissões nem apaga arquivos baixados; "Reparar o app" em Meu uso; opção de texto dos avisos em 15.
- Para engenharia: criar workflows só após o "sim" de D-24/D-30; conferir versões, licenças e SHAs na hora; D-44 a D-47 confirmadas.

## Área 5 — Banco e APIs (software-architecture, 2026-12-20)
- Sem backend: "banco" = IndexedDB `rf-rotinafacil` (+ `rf-rotinafacil-backup`); "API" = contratos TypeScript entre camadas e o arquivo de exportação JSON. Não há endpoints nem OpenAPI, e nenhum será inventado.
- Docs: `docs/data/DATA_MODEL.md` (entidades, I-01..I-11, limites, exemplos, apagar tudo, migração, esquema e validação do arquivo, `ImportError`), `docs/api/API_CONTRACTS.md` (C-1..C-6, `Result`, `DataError`), ER em `docs/data/diagrams/er.drawio`.
- Stores: types, fixed, activities, weeks (com sessions, fixedCopy e suppressed embutidos), tasks, subroutine_items; kv: settings, usage, meta (contadores de ID), device (fora da exportação).
- Integridade imposta pelo app (IndexedDB não tem FK): uma transação por caso de uso; IDs inteiros crescentes com contador exportado; limites RN-73 em `limits.ts`; importação por lista de permissão, tudo-ou-nada.
- Campos acrescentados às RN, a alinhar com a arquitetura na construção: `fixed.pairId` (RN-66), `weeks.adjustments` (RN-28), `sessions.needsReadjust`/`reason` (RN-62/24), `tasks.position` (RN-52); `weeks.accepted` guarda a data (RN-26) em vez de booleano.
- Revisão `security-privacy` (G1-G5, M1-M15) resolvida em 2026-12-20: invariantes em Dura/Operação/Aviso (sobreposição nunca rejeita importação, RN-62/05/11); exatamente um `isDefault` ("Outros"); `fixedCopy.typeId` referência real; domínio completo dos campos (`usage` 2 chaves, `reason` 5 códigos); validação reordenada (versão, migração, esquema); cópia de segurança temporária; despejo `rotinafacil-raw` não importável. ARCHITECTURE seções 8, 9 e 16 ajustadas só no necessário. ER: `er.drawio` = `erd.drawio`.
- Pendente (pessoa): D-48 (limites de texto: tipo 30, fixo e atividade 80, proposta); **D-49** (remover tipo reatribui também as cópias de semanas congeladas; limite de 30 itens recusa a remoção); **D-50** (cópia de segurança apagada após sucesso). Para engenharia: catálogo de `colorId`/`iconId` sai na construção; `export-max.json` com sobreposições e `needsReadjust`.
- Para a Área 3 (UX, alinhar texto): tela 24 e Meu uso declaram a retenção da cópia e "Descartar cópia"; remover tipo oferece escolher destino e mostra o erro dos 30 itens; recuperação baixa o despejo bruto (não importável).

## Área 6 — Segurança e privacidade (security-privacy, 2026-12-20)
- Revisada por `software-architecture` (G1-G6, M1-M12; `docs/security/reviews/AREA6_REVIEW_software-architecture.md`) e corrigida em 2026-12-20: SEC-11 reescrito sem transação entre bancos (cópia gravada e conferida, depois substituição atômica, testes por estado); SEC-34 (cópia temporária, alinhada a D-50) e SEC-35 (canais de saída: arquivo, compartilhar, copiar texto, despejo bruto `rotinafacil-raw`) novos; SEC-28 com falha parcial (apaga a cópia primeiro, marca de pendência), aba travada, "apagar" na recuperação e "Limpar dados do site" como última saída; SEC-16 sem afirmar "no aparelho" até V4; SEC-22 vale para administradores e o primeiro deploy pede "sim" próprio.
- Docs: `docs/security/SECURITY_REQUIREMENTS.md` (35 requisitos SEC-01..35 com verificação, STRIDE T1-T13, mapa ASVS 5.0.0) e `LGPD_COMPLIANCE_ASSESSMENT.md`. Consolidam ARCHITECTURE 8-13 e a revisão AREA4; não duplicam. Só documentação; nada executado.
- Sem autenticação/sessão/backend: sem SEC de auth. MASVS e DAST/Trivy: não aplicáveis (PWA, sem servidor, sem contêiner); registrado por quê.
- Bloqueiam o primeiro deploy (B): CSP/sinks (SEC-01..05), validador de importação (08..11), SW (12, 13), voz e avisos (15..17), cadeia de suprimentos (18..23), segredos e dados reais fora do Git (24..27), apagar (28, 29).
- Ação restrita ainda sem "sim": proteção da `main` (também para administradores), secret scanning, primeiro deploy (SEC-22, 25); a pessoa já autorizou configurar `joaorodriguesz/rotina-facil` (D-24), mas a Factory pede confirmação no momento. D-30 permite merge sem revisão humana: sem a proteção o portão é só convenção.
- LGPD: uso pessoal fora da Lei por art. 4º, I = **hipótese**; app público é ressalva a levar a advogado. Não substitui parecer jurídico. Arts. 11, 14, 33, 37, 38, 41, 48 não foram lidos.
- Mapa de dados: toda a agenda (possivelmente sensível), áudio (só no caminho de serviço), exportação em texto claro, IP no GitHub. Direitos (apagar, exportar) desenhados, nada implementado.
- Pendentes (pessoa): D-51 varredura de segredos, D-52 texto de privacidade no app, D-53 gatilho de reavaliação jurídica; D-49 e D-50 (Área 5) também pendentes e assumidas como propostas. Para a Área 3: texto da tela 24 (SEC-29, SEC-34, última saída), da tela 16 e da recuperação (SEC-35, texto claro), "Apagar" na recuperação (SEC-28), rótulo cauteloso da voz (SEC-16).
- Para engenharia: criar `check-sinks`, `check-icons`, E2E de CSP e fixtures hostis antes do deploy; varredura local de segredos antes do primeiro push.

## Área 7 — Infra e custos (devops-platform, 2026-12-20)

### Infra
- `docs/infrastructure/INFRASTRUCTURE_PLAN.md` preenchido (só documentação; nada criado nem executado). Consolida ARCH 13, ADR-0003 e SEC-18..29; rede/DNS sem escopo (sem VPS; `network-infrastructure` não chamado).
- Ambientes: local (`vite preview`) e produção (Pages, `https://joaorodriguesz.github.io/rotina-facil/`, hipótese). **Sem staging** nem Docker (D-54 proposta). Custo R$ 0; Actions grátis é hipótese.
- Deploy e rollback por revert; ensaio de rollback antes de divulgar (D-55 proposta). Observabilidade só local, sem telemetria; backup = exportação da pessoa (RPO = idade da exportação, hipótese).
- Ações restritas descritas, não executadas: repositório, proteção da `main` (inclusive admins), permissões de Actions e do ambiente `github-pages`, **ativar o Pages**, secret scanning, 2FA; cada uma pede "sim" na hora. Checklist em 3 fases (antes do push, **deploy de ensaio**, deploy valendo); o ensaio de rollback, V1-V3, V8 e V9 acontecem no ensaio (revisão G1).
- Rollback por revert **não vale** após mudança de `schemaVersion` (NEWER_SCHEMA; D-50 apaga a cópia): exportar antes e corrigir para a frente (D-63); tempo de recuperação é hipótese a medir.
- `deploy.json` preenchido (target `other`/GitHub Pages, `secrets: []`, health `/rotina-facil/`, rollback) com `configured: false` até existir o script de build e a aprovação.
- Pendentes (pessoa): D-54, D-55, **D-62** (deploy de ensaio), **D-63** (roll-forward); D-51, D-53 e D-48..D-50 seguem abertas. Revisão sre-operations: G1-G3 resolvidos.

### Testes (qa-testing, 2026-12-20)
- `docs/quality/TEST_STRATEGY.md`: só plano; nenhum teste escrito ou executado, nenhum resultado afirmado. Ferramentas de D-42 (Vitest, Playwright, axe-core, fake-indexeddb).
- Pirâmide N1-N13: domínio, interpretador (corpus 60+ frases, 100% = regressão; H3 >= 80% é medida à parte com frases reais fora do Git), proposta, persistência (fake-indexeddb + Chromium real para migração/`blocked`), lembretes/voz, UI, PWA/offline, E2E E-01..E-12 a 360 px (E-11 editar/remover/desfazer, E-12 configurações), axe + TalkBack, segurança (SEC-01..35 mapeados).
- Matriz RF-01..RF-29 -> testes na seção 4; portões G1-G10 na seção 8 (cobertura do núcleo >= 80% é alvo, não resultado).
- Manual em aparelho (V1-V9, voz, notificações, iPhone) com roteiro na seção 9; metas de tempo seguem não bloqueantes e sem medição.
- `docs/quality/test-commands.json` continua vazio de propósito: comandos (`npm run test:unit` etc.) são "a criar na construção"; só entram após existirem.
- Lint fora do plano até aprovação de dependência; G6 = `npm run check:trace`; `e2e` exige browsers do Playwright (falha por ambiente é relatada como tal).
- Pendentes (pessoa): D-56 (portões e cobertura), D-57 (aparelhos disponíveis; sem iPhone, V1-V3 ficam "não verificado"); V1-V3, V8, V9 só após o deploy de ensaio (D-62). Testes de D-48..D-50 só após confirmação.

### Custos (sre-operations, 2026-12-20)
- `docs/planning/COST_ESTIMATION.md` preenchido (só documentação): app R$ 0 por mês e R$ 0 único; sem receita, tributos e ponto de equilíbrio não se aplicam.
- Fatos consultados hoje: Actions grátis em repositório público e para o Pages (antes hipótese, agora Fato); limites do Pages (1 GB, 100 GB/mês brando, 10 min, proibido uso comercial) reconfirmados; domínio `.br` R$ 40/ano (Registro.br).
- Gatilhos de custo (cenários): domínio, backend, API de IA, advogado (D-53), aparelhos V1-V9; só o domínio tem preço; os demais "não estimado" por falta de base.
- Ao estourar o Pages: e-mail do suporte ou limitação (HTTP 429); estouro de artefatos do Actions não verificado. Dependabot gratuito segue hipótese.
- Pendentes (pessoa): D-58 (teto de gasto R$ 0), D-59 (tempo não monetizado).

### Riscos e roadmap (project-delivery, 2026-12-20)
- `docs/planning/RISK_ANALYSIS.md` (Rodada 2): 23 riscos R-01..R-23 (prob., impacto, mitigação, dono, gatilho, status); julgamento, nada medido. Novos: R-19 perda de dados fora do iPhone, R-20 exportação em texto claro, R-21 escopo/esforço/abandono, R-22 acessibilidade e ferramentas, R-23 deploy de ensaio. Os `R#` da arquitetura são só origem.
- Status: nenhum risco está "Aceito" ou "Mitigado"; R-05, R-07, R-12, R-14, R-17 estão "Proposto para aceite (D-61 pendente)". R-15 agora traz D-63 (revert não vale com mudança de `schemaVersion`).
- Repositório remoto público já existe (D-24): R-09 (varrer o histórico e cada push) e R-16 (proteção da `main` e secret scanning desde F0, "sim" na hora) foram ajustados; D-30 vale desde F0.
- `docs/discovery/PRODUCT_ROADMAP.md`: F0 a F9 em ordem de dependência, sem datas, com prioridade MoSCoW; F0 ganhou o marco F0-V (teste de viabilidade do Pages, "sim" na hora); F9 dividida em F9a (deploy de ensaio, D-62) e F9b (valendo); RF-23 em F1/F2, RF-29 em F7, RF-26 por voz em F6; F3 e F4 em paralelo. Estas diferenças em relação a D-60 são proposta, sem alterar decisão.
- `COST_ESTIMATION.md`: rótulos Fato/Hipótese/Desconhecido padronizados; R$ 40/ano do Registro.br passa a **hipótese** (fonte primária não confirmada); secret scanning, HTTPS e Dependabot são hipótese.
- Os três documentos têm a seção "Fatos / Hipóteses / Desconhecido". Estimativas P/M/G são hipótese. Backlog de tarefas fica para o `/saas-plan`.
- Pendentes (pessoa): D-48..D-63; em especial D-60 (ordem; precisa de decisão nova ou revisada para o ajuste do roadmap), D-61 (riscos aceitos como limitação), D-62 (deploy de ensaio), D-63 (rollback e `schemaVersion`). R-18 lista D-48..D-63.
