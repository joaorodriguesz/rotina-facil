# Dependências entre tarefas — RotinaFácil

> Departamento: `project-delivery` · Criado em 2026-12-21 · Revisado após as revisões de arquitetura e de QA
> Fonte das dependências: coluna "Dependências" de `TASK_BACKLOG.md`. Todas apontam para IDs menores: não há ciclo (verificado pela ordem dos IDs e pelo `saas-plan.mjs check`). Regra desta revisão: **tarefa Must só depende de Must**.
> **Diagrama (draw.io, ADR-0006):** `docs/planning/diagrams/task-dependencies.drawio` (XML sem compressão, 92 tarefas e 210 setas, agrupado por fase; azul = Must, amarelo = Should, roxo = Could, laranja = ação da pessoa). A tabela textual abaixo traz as mesmas dependências.

## Tabela de dependências
| ID | Tarefa | Prioridade | Depende de | Libera |
|---|---|---|---|---|
| T-001 | Esqueleto do projeto | Must | — | T-002, T-004, T-005, T-007 |
| T-002 | check-layers e check-sinks | Must | T-001 | T-005, T-007, T-031 |
| T-003 | Textos de UX pendentes | Must | — | T-058, T-061, T-067, T-068, T-073, T-075, T-080, T-083 |
| T-004 | Ícones e check-icons | Must | T-001 | T-009, T-019, T-030, T-084 |
| T-005 | Vitest, test-commands e check:trace | Must | T-001, T-002 | T-006, T-009, T-014, T-016, T-017 |
| T-006 | Cobertura do núcleo (G7) | Must | T-005 | T-088 |
| T-007 | Build, CSP, Playwright de fumaça | Must | T-001, T-002 | T-008, T-009, T-012, T-028, T-030, T-060, T-063 |
| T-008 | WebKit informativo (G10) | Must | T-007 | T-088 |
| T-009 | CI e Dependabot (arquivos) | Must | T-004, T-005, T-007 | T-012 |
| T-010 | (pessoa) Varredura de segredos | Must | — | T-011 |
| T-011 | (pessoa) Proteger a main | Must | T-010 | T-012, T-013, T-069 |
| T-012 | Página mínima F0-V | Must | T-007, T-009, T-011 | T-013 |
| T-013 | [Removida por D-88] (pessoa) Executar F0-V | Must | T-011, T-012 | T-069 |
| T-014 | Domínio e calendário | Must | T-005 | T-015, T-016, T-017, T-020 |
| T-015 | Regras de itens | Must | T-014 | T-019, T-024, T-025, T-046 |
| T-016 | Forma do caso de uso e store | Must | T-005, T-014 | T-019, T-024, T-029, T-040, T-046, T-078, T-082 |
| T-017 | Camada de dados e decodificadores | Must | T-005, T-014 | T-018, T-019, T-024, T-044, T-046, T-050, T-053, T-055, T-059 |
| T-018 | Configurações e contadores de uso | Must | T-017 | T-034, T-054, T-062, T-077, T-080 |
| T-019 | Tipos de rotina | Must | T-004, T-015, T-016, T-017 | T-024, T-036, T-038, T-050 |
| T-020 | Interpretador base | Must | T-014 | T-021, T-022, T-032 |
| T-021 | Interpretador de fixos | Must | T-020 | T-023, T-033 |
| T-022 | Interpretador de atividades | Must | T-020 | T-023, T-033 |
| T-023 | Corpus de 60+ frases | Must | T-021, T-022 | T-033, T-052, T-088 |
| T-024 | Repositórios e confirmar revisão | Must | T-015, T-016, T-017, T-019 | T-029, T-033, T-035 |
| T-025 | Proposta (núcleo guloso) | Must | T-015 | T-026 |
| T-026 | "Não coube" | Must | T-025 | T-027 |
| T-027 | Travadas, semente e ajustes | Must | T-026 | T-028, T-029, T-040 |
| T-028 | Desempenho da proposta | Must | T-007, T-027 | T-088 |
| T-029 | Casos de uso da semana | Must | T-016, T-024, T-027 | T-037, T-039, T-040, T-043, T-044, T-047, T-054, T-081 |
| T-030 | Shell da interface | Must | T-004, T-007 | T-031, T-032, T-035, T-036, T-037, T-043, T-045, T-046, T-058, T-084 |
| T-031 | Varredura de i18n | Must | T-002, T-030 | — |
| T-032 | Tela de entrada (03) | Must | T-020, T-030 | T-033, T-068, T-075 |
| T-033 | Tela de revisão (06) | Must | T-021, T-022, T-023, T-024, T-032 | T-034, T-039, T-052 |
| T-034 | Marcador e contadores na revisão | Must | T-018, T-033 | T-049 |
| T-035 | Formulário (12) | Must | T-024, T-030 | T-039, T-043 |
| T-036 | Tela Tipos (14) | Must | T-019, T-030 | T-048, T-051 |
| T-037 | Grade da semana (07) | Must | T-029, T-030 | T-038, T-039 |
| T-038 | Marcas e filtro da grade | Must | T-019, T-037 | T-041 |
| T-039 | Montar semana e "Não coube" (09) | Must | T-029, T-033, T-035, T-037 | T-041 |
| T-040 | Ajuste: casos de uso | Must | T-016, T-027, T-029 | T-041, T-047 |
| T-041 | Ajuste: interface (10) | Must | T-038, T-039, T-040 | T-042 |
| T-042 | Travar, propor de novo e aceitar (M1) | Must | T-041 | T-065, T-082 |
| T-043 | Visão do dia (08) | Must | T-029, T-030, T-035 | T-048, T-051, T-065, T-078 |
| T-044 | Persistência robusta (RF-18) | Must | T-017, T-029 | T-045, T-061 |
| T-045 | Tela 18 base | Must | T-030, T-044 | T-049, T-060, T-067 |
| T-046 | Tarefas do dia (13) | Must | T-015, T-016, T-017, T-030 | T-047, T-051, T-054 |
| T-047 | Editar e remover: casos de uso | Must | T-029, T-040, T-046 | T-048, T-082 |
| T-048 | Editar e remover: tela (11) | Must | T-036, T-043, T-047 | T-065, T-085 |
| T-049 | "Meu uso": estatísticas | Could | T-034, T-045 | — |
| T-050 | Subrotina: dados | Must | T-017, T-019 | T-051, T-052, T-054, T-077 |
| T-051 | Subrotina: tela (21) | Must | T-036, T-043, T-046, T-050 | T-065, T-085 |
| T-052 | Subrotina por texto (22) | Should | T-023, T-033, T-050 | T-076, T-086 |
| T-053 | backup.ts e replaceAll | Must | T-017 | T-057, T-059 |
| T-054 | Exportação canônica | Must | T-018, T-029, T-046, T-050 | T-055, T-057, T-059 |
| T-055 | Validador de importação | Must | T-017, T-054 | T-056, T-057 |
| T-056 | Fixtures hostis e SEC-14 | Must | T-055 | T-058 |
| T-057 | Importar com ida e volta | Must | T-053, T-054, T-055 | T-058 |
| T-058 | Tela exportar/importar (16) | Must | T-003, T-030, T-056, T-057 | T-061, T-062 |
| T-059 | Migração: motor | Must | T-017, T-053, T-054 | T-060 |
| T-060 | Migração em Chromium real | Must | T-007, T-045, T-059 | T-061, T-066 |
| T-061 | Apagar tudo (24) | Must | T-003, T-044, T-058, T-060 | T-063, T-085 |
| T-062 | Lembrete de exportar (17) | Must | T-018, T-058 | T-063 |
| T-063 | PWA: manifesto e service worker | Must | T-007, T-061, T-062 | T-064, T-078, T-084 |
| T-064 | Pré-cache e subcaminho | Must | T-063 | T-065, T-066 |
| T-065 | E2E offline completo | Must | T-042, T-043, T-048, T-051, T-064 | T-069, T-088 |
| T-066 | Atualização só por toque | Must | T-060, T-064 | T-067, T-068, T-069 |
| T-067 | recover.ts e Reparar o app | Must | T-003, T-045, T-066 | T-069, T-085 |
| T-068 | Primeira execução (02) | Should | T-003, T-032, T-066 | T-083 |
| T-069 | [Removida por D-88] Preparar o ensaio (depois de F5) | Must | T-011, T-013, T-065, T-066, T-067 | T-070 |
| T-070 | [Removida por D-88] (pessoa) "Sim" e publicar o ensaio | Must | T-069 | T-071, T-072 |
| T-071 | (pessoa) Ensaio de rollback | Must | T-088 | T-091 |
| T-072 | (pessoa) Android com Chrome: V7 e V8 | Must | T-080, T-088 | T-091 |
| T-073 | iPhone: V1 a V3 não verificado | Must | T-003 | T-074 |
| T-074 | [Removida por D-88] (pessoa) Retirar o ensaio | Must | T-071, T-072, T-073 | T-089, T-091 |
| T-075 | Entrada por voz (04) | Should | T-003, T-032 | T-076, T-086, T-089 |
| T-076 | Voz na subrotina | Should | T-052, T-075 | — |
| T-077 | Política pura de lembretes | Must | T-018, T-050 | T-078 |
| T-078 | Driver de lembretes e faixa (23) | Must | T-016, T-043, T-063, T-077 | T-079, T-080 |
| T-079 | Lembretes degradado | Must | T-078 | T-085 |
| T-080 | Config. dos lembretes (15) | Should | T-003, T-018, T-078 | T-081, T-089 |
| T-081 | Config. do dia e da semana | Should | T-029, T-080 | — |
| T-082 | Desfazer: interface e pilha | Should | T-016, T-042, T-047 | — |
| T-083 | Boas-vindas (01) | Should | T-003, T-068 | — |
| T-084 | Mais e Sobre (20) | Must | T-004, T-030, T-063 | T-085 |
| T-085 | Axe das telas Must | Must | T-048, T-051, T-061, T-067, T-079, T-084 | T-086, T-087, T-088 |
| T-086 | Axe das telas 04 e 22 | Should | T-052, T-075, T-085 | — |
| T-087 | (pessoa) TalkBack | Should | T-085 | — |
| T-088 | Fechamento dos portões G1 a G10 (M3) | Must | T-006, T-008, T-023, T-028, T-060, T-065, T-085 | T-089, T-091 |
| T-089 | [Removida por D-88] (pessoa) Segundo ensaio: V4 a V6 | Should | T-074, T-075, T-080, T-088 | T-090 |
| T-090 | [Removida por D-88] (pessoa) Retirar o segundo ensaio | Should | T-089 | — |
| T-091 | Checklist do primeiro deploy | Must | T-071, T-072, T-088 | T-092 |
| T-092 | (pessoa) Primeiro deploy valendo | Must | T-091 | — |

## Dependências externas
| Dependência | Tarefas afetadas | Responsável | Prazo | Estado |
|---|---|---|---|---|
| "Sim" por dependência npm (Preact, Vite, TypeScript, Vitest, Playwright, fake-indexeddb, axe-core; D-42) | T-001, T-005, T-007, T-017, T-030 | João | Antes de cada tarefa | Pendente |
| "Sim" para o provedor de cobertura (`@vitest/coverage-v8` proposto, fora de D-42); sem o "sim", G7 fica "não medido" | T-006, T-088 | João | Antes de T-006 | Pendente |
| "Sim" para instalar o navegador WebKit do Playwright; sem o "sim", G10 fica "não executado" | T-008 | João | Antes de T-008 | Pendente |
| "Sim" para a varredura do histórico e antes de cada push | T-010 e todo push | João | Antes do primeiro push de código | Pendente |
| "Sim" para proteger a `main` (inclusive administradores) e ligar secret scanning | T-011 e todo merge no remoto | João | Antes do primeiro merge no remoto (R-16) | Pendente |
| "Sim" para marcar o CI como verificação obrigatória | T-009 (passo manual) | João | Depois de T-011 | Pendente |
| "Sim" para o teste de viabilidade do Pages (F0-V) | T-013 | João | Fim de F0 | Pendente |
| Pages atender esta conta e visibilidade (hipótese, R-01) | T-013, T-063, T-069..T-074, T-091, T-092 | GitHub; João confere | Resultado em T-013 | Desconhecido |
| "Sim" próprio do deploy de ensaio (D-62), com ordem proposta diferente de D-60 | T-070..T-074 | João | Depois de T-069 | Pendente |
| Aparelho: Android com Chrome (último disponível), informado pela pessoa; sem iPhone (D-57) | T-072, T-073, T-087, T-089 | João | Antes de T-072 | Informado em conversa; D-57 não editada |
| "Sim" próprio da segunda rodada do ensaio e retirada (Should) | T-089, T-090 | João | Depois de T-088 | Pendente |
| Decisões D-52 (texto de privacidade) e D-56 (portões bloqueantes) ainda "a confirmar" na estratégia | T-005, T-084, T-085, T-088 | João | Antes de T-005 e T-084 | Pendente |
| "Sim" explícito do primeiro deploy valendo | T-092 | João | Depois de T-091 | Pendente |
| Conferir SHAs de ações, versões e licenças na fonte oficial na hora | T-004, T-009, T-069, T-091 | Agente dono da tarefa | No dia da tarefa | Pendente |
| Navegadores do Playwright instalados no ambiente (falha por ambiente é relatada como tal) | T-007 e todas as E2E | João (instalação de ferramenta pede "sim") | Antes de T-007 | Pendente |

## Caminho crítico
Maior cadeia de dependências, **só com tarefas Must** (hipótese de esforço: G em T-025; o resto M ou P):

T-001 → T-002 → T-005 → T-014 → T-015 → T-025 → T-026 → T-027 → T-029 → T-054 → T-055 → T-057 → T-058 → T-061 → T-063 → T-064 → T-066 → T-067 → T-069 → T-070 → T-071 → T-074 → T-091 → T-092

- A cadeia começa pelo Vitest (T-005): o domínio e o interpretador dependem dele (G1 da revisão).
- **Esperas fora do código** dentro da cadeia: T-070, T-071 e T-074 são da pessoa ("sim" na hora, publicação, rollback, retirada); T-069 só começa depois de T-011 e T-013, que seguem a sequência manual **T-010 → T-011 → T-013** (varredura, proteção da `main`, F0-V). Se o "sim" faltar, o desenvolvimento segue em branches locais e T-069 em diante fica Bloqueada. Não há relógio de 7 dias: V3 (iPhone) é "não verificado" (T-073); se um aparelho for emprestado, V3 exige 7 dias de espera, que não entram na cadeia.
- Em paralelo ao ensaio (T-070..T-073), andam F6, F7 e F8 (T-075..T-088); T-091 precisa de T-074 e de T-088, e a cadeia fica determinada por T-074 enquanto F8 for mais curta que a espera do ensaio, ou por T-088 se for mais longa (hipótese).
- Folga: o interpretador (T-020..T-023) e a interface de F1 têm folga em relação à proposta (T-025..T-029); T-033 e T-039 as reúnem.
- Corte de escopo: T-049 (Could) e todas as Should não estão na cadeia crítica nem são pré-requisito de Must; cortá-las não exige reabrir dependências (T-086 e a lista de telas de T-085 registram a tela ausente).
- Pontos de cuidado: T-060 (migração em Chromium real) e T-063..T-066 (service worker e atualização) são as de maior risco técnico (R-15).
