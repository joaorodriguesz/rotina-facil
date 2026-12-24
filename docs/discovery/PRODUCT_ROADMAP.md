# Roadmap de produto — RotinaFácil

> Departamentos: `business-product` e `project-delivery` · Criado em 2026-12-20 · Atualizado em 2026-12-20 (Rodada 2, após `docs/planning/reviews/AREA8_REVIEW_business-product.md`) · Área 8 · Status: proposta
> **Sem datas.** O roadmap usa ordem e dependências; estimativas de esforço são **hipóteses** (P/M/G = pequeno/médio/grande, relativo, não medido). Backlog detalhado de tarefas é do `/saas-plan`. Código só depois do Readiness Gate e do plano aprovados por uma pessoa.
> Fontes: PRD (RF-01..29), ARCHITECTURE, SECURITY_REQUIREMENTS, TEST_STRATEGY, INFRASTRUCTURE_PLAN. Riscos: `docs/planning/RISK_ANALYSIS.md` (R-xx).
> Prioridade MoSCoW do PRD: M = Must, S = Should, C = Could. Toda ação restrita citada abaixo (repositório, proteção da `main`, secret scanning, teste de viabilidade do Pages, deploy de ensaio, deploy valendo) exige "sim" da pessoa **na hora**; este roadmap não a autoriza.

## Fatos / Hipóteses / Desconhecido
| Classe | Itens |
|---|---|
| Fato | O repositório remoto público `joaorodriguesz/rotina-facil` já existe, com a documentação enviada (D-24). D-30 confirmada: PRs reais no remoto se o Pages for usado, merge após testes e revisão por outro agente. D-62 (deploy de ensaio) e D-63 (rollback não vale após mudança de `schemaVersion`) estão registradas em `USER_DECISIONS.md`, ambas `pendente`. RF-01..29 e suas prioridades vêm do PRD |
| Hipótese | Todas as estimativas P/M/G; que o Pages atenda esta conta (R-01, D-07); metas de tempo e de 500 KB; que a ordem F0..F9 entregue valor suficiente cedo (D-60 pendente) |
| Desconhecido | Aparelhos da pessoa (D-57); tempo real por fase; taxa real de H3; se o uso chega a 3 de 4 semanas (D-08) |

## MVP em ordem de entrega

| Fase | Objetivo | Prioridade | Principais entregas (RF) | Critério para avançar | Estado |
|---|---|---|---|---|---|
| F0 — Fundação | Esqueleto que compila, testa e roda local, com o remoto sob controle | Must | Projeto TS + Vite + Preact (dependências só com "sim", D-42), camadas, scripts de teste, `check-sinks`/`check-icons`, CSP por `<meta>`, camada de dados mínima (IndexedDB), criar `test-commands.json` com comandos reais, script de build. **Remoto (D-24 já criado; D-30):** varredura de segredos no histórico atual, proteção da `main` e secret scanning (cada um com "sim" na hora, R-09, R-16). **Marco F0-V, teste de viabilidade do Pages (R-01):** página mínima sem dados, publicada com "sim" na hora, só para conferir que o Pages serve o repositório em HTTPS; depois, retirar | Build e testes vazios passam; verificações estáticas rodam; camadas respeitadas; resultado de F0-V registrado (Pages serve, ou fallback só local e D-30 volta a "tudo local") | Planejada |
| F1 — Núcleo + interpretador | Texto vira itens revisáveis e uma proposta | Must | RF-01 texto, RF-03/04 interpretador e revisão (corpus 60+ frases, 100%), RF-05/06 cadastro manual e reserva dos fixos, RF-07, RF-08 montar semana, RF-09 "Não coube", RF-10 ajuste por toque, RF-11 propor de novo e aceitar, RF-12 tipos; **RF-23 parte 1 (Could): contadores locais e marcador "entendida/não entendida" por frase (RN-35), para H3 e D-08 serem medíveis desde aqui** | Corpus 100%; testes do núcleo (proposta determinística) passam; cobertura do núcleo medida (alvo >= 80%, D-56); H3 medida com o marcador | Planejada |
| F2 — Semana e dia | Ver e operar a agenda | Must | RF-13/14 visões de semana e dia (360 px), RF-15 tarefas do dia, RF-16 editar/remover, RF-18 persistência das semanas; RF-23 parte 2: tela "Meu uso" (semanas aceitas, ajustes, taxa de H3) | Fluxos E2E a 360 px passam; dados sobrevivem a recarregar; "Meu uso" mostra os contadores | Planejada |
| F3 — Subrotinas | Checklist por tipo | Must (RF-25); Should (RF-26) | RF-25 subrotina; RF-26 itens **por texto e formulário** (passam pela revisão de RF-05; a parte por voz fica em F6); sem lembretes (RF-27/RF-29 estão em F7) | Limite de 30 itens e reordenar/apagar testados; estado persistido (RN-78); entrada na exportação verificada ao fim de F4 (F3 e F4 andam em paralelo) | Planejada |
| F4 — Exportar, importar, apagar | Proteção dos dados (R-02, R-10, R-19, R-20) | Must | RF-19 exportar/importar (ida e volta idêntica, validador por lista de permissão, fixtures hostis; inclui subrotinas e contadores de RF-23), "apagar todos os meus dados" (tela 24, NFR-10), RF-24 lembrete de exportar (inclui aviso do iPhone), migração v1→v2 com cópia; avisos sobre arquivo em texto claro (R-20) | Ida e volta idêntica, **com itens de subrotina**; importação hostil rejeitada; teste de migração em Chromium real passa; apagar verificado | Planejada |
| F5 — PWA e offline | App instalável e offline | Must | RF-20 manifesto, service worker, atualização só por toque, `recover.ts`, RF-22 primeira execução e convite de instalação (Should; a tela de onboarding visual fica em F8, sem duplicar a lógica) | Offline simulado cobre RF-01, 03..19, 21..24; atualização e reparo testados; build de teste servido em `localhost` (HTTPS real só no deploy de ensaio) | Planejada |
| F6 — Voz | Entrada por voz opcional | Should | RF-02 voz (local primeiro, D-43), aviso prévio, desabilitar sem rede; **RF-26 por voz** (depende de F1, F3 e F5) | Digitação segue completa sem voz; testes automatizados com a API simulada; a **verificação manual em Android e iPhone (V-roteiro = V1-V9 de TEST_STRATEGY) só depois do deploy de ensaio (F9a)** | Planejada |
| F7 — Lembretes | Lembretes dentro do app | Must (RF-27, RF-29); Should (RF-28) | RF-27 lembrete a cada 30 min, RF-28 configuração por tipo, **RF-29 comportamento degradado (testável aqui, junto de RF-27 e RN-82)**, notificação só por gesto (D-41); lembrete de exportar de RF-24 já entregue em F4 (aqui só se reutiliza o mecanismo) | Relógio simulado testado; testes de permissão negada e API ausente; texto honesto sobre "app fechado"; roteiro manual de notificação só depois do deploy de ensaio | Planejada |
| F8 — Polimento e acessibilidade | Qualidade final do MVP | Should | RF-21 configurações, RF-17 desfazer, onboarding visual (RF-22, reuso de F5), crédito Font Awesome e texto de privacidade (D-40, D-52), contraste reverificado (R-22); RF-23 já entregue (F1/F2) | axe sem violação serious/critical; roteiro TalkBack; rastreabilidade RN→teste completa (D-56); orçamento de 500 KB medido e registrado | Planejada |
| F9a — Deploy de ensaio | Verificar o que só se faz publicando (D-62) | Must (portão) | Publicar no Pages só o pacote real em versões de teste com **dados fictícios**, sem divulgar o endereço, por tempo limitado; ensaio de rollback (D-55), incluindo o caso "revert após migração" ou limitação registrada (D-63); verificações manuais V1-V3, V8, V9 e a verificação manual de voz e notificações; retirada do ensaio (Pages desativado ou revertido) | "Sim" próprio da pessoa, com ação, alvo, riscos e rollback registrados (R-23); rollback ensaiado e registrado; V-roteiro executado ou declarado "não verificado" (D-57); ensaio retirado | Planejada |
| F9b — Primeiro deploy valendo | Publicar no Pages para uso real | Must | `pages.yml` definitivo, checklist do primeiro deploy, uso real. **Em release que mudar o `schemaVersion`: exportar antes e corrigir para a frente, nunca por revert (D-63)**. Proteção da `main` e secret scanning já ligados desde F0 | "Sim" explícito da pessoa; job `build` verde; `deploy.json` só então `configured: true` (D-55, depende do script de build de F0) | Planejada |

> A ordem F0..F9 vem de D-60, que está `pendente`. As diferenças desta rodada em relação à redação de D-60 (F9 dividida em F9a e F9b, teste de viabilidade F0-V, RF-23 em F1/F2, RF-29 em F7, RF-26 por voz em F6) são **proposta**: a pessoa decide e a decisão nova ou revisada é registrada em `USER_DECISIONS.md` pelo orquestrador (esta rodada não alterou decisões). Se a pessoa preferir verificar o Pages com o pacote real mais cedo (G3 da revisão), o deploy de ensaio F9a pode ser antecipado para logo depois de F5, sem outras mudanças de dependência: V1-V3, V8, V9 e as verificações manuais de F6 e F7 ficam então com ele.
>
> **Proposta do plano de execução (2026-12-21, a pessoa confirma ao aprovar o plano; D-60 não foi alterada):** o deploy de ensaio passa a vir **logo depois de F5** (primeira rodada: HTTPS real, rollback, V7, V8 e V9 no Android com Chrome; V1-V3 "não verificado" porque a pessoa não tem iPhone). Como voz e lembretes só existem depois de F6 e F7, as verificações manuais V4-V6 ganham uma **segunda rodada curta depois de F8** (Should, com novo "sim" próprio e nova retirada). O ensaio continua exigindo o "sim" próprio da pessoa na hora. Ver `docs/planning/PROJECT_EXECUTION_PLAN.md`.

## Marcos (por critério, sem data)
| Marco | Quando ocorre |
|---|---|
| M0 Gate aprovado | Readiness Gate e plano aprovados por uma pessoa; decisões `pendente` resolvidas (D-48..D-63) |
| F0-V Pages viável | Teste de viabilidade do Pages concluído em F0 (sujeito ao "sim" na hora): se falhar, fallback só local e revisão de D-07, D-30 e R-01 |
| M1 Núcleo funcional | Fim de F1 |
| M2 Uso local completo | Fim de F4 (agenda utilizável e dados protegidos, em `localhost`); **ponto de corte seguro** do escopo (R-21) |
| M3 MVP candidato | Fim de F8 (todos os RF Must/Should do MVP e RF-23 Could entregue, portões G1-G10 de TEST_STRATEGY) |
| M3b Ensaio concluído | Fim de F9a (rollback ensaiado, V-roteiro executado ou declarado não verificado, ensaio retirado) |
| M4 MVP publicado | Fim de F9b |
| M5 Uso pessoal contínuo | Critério D-08 (3 de 4 semanas) observado após M4; é medida de sucesso, não entrega |

## Métricas do PRD por fase
| Métrica | Onde passa a ser medível |
|---|---|
| H3 (interpretador >= 80%) | F1, com o marcador de RF-23 parte 1 |
| H2 (até 3 ajustes por semana aceita) | F1/F2 (RF-11 e "Meu uso") |
| D-08 (3 de 4 semanas) | Após M4, lida em "Meu uso" (RF-23) |

## Escopo, esforço e corte (R-21)
Se uma fase passar do dobro da estimativa relativa, ou o uso real não chegar a 3 de 4 semanas, rever o escopo com a pessoa. Cortes em ordem: Could (RF-23 tela), depois Should (RF-02/RF-26 voz, RF-28, RF-17, RF-21, RF-22, RF-11), nunca Must. Mudança de escopo exige nova aprovação.

## Futuro (fora do MVP; não planejado)
| Item | Observação |
|---|---|
| Duração por tarefa da subrotina e cronômetro (D-38, RN-83) | Pessoa pediu para depois |
| Sincronização entre aparelhos e backend | Exige reavaliar LGPD (D-53), segurança e infraestrutura |
| Notificações push | Exigem servidor; fora do MVP |
| Integração com calendários, importação .ics; IA em nuvem; apps nativos; exceções por data; tema escuro | Itens do "Fora do escopo" do PRD e de D-37 |
| Domínio próprio | Saída de R-07; custo (hipótese, ver COST_ESTIMATION) e "sim" |

## Dependências e premissas
- Ordem: F0 antes de tudo; F1 antes de F2, F3 e F6; F2 antes de F3 e F4; **F3 e F4 andam em paralelo após F2** (a verificação "subrotinas entram na exportação" fecha ao fim das duas); F4 antes de F5 e F9a (exportar protege os dados antes de instalar); F5 antes de F6 e F7 (SW e HTTPS); **F3 antes de F6 (RF-26 por voz) e de F7 (lembretes são da subrotina; RF-29 depende de RF-27 e RN-82)**; F6 e F7 em paralelo após F5 (se houver atraso, F7 tem prioridade: tem Must, F6 só Should); F8 antes de F9a; F9a antes de F9b.
- Verificações em aparelho que dependem de publicar (V1-V3, V8, V9, voz, notificação, rollback) ficam em F9a (D-62); F6 e F7 só trazem testes automatizados. Na proposta do plano de execução, a primeira rodada de F9a vem logo depois de F5 e a verificação de voz e avisos (V4-V6) fica numa segunda rodada curta depois de F8.
- Pré-requisitos do primeiro deploy (bloqueantes): CSP/sinks (SEC-01..05), validador (08..11), SW (12, 13), voz e avisos (15..17), cadeia de suprimentos (18..23), segredos (24..27), apagar (28, 29).
- Premissas: D-07 depende de o Pages atender (R-01, testado em F0-V); sem aparelho iPhone, V1-V3 ficam "não verificado" (R-03); metas de tempo seguem sem medição até haver aparelho de referência (R-13); perda de dados fora do iPhone (R-19) é limitação aceita em D-10 e mitigada pela exportação.
- Decisões pendentes que alteram o roadmap: **D-48..D-63** (ver `USER_DECISIONS.md`), em especial D-60 (ordem), D-61 (riscos aceitos), D-62 (deploy de ensaio), D-63 (rollback e `schemaVersion`), D-55 (rollback ensaiado) e D-57 (aparelhos).
- Estimativas de esforço por fase (hipótese, sem medição): F0 P-M (inclui F0-V); F1 G; F2 M; F3 P; F4 M-G; F5 M; F6 P-M; F7 M; F8 M; F9a P-M; F9b P.

## Propostas pós-MVP (não aprovadas, fora do escopo atual)

- **Sub-tarefas dentro de uma rotina** (passos ligados a um item específico, ou passo dentro de passo). Pergunta de João em 2026-12-24. Hoje o PRD deixa "subtarefas" fora do MVP; o que existe é a subrotina (T-050/T-051): uma lista plana por **tipo**. Só entra com confirmação dele.
  - Esclarecimento de João (2026-12-24): "No caso a sub rotina dentro de trabalho tipo micro tarefas com checkbox". Já existe na subrotina do tipo Trabalho: passos com checkbox. Ainda não existe (a escolher): (a) recomeçar desmarcado a cada dia (mudaria RN-78); (b) marcar direto em Início/Dia, sem abrir outra tela; (c) lista própria de um item específico. Sem decisão de incluir neste ensaio.
