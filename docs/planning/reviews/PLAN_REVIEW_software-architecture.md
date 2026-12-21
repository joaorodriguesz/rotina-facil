# Revisão técnica do plano de execução — software-architecture

> Revisor: `software-architecture` · 2026-12-20 · Escopo: ordem técnica de `TASK_BACKLOG.md` (69 tarefas), `TASK_DEPENDENCIES.md`, `DELIVERY_MILESTONES.md` e `PROJECT_EXECUTION_PLAN.md`, conferidos com `ARCHITECTURE.md` e ADR-0001..0004. O plano não foi editado. Nada foi executado: é leitura de documentos.
> Não consegui abrir `PRODUCT_ROADMAP.md` nem `AREA_HANDOFF.md` com a profundidade pedida; as conclusões se apoiam no que o plano e a arquitetura citam deles (**limitação**).

## Resultado do checklist
| Item | Resultado |
|---|---|
| Dependências sem ciclos | OK. Todas apontam para IDs menores e o diagrama bate com a coluna "Dependências". Faltam arestas (G1, G3, M1, M3). |
| Contagens (57 Must, 11 Should, 1 Could; por fase) | Conferidas, batem. |
| Camadas na ordem domínio → interpretador → persistência → UI → PWA | Parcial. A persistência (T-012) vem antes do domínio. A camada `app` (store, desfazer) não tem tarefa própria (G7). |
| Tarefas do tamanho de um PR | Não. Há 11 tarefas G; pelo menos 7 precisam ser divididas (G4). |
| Caminho crítico plausível | Parcial. Passa por tarefas Should e Could (G2). |
| Cobertura dos módulos da arquitetura | Quase. Lacunas em G3 e M8. |

## Problemas graves

**G1. Domínio e interpretador não dependem do Vitest (T-005).**
- T-013 depende só de T-001. Todas as tarefas de domínio e interpretador (T-013 a T-024) herdam isso.
- Cada uma exige "testes na própria tarefa" e usa Vitest, que só entra em T-005. T-012 já depende de T-005, mas T-013 não.
- Correção: T-013 passa a depender de T-005. O caminho crítico declarado muda de `T-001 → T-013` para `T-001 → T-002 → T-005 → T-013`.

**G2. Tarefa Could e tarefas Should bloqueiam tarefas Must.**
- T-037 ("Meu uso", Could) é pré-requisito de T-041 (exportar, Must) e de T-049 (recuperação, Must).
- Os contadores de uso (`kv/usage`) fazem parte do formato exportado, mas a tela 18 não. A tela também abriga "Reparar", o resultado de `persist()` e "Descartar cópia". O corte previsto para T-037 quebra o plano.
- T-059 (Must) depende de T-056, T-057 e T-058 (Should).
- T-061 (Must) depende de T-052, T-055 e T-060 (Should).
- O caminho crítico passa por T-055 e T-056, ambas Should. O "ponto de corte" das fases F6 a F8 fica contraditório.
- Correção:
  - Separar "contadores e `kv/usage`" (Must, dentro de T-027 ou de uma tarefa pequena) da tela 18.
  - T-041 depende dos contadores, e T-049 passa a ter "Reparar" numa tela mínima ou em Mais.
  - Dependências de Must só apontam para Must, ou o plano declara "se cortada, a dependência cai" com a tarefa dependente reescrita.
  - Refazer o caminho crítico só com Must.

**G3. Cópia, substituição atômica e decodificadores não têm dono antes de quem os usa.**
- `persistence/exchange` (ler e substituir o estado), `backup.ts` (a cópia "a mesma da migração") e `persistence/decoders` (leitura defensiva, "dados inconsistentes") só existem em T-044 ou em nenhuma tarefa.
- T-043 (importar, E-06) precisa de cópia e substituição, mas depende só de T-041 e T-042. Na ordem do plano, T-043 vem antes de T-044.
- Os decodificadores não aparecem em nenhuma tarefa. A arquitetura diz que são o mesmo código do validador, então T-042 e T-012/T-020 deveriam usá-los.
- T-044 (migração, escritora única) e T-045 (apagar tudo) dependem de `single-writer`, criado só em T-034. Nenhuma dessas duas depende de T-034.
- Correção:
  - Criar uma tarefa M "backup.ts e replaceAll atômico", antes de T-043, ou antecipar o trecho de T-044 que cria o backup.
  - Pôr os decodificadores em T-012 (esqueleto) e T-020/T-024 (uso).
  - Adicionar T-034 às dependências de T-044 e T-045.

**G4. Tarefas grandes demais para um PR.** As tarefas G e as que juntam camadas devem ser divididas:
- T-031 (ajustar por toque):
  - mover, duração, remover, adicionar, travar, propor de novo, aceitar, validação e E2E E-03;
  - dividir em casos de uso (domínio e `app`) e interface, e em mover/duração/remover/adicionar e travar/propor/aceitar.
- T-036 (editar e remover):
  - mistura domínio (supressão "só esta ocorrência", par noturno, "precisa reajustar"), persistência e telas;
  - dividir domínio e caso de uso da interface.
- T-044 (migração):
  - `blocked`, falha injetada, morte no meio e `NEWER_SCHEMA`, tudo em Chromium real;
  - dividir em motor de migração com `fake-indexeddb` e cenários em navegador real.
- T-047 (PWA):
  - manifesto, SW, `build-precache`, E2E offline com servidor que cai, subcaminho e a faixa de E2E de RF-01..24;
  - dividir em SW, pré-cache e build, e E2E offline completo.
- T-027 (revisão):
  - cinco dependências, marcador H3 e dois E2E;
  - separar o marcador e os contadores locais.
- T-041/T-042:
  - canonicalização, ida e volta com `export-max`, validador e fixtures hostis, com seis ou mais categorias cada;
  - T-042 já é uma tarefa própria, mas deve citar a divisão das fixtures por categoria.
- T-053 (motor de lembretes):
  - política pura, driver, faixa, estado persistido e E2E;
  - separar política pura (`domain/reminders`) de driver e faixa.

**G5. Referências para a frente e esquema exportado reaberto depois do marco M2.**
- **D-49 (remover tipo):**
  - T-015 exige reatribuir "cópias congeladas" das semanas (`weeks`, só em T-024) e T-029 exige o erro do limite de 30 itens do destino (subrotina, só em T-038).
  - Mover esses critérios para T-024 e T-038, ou fazer T-015 só tratar fixos e atividades.
- **Configurações no formato exportado:**
  - T-041 fecha `schemaVersion 1`, mas T-055 e T-056 declaram que as escolhas "entram na exportação", ou seja, alteram exportador, validador e fixtures depois do ponto de corte seguro (M2).
  - O store `kv/settings` e o repositório de configurações não têm tarefa antes de T-046 (que usa `exportReminderDays`).
  - Correção: definir `settings` completo (com `reminders[]`) em T-012 ou T-041, e deixar T-055 e T-056 só usarem.

**G6. Verificação em aparelho e em HTTPS real chega tarde demais.**
- V1 e V2 (iPhone: armazenamento separado e baixar/escolher/compartilhar/copiar texto) são "requisito bloqueante" da arquitetura. Ela afirma que o desenho de exportar e importar depende do resultado, mas só são feitas em T-066, depois de F8.
- V3 exige 7 dias sem abrir o app: o relógio de espera começa só depois de T-063.
- V8 e V9 (atualização e Pages) afetam T-047 e T-048.
- O próprio plano admite adiantar F9a para depois de F5. Recomendo fazer isso:
  - T-062 a T-067 passam a depender de T-050 (ou de T-048), não de T-061;
  - o primeiro ensaio usa o pacote de F5;
  - T-068 e T-069 seguem depois de T-061.
- Efeito: se V2 falhar, T-043 e T-046 são corrigidas antes de F6 a F8, e não depois de 50 tarefas.

**G7. Camada `app` (store, desfazer, `editing`) sem tarefa e desfazer feito por retrofit.**
- A arquitetura diz "uma ação = um passo de desfazer" e define `app/store.ts` e `undo.ts`. Nenhuma tarefa cria `store.ts`.
- O desfazer só chega em T-057 (Should, F8), depois de T-020, T-024, T-028, T-031, T-035 e T-036 já terem gravado casos de uso sem esse formato.
- A marca `editing` da store é exigida por NFR-19 (T-053) e não aparece em nenhuma tarefa anterior.
- Correção: um passo pequeno, junto de T-020 ou T-025, com a forma do caso de uso (execução, inverso, contagem de ajuste) e o `store.ts`. T-057 só liga a interface e a pilha.

## Problemas menores

- **M1.** T-015 (cinco tipos iniciais com `colorId` e `iconId`) não depende de T-004, que cria o catálogo de cores e ícones.
- **M2.** T-012 (persistência) não depende de T-013 (tipos do domínio). A camada `persistence` usa tipos do `domain`. O ID não segue a ordem das camadas, embora o plano diga que segue. Dependência a acrescentar: T-013 → T-012. Hoje T-012 precisa ser feita contra tipos que ainda não existem.
- **M3.** T-003 só é exigida por T-043 e T-045, mas a spec das telas 02, 15 e 16, o rótulo da voz e a tela de recuperação alimentam T-050 (tela 02), T-055 (tela 15), T-051 (voz) e T-049 (recuperação). Acrescentar T-003 a essas.
- **M4.**
  - T-007 (CI) não depende de T-004, mas a arquitetura lista `check-icons` no `ci.yml`.
  - Há ambiguidade de dono entre T-006 (CSP por `<meta>`) e T-047 (`build-precache.mjs` injeta a CSP como primeiro filho do `<head>`). Dizer quem injeta e quando.
- **M5.** Dependências sem motivo técnico:
  - T-051 (voz) depende de T-047 (PWA), mas só precisa de T-026. Isso o amarra à fila de F5 por política.
  - T-036 depende de T-034 "por causa da edição de semanas gravadas", e T-024 já cobre isso.
  - T-017 depende de T-014 (regras), mas o interpretador só pode usar `domain` por tipos.
  - Corrigir ou justificar cada uma.
- **M6.** T-053 exige "tipo ligado", mas a opção de ligar e desligar só nasce em T-055 (Should). O E2E E-09 não fecha em T-053. Definir como o teste liga o tipo antes da tela.
- **M7.** T-056 oferece "início da semana" configurável, mas T-013 fixa a semana na segunda (RN-08) e `weeks` usa a segunda como chave. Confirmar com `business-product` se RF-21 realmente permite mudar; se sim, o calendário de T-013 precisa de parâmetro e a chave de `weeks` precisa de regra.
- **M8.** Itens da arquitetura sem tarefa ou critério explícito:
  - script de varredura de i18n (texto fixo em JSX, seção 12);
  - `storage-keys.ts` e prefixo `rf-`;
  - proteção `window.top !== window.self`;
  - teste do Cache Storage só com arquivos do pré-cache;
  - medição do custo da proposta com fixture de máximo (até ~1,25 milhão de candidatos) e a decisão sobre Web Worker ou poda (R9). T-021 só cita 30 sessões; pôr a medição em T-023 ou T-061.
  - T-013 não cita a aritmética própria de datas (bissextos, soma de dias, dia da semana), que é o módulo "Calendário" e tem teste em tabela.
  - O `interpreter` de `kind: 'task'` (RF-15 por texto) não aparece nas tarefas T-016 a T-018. Confirmar se RF-15 aceita texto; a arquitetura define o tipo no `ParsedItem`.
- **M9.** axe-core (T-059) só entra no fim. Adicionar o axe aos E2E desde T-025, para a acessibilidade não virar passivo concentrado em F8. A tarefa T-059 só consolida e corrige o resto.
- **M10.** `TASK_DEPENDENCIES.md` usa Mermaid. O ADR-0006 da Factory manda usar draw.io em documento novo. Converter para `docs/planning/diagrams/task-dependencies.drawio`.
- **M11.** T-030 entrega uma lista provisória por dia e T-032 entrega a grade depois. É retrabalho conhecido da interface de "Não coube" e ajuste. Avaliar mover a grade (T-032) antes de T-031, ou aceitar o custo e registrá-lo.
- **M12.** T-042 (validador) tem como dono `security-privacy`, mas é código de produção e de testes. Dono sugerido: `engineering`, com `security-privacy` como revisor. Confirmar a regra de agentes da Factory.
- **M13.** A tela 18 ("Meu uso") ou a 19 guarda o resultado de `persist()`? A arquitetura diz tela 18; T-034 cita só a tela 19. Alinhar.
- **M14.**
  - O caminho crítico em `TASK_DEPENDENCIES.md` não mostra o relógio dos 7 dias de V3 (T-066) nem a sequência manual T-008 → T-009 → T-011. Marcar a espera.
  - Os marcos: M2 diz "Fim de F4 (T-032 a T-046)", o que inclui F3 (T-038 a T-040, com um Should). Ajustar o texto ou a lista.

## Tabela de acompanhamento

> IDs nesta tabela referem-se ao backlog **renumerado** (92 tarefas). Resolução feita por `project-delivery`; a mudança de ordem do ensaio (G6) é proposta que a pessoa confirma ao aprovar o plano.

| ID | Estado | Resumo |
|---|---|---|
| G1 | Resolvido | T-014, T-016 e T-017 (e, por transitividade, todo o domínio e o interpretador) dependem do Vitest T-005; caminho crítico passa a começar por T-001, T-002, T-005 |
| G2 | Resolvido | Contadores `kv/usage` em T-018 e marcador em T-034 (Must) separados da tela de estatísticas T-049 (Could); tela 18 base em T-045 (Must) com persist(), espaço para "Reparar" e "Descartar cópia"; textos obrigatórios em T-084 (Must, promovida) separados de T-083 (Should); axe T-085 (Must) separado de T-086 (Should); T-088 e T-085 só dependem de Must; caminho crítico só com Must |
| G3 | Resolvido | T-053 (`backup.ts`, `persistence/exchange`, `replaceAll`) vem antes de T-057 e T-059; decodificadores em T-017 e reutilizados em T-055; T-061 depende de T-044 (single-writer) e T-059 usa T-017 e T-053 |
| G4 | Resolvido | Dividido: ajuste em T-040/T-041/T-042; edição em T-047/T-048; migração em T-059/T-060; PWA em T-063/T-064/T-065; revisão em T-033/T-034; lembretes em T-077/T-078; exportação em T-054/T-055/T-056/T-057; fixtures hostis por categoria em T-056 |
| G5 | Resolvido | D-49 dividido por camada: T-019 (fixos e atividades), T-029 (cópias congeladas) e T-050 (limite de 30); `settings` completo com `reminders[]` e `weekStart` fechado em T-018, antes de T-054; T-080 e T-081 só usam |
| G6 | Resolvido | Ensaio de deploy movido para logo depois de F5 (T-069..T-074; V1 a V3 "não verificado" por falta de iPhone em T-073); segunda rodada curta para voz e avisos em T-089 e T-090; diverge de D-60 e está registrado como proposta em PROJECT_EXECUTION_PLAN |
| G7 | Resolvido | T-016 define a forma do caso de uso (execução, inverso, contagem de ajuste), `app/store.ts` e a marca `editing`; todos os casos de uso posteriores devolvem o inverso; T-082 só liga interface e pilha |
| M1 | Resolvido | T-019 depende de T-004 (catálogo de cores e ícones) |
| M2 | Resolvido | T-017 depende de T-014 (tipos do domínio); ordem das camadas: T-014, T-016, T-017 |
| M3 | Resolvido | T-003 adicionada às dependências de T-058, T-061, T-067, T-068, T-075 e T-080 |
| M4 | Resolvido | T-009 (CI) depende de T-004; a CSP é injetada só pelo script de build de T-007, e T-064 (`build-precache.mjs`) declara não mexer no `<head>` |
| M5 | Resolvido | Voz T-075 só depende de T-003 e T-032 (sem PWA); T-047 não depende mais de T-034 (edição de semana gravada vem de T-029); T-021 não depende de T-015 |
| M6 | Resolvido | T-078 liga o tipo pelo repositório de `settings` de T-018 nos testes, sem depender da tela 15 (T-080, Should) |
| M7 | Resolvido | `weekStart` parametrizado em T-014 e guardado em cada semana gravada; T-081 só vale para semanas ainda não gravadas; regra a confirmar com `business-product` (R-27, DÚVIDAS do plano) |
| M8 | Resolvido | Criadas ou acrescentadas: varredura i18n (T-031), `storage-keys.ts` e prefixo `rf-` (T-017), anti-moldura SEC-05 (T-030), teste do Cache Storage (T-064), medição de desempenho (T-028), aritmética de datas (T-014), `kind: 'task'` do interpretador em T-020 (entrada de tarefa por texto a confirmar) |
| M9 | Resolvido | Helper de axe nos E2E desde o shell (T-030) e critério "axe sem serious nem critical" nas tarefas de tela; T-085 só consolida |
| M10 | Resolvido | `docs/planning/diagrams/task-dependencies.drawio` (XML sem compressão, 92 tarefas e 210 setas); tabela textual mantida em TASK_DEPENDENCIES.md; Mermaid removido |
| M11 | Resolvido | A grade (T-037) passou a vir antes do ajuste (T-041); não há lista provisória |
| M12 | Resolvido | T-055 (validador) tem como agente `engineering` com revisão obrigatória de `security-privacy`; `security-privacy` fica com as fixtures hostis e SEC-14 em T-056 |
| M13 | Resolvido | O resultado de `persist()` é da tela 18 (T-045, com T-044 expondo o dado); a tela 19 mostra só os estados |
| M14 | Resolvido | A espera manual (T-010, T-011, T-013 e o ensaio T-070..T-074) está marcada no caminho crítico; sem iPhone não há relógio de 7 dias; marco M2 reescrito para F2, F3 e F4 com a lista exata de tarefas |
