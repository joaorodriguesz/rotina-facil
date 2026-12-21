# Plano de execução — RotinaFácil

> Departamento: `project-delivery` · Criado em 2026-12-21 · Gate aprovado: João em 2026-12-21 (score 100%)
> Hierarquia: Produto → Fase → Épico → Feature → User Story → Task → Subtask (seção 10).
> Produto: RotinaFácil, PWA Web mobile-first, pessoal, gratuita, offline, sem backend (plataforma só Web; sem épicos mobile). Fontes: `PRODUCT_ROADMAP.md` (F0 a F9b), `PRD.md` (RF-01..RF-29), `ARCHITECTURE.md`, `TEST_STRATEGY.md`, `INFRASTRUCTURE_PLAN.md`, `RISK_ANALYSIS.md`, `USER_DECISIONS.md` (todas confirmadas).
> **Sem datas.** Estimativas P, M e G são hipótese relativa, nunca medida. Este plano não altera o escopo aprovado; qualquer mudança de escopo, prazo ou prioridade do MVP precisa de nova aprovação.
> A Factory ainda **não executa deploy**: o ensaio e o primeiro deploy são tarefas "[Pessoa]" (manuais ou aprovadas na hora); `/saas-deploy check` só prepara.

## Resumo em números
69 tarefas (T-001..T-069): **57 Must, 11 Should, 1 Could**. A contagem passa um pouco de 60 porque o produto tem 29 RF, 24 telas e cinco etapas manuais restritas; cada tarefa é um PR revisável e tudo que foi dividido tem dono e teste próprios. Não há tarefa de "testes" isolada: testes entram junto de cada tarefa (T-061 só fecha portões e mede o que já foi testado).

| Fase | Tarefas | Must | Should | Could |
|---|---|---|---|---|
| F0 Fundação | T-001..T-012 (12) | 12 | 0 | 0 |
| F1 Núcleo e interpretador | T-013..T-031 (19) | 19 | 0 | 0 |
| F2 Semana e dia | T-032..T-037 (6) | 5 | 0 | 1 |
| F3 Subrotinas | T-038..T-040 (3) | 2 | 1 | 0 |
| F4 Exportar, importar, apagar | T-041..T-046 (6) | 6 | 0 | 0 |
| F5 PWA e offline | T-047..T-050 (4) | 3 | 1 | 0 |
| F6 Voz | T-051..T-052 (2) | 0 | 2 | 0 |
| F7 Lembretes | T-053..T-055 (3) | 2 | 1 | 0 |
| F8 Polimento e acessibilidade | T-056..T-061 (6) | 2 | 4 | 0 |
| F9a Deploy de ensaio | T-062..T-067 (6) | 4 | 2 | 0 |
| F9b Primeiro deploy | T-068..T-069 (2) | 2 | 0 | 0 |

## Fases e épicos
| Fase | Épico | Objetivo | Features | Marco |
|---|---|---|---|---|
| F0 | E0.1 Esqueleto e verificações | Projeto que compila, testa e roda local com portões estáticos | Projeto base; `check-layers` e `check-sinks`; ícones e `check-icons`; Vitest e `check:trace`; build com CSP; ajuste de textos de UX | Build e testes vazios passam |
| F0 | E0.2 Remoto sob controle | Repositório público protegido e Pages verificado cedo (R-01, R-09, R-16) | CI e Dependabot descritos; varredura de segredos; proteção da `main` e secret scanning; página mínima; teste F0-V | F0-V Pages viável (ou fallback local) |
| F0 | E0.3 Dados mínimos | Base de persistência | IndexedDB mínima, `Result`/`DataError`, contadores, relógio | Camada de dados testada |
| F1 | E1.1 Domínio e dados | Modelo, regras, tipos e gravação atômica | Modelo e calendário; regras de itens; tipos; repositórios | Núcleo de dados testado |
| F1 | E1.2 Interpretador | Texto vira itens, sem chute | Base e vocabulário; fixos; atividades; corpus 60+ | Corpus 100% |
| F1 | E1.3 Proposta de semana | Proposta determinística, explicada e ajustável | Guloso; "Não coube"; travadas e semente; semana gravada e aceita | Proposta determinística testada |
| F1 | E1.4 Telas de cadastro e proposta | Fluxo de ponta a ponta | Shell; entrada; revisão e marcador H3; formulário; tipos; montar; ajustar e aceitar | M1 Núcleo funcional |
| F2 | E2.1 Semana e dia | Ver a agenda | Grade da semana; linha do tempo do dia | E2E a 360 px |
| F2 | E2.2 Tarefas, edição e uso | Operar a agenda | Persistência robusta; tarefas do dia; editar e remover; Meu uso | Dados sobrevivem a recarregar |
| F3 | E3.1 Subrotinas | Checklist por tipo | Dados; telas; criação por texto | Limite de 30 e estado persistido |
| F4 | E4.1 Exportar e importar | Proteção dos dados | Exportação canônica; validador e fixtures hostis; tela | Ida e volta idêntica |
| F4 | E4.2 Migração e apagar | Migrar com cópia e apagar com verificação | Migração v1 para v2; apagar tudo; lembrete de exportar | M2 Uso local completo |
| F5 | E5.1 PWA e offline | App instalável e offline | Manifesto e SW; atualização por toque; recuperação; primeira execução | Offline simulado e atualização testados |
| F6 | E6.1 Voz | Entrada por voz opcional | Voz; voz na subrotina | Digitação segue completa |
| F7 | E7.1 Lembretes | Lembretes dentro do app | Motor e faixa; degradado; configuração e avisos por gesto | Relógio simulado e permissão negada testados |
| F8 | E8.1 Polimento e acessibilidade | MVP candidato | Configurações; desfazer; textos finais; axe e contraste; TalkBack; portões | M3 MVP candidato |
| F9a | E9.1 Deploy de ensaio | Verificar o que só se faz publicando (D-62) | Preparação; publicação do ensaio; rollback; Android; iPhone; retirada | M3b Ensaio concluído |
| F9b | E9.2 Primeiro deploy | Publicar para uso real | Checklist; publicação | M4 MVP publicado |

## Features, user stories e tarefas
| Feature | User story | Tarefas |
|---|---|---|
| Projeto base e portões | Como mantenedora, quero um esqueleto que compila e reprova violações, para construir sem regressão | T-001, T-002, T-004, T-005, T-006, T-012 |
| Remoto e CI | Como pessoa dona do repositório público, quero a `main` protegida e sem segredos, para o merge automático ser seguro | T-007, T-008, T-009 |
| Viabilidade do Pages | Como pessoa, quero saber cedo se o Pages serve a minha conta, para não descobrir só no fim | T-010, T-011 |
| Texto vira itens | Como pessoa, quero digitar minha rotina em português e revisar o que foi entendido, para não preencher formulários | T-013, T-014, T-015, T-016, T-017, T-018, T-019, T-020, T-026, T-027, T-028, T-029 |
| Montar a semana | Como pessoa, quero que o app proponha horários livres e explique o que não coube, para ajustar até caber | T-021, T-022, T-023, T-024, T-030, T-031 |
| Ver e operar a agenda | Como pessoa, quero ver semana e dia em 360 px, editar, remover e cuidar das tarefas do dia | T-032, T-033, T-034, T-035, T-036, T-037, T-057 |
| Subrotina | Como pessoa, quero uma checklist por tipo de rotina, criada por texto ou voz | T-038, T-039, T-040, T-052 |
| Proteger meus dados | Como pessoa, quero exportar, importar e apagar tudo com segurança e ser lembrada de exportar | T-041, T-042, T-043, T-044, T-045, T-046 |
| App instalável e offline | Como pessoa, quero instalar e usar sem internet, com atualização que não perde dados | T-047, T-048, T-049, T-050 |
| Voz | Como pessoa, quero ditar em vez de digitar, sabendo o que isso envia ao navegador | T-051, T-052 |
| Lembretes | Como pessoa, quero ser lembrada dos itens pendentes enquanto o bloco do tipo está ativo | T-053, T-054, T-055 |
| Ajustes finais e acessibilidade | Como pessoa, quero configurar o dia, desfazer e usar o app com leitor de tela | T-056, T-058, T-059, T-060, T-061 |
| Ensaio e publicação | Como pessoa, quero ensaiar a publicação e o rollback antes do uso real | T-062, T-063, T-064, T-065, T-066, T-067, T-068, T-069 |

As subtarefas (Subtask) de cada tarefa são os itens dos critérios de aceite e a lista de "Detalhes" em `TASK_BACKLOG.md`; não são IDs próprios para não inflar o backlog.

## Método de priorização
MoSCoW herdado do PRD (M, S, C) e dos portões bloqueantes de TEST_STRATEGY (D-56): tarefas que entregam RF Must ou um portão G1 a G10 bloqueante são Must; RF Should são Should; RF-23 (tela Meu uso) é Could. Motivo para MoSCoW em vez de RICE: produto pessoal, sem usuários medidos nem receita, então alcance e confiança não têm base numérica (não inventar números). Dentro de cada prioridade, a ordem vem da dependência técnica e do risco: proteger dados (F4) antes de instalar (F5), verificar o Pages cedo (F0-V). Corte em ordem, se uma fase passar do dobro da estimativa relativa (R-21): Could (T-037), depois Should (T-052, T-051, T-055, T-040, T-057, T-056, T-050, T-058), nunca Must; qualquer corte exige aprovação.

## Sequência e paralelismo
- **Sequencial (caminho obrigatório):** F0 inteira antes de F1; F1 antes de F2; F2 antes de F3 e F4; F4 antes de F5 (exportar antes de instalar); F5 antes de F6 e F7; F8 antes de F9a; F9a antes de F9b.
- **Paralelizável:** em F0, T-002, T-003, T-004, T-005 e T-008 depois de T-001 (ou sem dependência); em F1, T-016 a T-019 (interpretador) em paralelo a T-014, T-015 e T-021 a T-024 (proposta); T-028 e T-029 em paralelo; F3 e F4 após F2; F6 e F7 após F5 (F7 tem prioridade); em F8, T-056, T-057 e T-058; em F9a, T-064, T-065 e T-066.
- **Conflito de código previsto (R-25):** `ui/i18n/pt-BR.ts`, `ui/screens/` compartilhadas e a tela de Configurações (T-055 e T-056); `domain/proposal` (T-021 a T-023 são sequenciais por isso); `persistence/db.ts` (T-012, T-044). Regra: mesclar uma tarefa por vez em cada um desses arquivos, com rebase antes do merge.
- **Dependências externas (da pessoa ou de terceiros):** "sim" de cada dependência npm; T-008, T-009, T-011, T-063 a T-067 e T-069 (ações restritas e aparelhos); informação dos aparelhos (D-57). Ver `TASK_DEPENDENCIES.md`.

## Revisões humanas e homologação
| Momento | O que é revisado | Quem aprova |
|---|---|---|
| Antes de cada dependência nova (T-001, T-005, T-006, T-012, T-059) | Nome, versão, licença e motivo (D-42, SEC-18..23) | João, "sim" por dependência |
| T-008 e T-009 (antes do primeiro push de código e do primeiro merge) | Varredura de segredos; proteção da `main` (inclusive administradores) e secret scanning | João, "sim" na hora, com ação, alvo, riscos e rollback |
| T-007 (marcar o CI como verificação obrigatória) | Passo manual no GitHub | João, "sim" na hora |
| T-011 (teste F0-V do Pages) | Publicação da página mínima, HTTPS e retirada | João, "sim" na hora |
| Fim de F1 (M1), de F4 (M2) e de F8 (M3) | Revisão de escopo da fase, estimativa real versus hipótese, risco de abandono (R-21) | João |
| T-060, T-065, T-066 (aparelhos) | Execução de TalkBack, V4 a V8 e V1 a V3 | João executa; resultado ou "não verificado" (D-57) |
| T-063 (deploy de ensaio, D-62) | Ativação do Pages, ambiente `github-pages`, duas versões de teste, prazo | João, "sim" próprio |
| T-064 (rollback ensaiado, D-55, D-63) | Revert e revert após migração | João executa; Factory registra |
| T-069 (primeiro deploy valendo) | Checklist de T-068, pré-requisitos SEC bloqueantes | João, "sim" explícito |
| Divulgar o endereço a terceiros (fora do MVP) | Reavaliação de LGPD (D-53) | João, antes de divulgar |
| Cada merge | Testes verdes e revisão por **outro** agente (D-30); dependência nova, push e instalação de ferramenta pedem "sim" | Agente revisor; João nas ações restritas |

## Margem de risco no cronograma
Sem datas, a margem é por regra: (1) estimativas são hipótese; ao fim de cada fase a estimativa relativa é comparada com o esforço real e, se passar do dobro, o escopo é revisto com João (R-21); (2) F1 é a fase de maior esforço relativo (19 tarefas, três G), por isso M1 é um ponto de revisão; (3) M2 (fim de F4) é o ponto de corte seguro: a agenda já é utilizável em `localhost` com dados protegidos; (4) F9a pode ser antecipada para depois de F5 se João quiser verificar o Pages com o pacote real mais cedo (sem outras mudanças de dependência, ver PRODUCT_ROADMAP); (5) esperas externas (aparelhos, "sim" na hora) não bloqueiam as tarefas de código: ficam fora do caminho de código e só travam T-062 em diante; (6) riscos em `RISK_REGISTER.md`; os mais ligados ao plano: R-01 (Pages), R-15 (migração e rollback), R-16 (proteção da `main`), R-21 (escopo e abandono) e R-25 (conflito entre tarefas paralelas).
