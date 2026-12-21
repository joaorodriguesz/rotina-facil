# Plano de execução — RotinaFácil

> Departamento: `project-delivery` · Criado em 2026-12-21 · Gate aprovado: João em 2026-12-21 (score 100%) · **Revisado** após as revisões `reviews/PLAN_REVIEW_software-architecture.md` e `reviews/PLAN_REVIEW_qa-testing.md` (tabelas de resolução preenchidas nelas)
> Hierarquia: Produto → Fase → Épico → Feature → User Story → Task → Subtask (seção 10).
> Produto: RotinaFácil, PWA Web mobile-first, pessoal, gratuita, offline, sem backend (plataforma só Web; sem épicos mobile). Fontes: `PRODUCT_ROADMAP.md` (F0 a F9b), `PRD.md` (RF-01..RF-29), `ARCHITECTURE.md`, `TEST_STRATEGY.md`, `INFRASTRUCTURE_PLAN.md`, `RISK_ANALYSIS.md`, `USER_DECISIONS.md` (todas confirmadas, exceto as pendências citadas abaixo).
> **Sem datas.** Estimativas P, M e G são hipótese relativa, nunca medida. Este plano não altera o escopo aprovado de produto; as mudanças de ordem e de prioridade que divergem de decisões estão listadas em "Propostas que divergem de decisões" e **só valem se a pessoa as confirmar ao aprovar o plano**.
> A Factory ainda **não executa deploy**: os ensaios e o primeiro deploy são tarefas "[Pessoa]" (manuais ou aprovadas na hora); `/saas-deploy check` só prepara.
> Dispositivo da pessoa (informado por ela): **Android com Chrome (último disponível); sem iPhone**.

## Resumo em números
92 tarefas (T-001..T-092): **79 Must, 12 Should, 1 Could**. Mais que as 69 do plano anterior porque as tarefas grandes foram divididas (um PR revisável cada) e entraram as lacunas apontadas pelas revisões. Não há tarefa de "testes" isolada: testes entram junto de cada tarefa (T-088 só fecha portões e mede o que já foi testado). **Nenhuma tarefa Must depende de Should ou Could**: as dependências Must só apontam para Must.

| Fase | Tarefas | Total | Must | Should | Could |
|---|---|---|---|---|---|
| F0 Fundação | T-001..T-013 | 13 | 13 | 0 | 0 |
| F1 Núcleo e interpretador | T-014..T-042 | 29 | 29 | 0 | 0 |
| F2 Semana e dia | T-043..T-049 | 7 | 6 | 0 | 1 |
| F3 Subrotinas | T-050..T-052 | 3 | 2 | 1 | 0 |
| F4 Exportar, importar, apagar | T-053..T-062 | 10 | 10 | 0 | 0 |
| F5 PWA e offline | T-063..T-068 | 6 | 5 | 1 | 0 |
| F9a Deploy de ensaio (rodada 1 logo depois de F5: T-069..T-074; rodada 2 depois de F8: T-089, T-090) | T-069..T-074, T-089..T-090 | 8 | 6 | 2 | 0 |
| F6 Voz | T-075..T-076 | 2 | 0 | 2 | 0 |
| F7 Lembretes | T-077..T-080 | 4 | 3 | 1 | 0 |
| F8 Polimento e acessibilidade | T-081..T-088 | 8 | 3 | 5 | 0 |
| F9b Primeiro deploy | T-091..T-092 | 2 | 2 | 0 | 0 |
| **Total** | T-001..T-092 | **92** | **79** | **12** | **1** |

## Fases e épicos
| Fase | Épico | Objetivo | Features | Marco |
|---|---|---|---|---|
| F0 | E0.1 Esqueleto e verificações | Projeto que compila, testa e roda local com portões estáticos | Projeto base; `check-layers` e `check-sinks`; ícones e `check-icons`; Vitest e `check:trace`; cobertura (G7); build com CSP; WebKit informativo (G10); ajuste de textos de UX | Build e testes vazios passam |
| F0 | E0.2 Remoto sob controle | Repositório público protegido e Pages verificado cedo (R-01, R-09, R-16) | CI e Dependabot descritos; varredura de segredos; proteção da `main` e secret scanning; página mínima; teste F0-V | F0-V Pages viável (ou fallback local) |
| F1 | E1.1 Domínio e dados | Modelo, regras, forma do caso de uso, dados, configurações, tipos e gravação atômica | Modelo e calendário; regras de itens; caso de uso e `store.ts`; camada de dados com decodificadores; `settings` e `usage`; tipos; repositórios | Núcleo de dados testado |
| F1 | E1.2 Interpretador | Texto vira itens, sem chute | Base e vocabulário; fixos; atividades; corpus 60+ | Corpus 100% |
| F1 | E1.3 Proposta de semana | Proposta determinística, explicada, ajustável e medida | Guloso com as regras de RF-08; "Não coube"; travadas e semente; desempenho; semana gravada e aceita | Proposta determinística testada |
| F1 | E1.4 Telas de cadastro e proposta | Fluxo de ponta a ponta | Shell e anti-moldura; varredura de i18n; entrada; revisão e marcador H3; formulário; tipos; grade; marcas e filtro; montar; ajustar (casos de uso e interface); travar e aceitar | M1 Núcleo funcional |
| F2 | E2.1 Semana e dia | Ver a agenda | Visão do dia (a grade da semana nasce em F1) | E2E a 360 px |
| F2 | E2.2 Tarefas, edição e uso | Operar a agenda | Persistência robusta; tela 18 base; tarefas do dia; editar e remover (casos de uso e interface); estatísticas de "Meu uso" (Could) | Dados sobrevivem a recarregar |
| F3 | E3.1 Subrotinas | Checklist por tipo | Dados; telas; criação por texto | Limite de 30 e estado persistido |
| F4 | E4.1 Exportar e importar | Proteção dos dados | Cópia e substituição atômica; exportação canônica; validador; fixtures hostis; importar; tela | Ida e volta idêntica |
| F4 | E4.2 Migração e apagar | Migrar com cópia e apagar com verificação | Motor de migração; migração em Chromium real; apagar tudo; lembrete de exportar | M2 Uso local completo |
| F5 | E5.1 PWA e offline | App instalável e offline | Manifesto e SW; pré-cache; E2E offline; atualização por toque; recuperação; primeira execução | Offline e atualização testados |
| F9a | E9.1 Deploy de ensaio | Verificar o que só se faz publicando (D-62), **logo depois de F5** | Preparação; publicação do ensaio; rollback; Android; iPhone "não verificado"; retirada; segunda rodada curta com voz e avisos | M3b-1 e M3b |
| F6 | E6.1 Voz | Entrada por voz opcional | Voz; voz na subrotina | Digitação segue completa |
| F7 | E7.1 Lembretes | Lembretes dentro do app | Política pura; driver e faixa; degradado; configuração e avisos por gesto | Relógio simulado e permissão negada testados |
| F8 | E8.1 Polimento e acessibilidade | MVP candidato | Configurações; desfazer; textos finais; Mais e Sobre; axe e contraste; TalkBack; portões | M3 MVP candidato |
| F9b | E9.2 Primeiro deploy | Publicar para uso real | Checklist; publicação | M4 MVP publicado |

## Features, user stories e tarefas
| Feature | User story | Tarefas |
|---|---|---|
| Projeto base e portões | Como mantenedora, quero um esqueleto que compila e reprova violações, para construir sem regressão | T-001, T-002, T-003, T-004, T-005, T-006, T-007, T-008, T-030, T-031 |
| Remoto e CI | Como pessoa dona do repositório público, quero a `main` protegida e sem segredos, para o merge automático ser seguro | T-009, T-010, T-011 |
| Viabilidade do Pages | Como pessoa, quero saber cedo se o Pages serve a minha conta, para não descobrir só no fim | T-012, T-013 |
| Texto vira itens | Como pessoa, quero digitar minha rotina em português e revisar o que foi entendido, para não preencher formulários | T-014, T-015, T-017, T-019, T-020, T-021, T-022, T-023, T-024, T-032, T-033, T-034, T-035, T-036 |
| Montar a semana | Como pessoa, quero que o app proponha horários livres e explique o que não coube, para ajustar até caber | T-025, T-026, T-027, T-028, T-029, T-037, T-038, T-039, T-040, T-041, T-042 |
| Ver e operar a agenda | Como pessoa, quero ver semana e dia em 360 px, editar, remover e cuidar das tarefas do dia | T-016, T-018, T-043, T-044, T-045, T-046, T-047, T-048, T-049, T-082 |
| Subrotina | Como pessoa, quero uma checklist por tipo de rotina, criada por texto ou voz | T-050, T-051, T-052, T-076 |
| Proteger meus dados | Como pessoa, quero exportar, importar e apagar tudo com segurança e ser lembrada de exportar | T-053, T-054, T-055, T-056, T-057, T-058, T-059, T-060, T-061, T-062 |
| App instalável e offline | Como pessoa, quero instalar e usar sem internet, com atualização que não perde dados | T-063, T-064, T-065, T-066, T-067, T-068 |
| Voz | Como pessoa, quero ditar em vez de digitar, sabendo o que isso envia ao navegador | T-075, T-076 |
| Lembretes | Como pessoa, quero ser lembrada dos itens pendentes enquanto o bloco do tipo está ativo | T-077, T-078, T-079, T-080 |
| Ajustes finais e acessibilidade | Como pessoa, quero configurar o dia, desfazer e usar o app com leitor de tela | T-081, T-083, T-084, T-085, T-086, T-087, T-088 |
| Ensaio e publicação | Como pessoa, quero ensaiar a publicação e o rollback antes do uso real | T-069, T-070, T-071, T-072, T-073, T-074, T-089, T-090, T-091, T-092 |

As subtarefas (Subtask) de cada tarefa são os itens dos critérios de aceite e a lista de "Detalhes" em `TASK_BACKLOG.md`; não são IDs próprios para não inflar o backlog.

## Matriz RF para tarefa
| RF | Prio PRD | Tarefas |
|---|---|---|
| RF-01 | Must | T-020, T-032 |
| RF-02 | Should | T-075 |
| RF-03 | Must | T-015, T-020, T-021 |
| RF-04 | Must | T-022 |
| RF-05 | Must | T-024, T-033 |
| RF-06 | Must | T-033, T-035 |
| RF-07 | Must | T-015 |
| RF-08 | Must | T-025, T-028, T-039 |
| RF-09 | Must | T-026, T-039 |
| RF-10 | Must | T-040, T-041 |
| RF-11 | Must | T-027, T-029, T-042 |
| RF-12 | Must | T-019, T-036, T-038 |
| RF-13 | Must | T-037, T-038 |
| RF-14 | Must | T-043 |
| RF-15 | Must | T-046 (tarefa por texto só se confirmado em T-020) |
| RF-16 | Must | T-046, T-047, T-048 |
| RF-17 | Should | T-016 (forma e inverso), T-024, T-029, T-040, T-046, T-047 (inversos), T-082 (interface e pilha) |
| RF-18 | Must | T-017, T-044 |
| RF-19 | Must | T-053, T-054, T-055, T-056, T-057, T-058 |
| RF-20 | Must | T-063, T-064, T-065, T-066, T-068, T-084 |
| RF-21 | Should | T-014 (parâmetro), T-018 (esquema), T-081 (tela) |
| RF-22 | Should | T-068, T-083 |
| RF-23 | Could | T-018, T-034 (contadores e marcador, Must), T-049 (tela, Could) |
| RF-24 | Must | T-062 |
| RF-25 | Must | T-050, T-051 |
| RF-26 | Should | T-052, T-076 |
| RF-27 | Must | T-077, T-078 |
| RF-28 | Should | T-080 |
| RF-29 | Must | T-079 |

Todos os 29 RF têm tarefa. A matriz de segurança (SEC) está nos critérios: SEC-05 em T-030 e T-085; SEC-06 em T-012, T-013 e T-091; SEC-07 em T-017 e T-056; SEC-14 em T-033 e T-056; SEC-30 em T-007, T-018 e T-085; SEC-31 em T-075 e T-082; SEC-32 em T-044, T-075, T-079, T-080 e T-085; SEC-33 em T-084; itens bloqueantes completos em T-091.

## Método de priorização
MoSCoW herdado do PRD (M, S, C) e dos portões bloqueantes de TEST_STRATEGY (D-56): tarefas que entregam RF Must ou um portão G1 a G10 bloqueante são Must; RF Should são Should; a tela de estatísticas de RF-23 é Could. **Regra de consistência desta revisão: Must só depende de Must.** Para isso foram reestruturados: o contador e o marcador de uso (Must, T-018 e T-034) separados da tela de estatísticas (Could, T-049); a tela 18 base com persist() e espaço para reparo (Must, T-045) separada das estatísticas; o crédito de licença, o texto de privacidade e as instruções de instalação (Must, T-084) separados das boas-vindas (Should, T-083); o esquema de `settings` com `reminders[]` fechado antes da exportação (T-018), de modo que a tela de lembretes (Should, T-080) e a de dia e semana (Should, T-081) só o usam; o axe das telas Must (T-085) separado do axe das telas 04 e 22 (Should, T-086). Motivo para MoSCoW em vez de RICE: produto pessoal, sem usuários medidos nem receita, então alcance e confiança não têm base numérica (não inventar números). Dentro de cada prioridade, a ordem vem da dependência técnica e do risco: proteger dados (F4) antes de instalar (F5), verificar o Pages cedo (F0-V e o ensaio logo depois de F5). Corte em ordem, se uma fase passar do dobro da estimativa relativa (R-21): Could (T-049), depois Should (T-090, T-089, T-087, T-086, T-076, T-075, T-080, T-081, T-052, T-082, T-068, T-083), nunca Must; qualquer corte exige aprovação.

## Sequência e paralelismo
- **Sequencial (caminho obrigatório):** F0 inteira antes de F1; F1 antes de F2; F2 antes de F3 e F4; F4 antes de F5 (exportar antes de instalar); **F5 antes do ensaio (T-069..T-074)**; F5 antes de F6 e F7; F8 antes do primeiro deploy (F9b); o ensaio (primeira rodada) antes de F9b.
- **Paralelizável:** em F0, T-002, T-003, T-004 e T-010 depois de T-001 (ou sem dependência); em F1, T-020..T-023 (interpretador) em paralelo a T-015, T-025..T-028 (proposta); T-035 e T-036 em paralelo; F3 e F4 após F2; **F6 e F7 enquanto a pessoa executa o ensaio (T-070..T-073)**; em F8, T-081, T-082 e T-083; em F9a, T-071 e T-072 após T-070.
- **Conflito de código previsto (R-25):** `ui/i18n/pt-BR.ts`, `ui/screens/` compartilhadas e a tela de Configurações (T-080 e T-081); `domain/proposal` (T-025..T-027 sequenciais por isso); `persistence/db.ts` (T-017, T-053, T-059). Regra: mesclar uma tarefa por vez em cada um desses arquivos, com rebase antes do merge.
- **Dependências externas (da pessoa ou de terceiros):** "sim" de cada dependência npm (inclui o provedor de cobertura de T-006, fora de D-42); T-010, T-011, T-013, T-070 a T-074, T-089, T-090 e T-092 (ações restritas e aparelho); decisões D-52 (T-084) e D-56 (T-005, T-085, T-088). Ver `TASK_DEPENDENCIES.md`.

## Resolução das revisões (resumo; detalhe nas tabelas dos arquivos de revisão)
| Revisão | Onde foi tratado |
|---|---|
| Arquitetura G1 (Vitest antes do domínio) | T-014, T-016 e T-017 dependem de T-005; caminho crítico passa a começar por T-001, T-002, T-005 |
| Arquitetura G2 / QA (Must dependendo de Should) | Contadores em T-018 e T-034, tela 18 base em T-045, textos obrigatórios em T-084, axe em T-085 e T-086, desfazer só interface em T-082; validação de Must só depende de Must |
| Arquitetura G3 | T-053 (`backup.ts`, `replaceAll`), decodificadores em T-017 e T-055, T-059 e T-061 dependem de T-044 e T-053 |
| Arquitetura G4 | Divididas: ajuste (T-040 e T-041, T-042), edição (T-047 e T-048), migração (T-059 e T-060), PWA (T-063, T-064, T-065), revisão (T-033 e T-034), lembretes (T-077 e T-078), exportação (T-054 a T-057) |
| Arquitetura G5 | D-49 dividido por camada (T-019, T-029, T-050); `settings` completo em T-018 |
| Arquitetura G6 | Ensaio logo depois de F5 (T-069..T-074); proposta que diverge de D-60 (ver abaixo) |
| Arquitetura G7 | T-016 (forma do caso de uso, `store.ts`, `editing`); cada caso de uso devolve o inverso; T-082 só liga a interface |
| QA G1 a G6 | T-085 e T-086 (axe), T-006 (cobertura), T-025 (RN de RF-08), T-008 (WebKit), marcações "[Sim da pessoa]" e "[Pessoa: decidir]" nas tarefas, T-091 e critérios de SEC |

## Propostas que divergem de decisões (a pessoa confirma ao aprovar o plano; `USER_DECISIONS.md` não foi alterado)
1. **Ordem de D-60: ensaio de deploy (F9a) logo depois de F5, em vez de depois de F8.** Motivo: a pessoa precisa de HTTPS real e do Android com Chrome cedo, e uma falha de V2 ou V8 deve ser corrigida antes de F6 a F8. O ensaio continua exigindo o "sim" próprio da pessoa na hora (T-070) e a Factory não executa o deploy. Efeito: T-069 a T-074 saem de F9a-depois-de-F8 e vêm antes de F6 a F8; V4 a V6 (voz, avisos, badge) só existem depois de F6 e F7 e por isso ganham uma **segunda rodada curta** (T-089 e T-090, Should), com novo "sim" próprio.
2. **Dependência fora de D-42:** o provedor de cobertura do portão G7 (T-006). Proposto `@vitest/coverage-v8`, só com "sim" próprio; sem ele, G7 fica "não medido" e T-088 declara isso. Nenhuma outra dependência além de D-42 é planejada.
3. **Promoção Should para Must:** T-084 (crédito CC BY 4.0, texto de privacidade e instruções de instalação, vindos da tarefa Should de textos finais) por serem obrigação de licença e requisito bloqueante do primeiro deploy (SEC-33); T-072 (Android com Chrome no HTTPS real) por ser o motivo do ensaio antecipado.
4. **D-57 informado:** Android com Chrome (último disponível) e sem iPhone; V1 a V3 ficam "não verificado" (T-073) e nenhuma tarefa promete comportamento do Safari. D-57 em `USER_DECISIONS.md` não foi editada.
5. **Início da semana configurável (RF-21, RN-08):** o calendário de T-014 ganha o parâmetro `weekStart` e cada semana gravada guarda o seu; mudar o início só vale para semanas ainda não gravadas. É interpretação do plano, a confirmar com `business-product`.

## DÚVIDAS (precisam de resposta antes ou durante a execução)
1. A pessoa confirma a ordem proposta do ensaio e a segunda rodada curta (T-089), ou prefere manter o primeiro ensaio no ar até depois de F8 (mais exposição, R-23)?
2. A pessoa dá o "sim" ao provedor de cobertura (T-006) ou aceita G7 "não medido"?
3. A regra de `weekStart` (proposta 5) vale para `business-product`?
4. RF-15 aceita criar tarefa por texto (o `ParsedItem` já prevê `kind: 'task'`)? Hoje só T-046 cria tarefa por formulário.
5. A estrutura T-085 (Must, telas Must) mais T-086 (Should, telas 04 e 22) atende G8 ("24 telas"), ou a pessoa prefere promover voz e subrotina por texto a Must?
6. D-52 (texto de privacidade) e D-56 (portões bloqueantes) seguem "a confirmar" em TEST_STRATEGY: a pessoa decide em T-084, T-005, T-085 e T-088.

## Revisões humanas e homologação
| Momento | O que é revisado | Quem aprova |
|---|---|---|
| Antes de cada dependência nova (T-001, T-005, T-006, T-007, T-008, T-017, T-030) | Nome, versão, licença e motivo (D-42, SEC-18..23); T-006 e T-008 fora de D-42 ou instalação de ferramenta | João, "sim" por dependência |
| T-010 e T-011 (antes do primeiro push de código e do primeiro merge) | Varredura de segredos; proteção da `main` (inclusive administradores) e secret scanning | João, "sim" na hora, com ação, alvo, riscos e rollback |
| T-009 (marcar o CI como verificação obrigatória) | Passo manual no GitHub | João, "sim" na hora |
| T-013 (teste F0-V do Pages) | Publicação da página mínima, HTTPS e retirada | João, "sim" na hora |
| Fim de F1 (M1), de F4 (M2) e de F8 (M3) | Revisão de escopo da fase, estimativa real versus hipótese, risco de abandono (R-21) | João |
| T-070 (deploy de ensaio, D-62) | Ativação do Pages, ambiente `github-pages`, duas versões de teste, prazo | João, "sim" próprio |
| T-071, T-072 (aparelho e rollback, D-55, D-63) | Revert, revert após migração, V7, V8 e V9 no Android com Chrome | João executa; Factory registra |
| T-074 (retirada do ensaio) | Pages desativado ou revertido | João, "sim" na hora |
| T-087 (TalkBack), T-089 e T-090 (segunda rodada) | TalkBack e V4 a V6 no Android com Chrome | João executa; resultado ou "não verificado" (D-57) |
| T-092 (primeiro deploy valendo) | Checklist de T-091, pré-requisitos SEC bloqueantes | João, "sim" explícito |
| Divulgar o endereço a terceiros (fora do MVP) | Reavaliação de LGPD (D-53) | João, antes de divulgar |
| Cada merge | Testes verdes e revisão por **outro** agente (D-30); dependência nova, push e instalação de ferramenta pedem "sim" | Agente revisor; João nas ações restritas |

## Margem de risco no cronograma
Sem datas, a margem é por regra: (1) estimativas são hipótese; ao fim de cada fase a estimativa relativa é comparada com o esforço real e, se passar do dobro, o escopo é revisto com João (R-21); (2) F1 é a fase de maior esforço relativo (29 tarefas, um G no núcleo e um G na grade), por isso M1 é um ponto de revisão; (3) M2 (fim de F4) é o ponto de corte seguro: a agenda já é utilizável em `localhost` com dados protegidos; (4) o ensaio vem logo depois de F5, o que tira do fim do plano o risco de descobrir tarde problemas de HTTPS, exportação e atualização; (5) esperas externas (aparelho, "sim" na hora) não bloqueiam as tarefas de código: F6 a F8 andam enquanto a pessoa executa o ensaio, e só T-091 em diante espera por T-074; (6) riscos em `RISK_REGISTER.md`; os mais ligados ao plano: R-01 (Pages), R-15 (migração e rollback), R-16 (proteção da `main`), R-21 (escopo e abandono), R-25 (conflito entre tarefas paralelas), R-26 (cobertura não medida) e R-27 (início da semana configurável).
