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
- Revisada após engenharia e segurança (G1-G6, M1-M14 / G1-G6, M1-M10 resolvidos). Docs: `docs/architecture/ARCHITECTURE.md`, ADR-0001 a 0004 (estilo, Preact, hospedagem/CI, atualização e migração), diagramas `context`, `data-flow`, `update-migration`. Status: proposta (gate e pessoa aprovam). D-41, D-42, D-43 confirmadas.
- Estilo: monólito modular só front-end, um artefato estático; camadas domain/interpreter/persistence/platform/app/ui/pwa; `ui` só `import type` do domínio. Stack: TS + Vite (`base: './'`) + Preact; IndexedDB e SW próprios; custo do código próprio ~1.200-1.800 linhas mais testes.
- Proposta (§7) alinhada ao texto de RN-21/27; consequência (carga e dia nunca desempatam; "propor de novo" só muda o horário no mesmo dia): D-44 pendente. Custo até ~1,25 milhão de candidatos, hipótese.
- Dados: bancos `rf-rotinafacil` e `rf-rotinafacil-backup`; migração = abrir sem versão, copiar, fechar, reabrir com versão nova (`blocked` tratado); teste v1→v2 sintética em Chromium real é pré-requisito. Exportação canônica com contadores de ID, sem `lastExportAt` (D-45 pendente); validador por lista de permissão e fixtures hostis; limite 25 MB (hipótese).
- SW: `sw.js` fixo, `updateViaCache: 'none'`, `controllerchange` seguro em várias abas, `recover.ts` para build que não inicia. CSP completa por `<meta>` (sem `style` inline); Pages sem cabeçalhos (hipótese). "Apagar tudo" com `blocked` e verificação.
- CI: `pages.yml` com job `build` (todos os testes e E2E) antes do `deploy`; `contents: read`, `pages/id-token: write` só no deploy; ações por SHA; `npm ci --ignore-scripts`; audit, Dependabot; proteção da `main` e secret scanning são ações restritas (exigem "sim"). Reversão por revert.
- Origem compartilhada github.io (R13): mitigada, aceite pendente (D-46). Voz local primeiro, aviso prévio por toque (D-43); aviso do sistema genérico: D-47 pendente.
- iPhone PWA instalado: armazenamento separado = hipótese; verificações V1-V9 em aparelho pendentes (§19), nada afirmado. Fatos conferidos em 2026-12-20 (GitHub Docs, MDN, WebKit, npm, Planalto).
- Para a Área 3 (UX, alinhar texto): tela 02 "instale antes de cadastrar; exporte antes de instalar"; tela 24 diz que não revoga permissões nem apaga arquivos baixados; "Reparar o app" em Meu uso; opção de texto dos avisos em 15.
- Para engenharia: criar workflows só após o "sim" de D-24/D-30; conferir versões, licenças e SHAs na hora; D-44 a D-47 pendentes.
