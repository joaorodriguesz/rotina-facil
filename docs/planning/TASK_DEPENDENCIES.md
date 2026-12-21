# Dependências entre tarefas — RotinaFácil

> Departamento: `project-delivery` · Criado em 2026-12-21
> Fonte das dependências: coluna "Dependências" de `TASK_BACKLOG.md`. Todas apontam para IDs menores: não há ciclo (verificado pela ordem dos IDs e pelo `saas-plan.mjs check`). O diagrama agrupa por fase para ficar legível; as setas entre fases mostram as dependências que cruzam fases.

```mermaid
flowchart LR
  subgraph F0[F0 Fundacao]
    T001[T-001 esqueleto] --> T002[T-002 camadas e sinks]
    T001 --> T004[T-004 icones]
    T001 --> T005[T-005 Vitest e trace]
    T002 --> T005
    T002 --> T006[T-006 build e CSP]
    T005 --> T007[T-007 CI]
    T006 --> T007
    T008[T-008 segredos pessoa] --> T009[T-009 main protegida pessoa]
    T006 --> T010[T-010 pagina minima]
    T007 --> T010
    T009 --> T010
    T009 --> T011[T-011 F0-V pessoa]
    T010 --> T011
    T005 --> T012[T-012 dados minimos]
    T001 --> T012
    T003[T-003 textos UX]
  end
  subgraph F1[F1 Nucleo]
    T013[T-013 dominio] --> T014[T-014 regras]
    T013 --> T015[T-015 tipos]
    T012 --> T015
    T013 --> T016[T-016 interpretador base]
    T016 --> T017[T-017 fixos]
    T014 --> T017
    T016 --> T018[T-018 atividades]
    T017 --> T019[T-019 corpus]
    T018 --> T019
    T012 --> T020[T-020 repositorios]
    T014 --> T020
    T015 --> T020
    T014 --> T021[T-021 proposta]
    T021 --> T022[T-022 nao coube]
    T022 --> T023[T-023 travadas e semente]
    T020 --> T024[T-024 semana gravada]
    T023 --> T024
    T004 --> T025[T-025 shell UI]
    T006 --> T025
    T016 --> T026[T-026 entrada]
    T025 --> T026
    T017 --> T027[T-027 revisao]
    T018 --> T027
    T019 --> T027
    T020 --> T027
    T026 --> T027
    T020 --> T028[T-028 formulario]
    T025 --> T028
    T015 --> T029[T-029 tela tipos]
    T025 --> T029
    T024 --> T030[T-030 montar]
    T025 --> T030
    T027 --> T030
    T030 --> T031[T-031 ajustar e aceitar]
  end
  subgraph F2[F2 Semana e dia]
    T031 --> T032[T-032 semana]
    T031 --> T033[T-033 dia]
    T012 --> T034[T-034 persistencia robusta]
    T024 --> T034
    T012 --> T035[T-035 tarefas]
    T014 --> T035
    T025 --> T035
    T031 --> T036[T-036 editar e remover]
    T034 --> T036
    T024 --> T037[T-037 Meu uso]
    T025 --> T037
    T027 --> T037
  end
  subgraph F3[F3 Subrotinas]
    T012 --> T038[T-038 subrotina dados]
    T015 --> T038
    T029 --> T039[T-039 subrotina UI]
    T033 --> T039
    T035 --> T039
    T038 --> T039
    T019 --> T040[T-040 subrotina por texto]
    T027 --> T040
    T038 --> T040
  end
  subgraph F4[F4 Dados]
    T024 --> T041[T-041 exportar]
    T035 --> T041
    T037 --> T041
    T038 --> T041
    T041 --> T042[T-042 validador]
    T003 --> T043[T-043 tela exportar]
    T025 --> T043
    T041 --> T043
    T042 --> T043
    T012 --> T044[T-044 migracao]
    T041 --> T044
    T003 --> T045[T-045 apagar tudo]
    T043 --> T045
    T044 --> T045
    T012 --> T046[T-046 lembrete exportar]
    T043 --> T046
  end
  subgraph F5[F5 PWA]
    T006 --> T047[T-047 PWA e offline]
    T045 --> T047
    T046 --> T047
    T044 --> T048[T-048 atualizacao]
    T047 --> T048
    T037 --> T049[T-049 recover]
    T048 --> T049
    T026 --> T050[T-050 primeira execucao]
    T048 --> T050
  end
  subgraph F6[F6 Voz]
    T026 --> T051[T-051 voz]
    T047 --> T051
    T040 --> T052[T-052 voz subrotina]
    T051 --> T052
  end
  subgraph F7[F7 Lembretes]
    T033 --> T053[T-053 motor]
    T038 --> T053
    T047 --> T053
    T053 --> T054[T-054 degradado]
    T053 --> T055[T-055 config lembretes]
  end
  subgraph F8[F8 Polimento]
    T055 --> T056[T-056 config dia]
    T031 --> T057[T-057 desfazer]
    T036 --> T057
    T025 --> T058[T-058 textos finais]
    T050 --> T058
    T049 --> T059[T-059 axe e contraste]
    T054 --> T059
    T056 --> T059
    T057 --> T059
    T058 --> T059
    T059 --> T060[T-060 TalkBack pessoa]
    T052 --> T061[T-061 portoes]
    T055 --> T061
    T059 --> T061
    T060 --> T061
  end
  subgraph F9[F9 Publicacao]
    T009 --> T062[T-062 preparar ensaio]
    T011 --> T062
    T061 --> T062
    T062 --> T063[T-063 ensaio pessoa]
    T063 --> T064[T-064 rollback pessoa]
    T063 --> T065[T-065 Android pessoa]
    T063 --> T066[T-066 iPhone pessoa]
    T064 --> T067[T-067 retirar ensaio]
    T065 --> T067
    T066 --> T067
    T067 --> T068[T-068 checklist 1o deploy]
    T068 --> T069[T-069 deploy valendo pessoa]
  end
```

## Dependências externas
| Dependência | Tarefas afetadas | Responsável | Prazo | Estado |
|---|---|---|---|---|
| "Sim" por dependência npm (Preact, Vite, TypeScript, Vitest, Playwright, fake-indexeddb, axe-core; D-42) | T-001, T-005, T-006, T-012, T-059 | João | Antes de cada tarefa | Pendente |
| "Sim" para a varredura do histórico e antes de cada push | T-008 e todo push | João | Antes do primeiro push de código | Pendente |
| "Sim" para proteger a `main` (inclusive administradores) e ligar secret scanning | T-009 e todo merge no remoto | João | Antes do primeiro merge no remoto (R-16) | Pendente |
| "Sim" para marcar o CI como verificação obrigatória | T-007 (passo manual) | João | Depois de T-009 | Pendente |
| "Sim" para o teste de viabilidade do Pages (F0-V) | T-011 | João | Fim de F0 | Pendente |
| Informar os aparelhos disponíveis (Android de entrada com Chrome; iPhone com Safari; D-57) | T-060, T-065, T-066 | João | Antes do fim de F8 | Pendente |
| Pages atender esta conta e visibilidade (hipótese, R-01) | T-011, T-047, T-062 a T-069 | GitHub; João confere | Resultado em T-011 | Desconhecido |
| "Sim" próprio do deploy de ensaio (D-62) | T-063 a T-067 | João | Depois de T-062 | Pendente |
| "Sim" explícito do primeiro deploy valendo | T-069 | João | Depois de T-068 | Pendente |
| Conferir SHAs de ações, versões e licenças na fonte oficial na hora | T-004, T-007, T-062, T-068 | Agente dono da tarefa | No dia da tarefa | Pendente |
| Navegadores do Playwright instalados no ambiente (falha por ambiente é relatada como tal) | T-006 e todas as E2E | João (instalação de ferramenta pede "sim") | Antes de T-006 | Pendente |

## Caminho crítico
Maior cadeia de dependências (hipótese de esforço: G nas tarefas T-021, T-041, T-047, T-053):

T-001 → T-013 → T-014 → T-021 → T-022 → T-023 → T-024 → T-041 → T-043 → T-045 → T-047 → T-053 → T-055 → T-056 → T-059 → T-060 → T-061 → T-062 → T-063 → T-064 → T-067 → T-068 → T-069

- Fora do caminho de código, mas bloqueando T-062: **T-008 → T-009** e **T-011** (varredura, proteção da `main`, F0-V). Se faltar o "sim", o desenvolvimento segue em branches locais e T-062 em diante fica Bloqueada.
- Folga: o interpretador (T-016 a T-019) e a interface de F1 (T-025 a T-029) têm folga em relação à proposta (T-021 a T-024), mas T-027 e T-030 as reúnem; atrasos no interpretador atrasam T-030.
- Se o corte de escopo for necessário, T-037, T-040, T-051, T-052, T-055 e T-056 são Could ou Should; T-055 e T-056 estão no caminho crítico apenas por ordem de F7 e F8 (T-056 acrescenta seções à tela criada em T-055): cortá-las exige reabrir as dependências com aprovação.
- Pontos de cuidado: T-024 e T-041 só avançam depois de F1 completa; T-044 (migração em Chromium real) e T-047 (service worker) são as tarefas de maior risco técnico (R-15).
