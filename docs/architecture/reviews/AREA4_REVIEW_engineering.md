# Revisão da Área 4 (arquitetura) — engenharia

> Revisor: `engineering` · 2026-12-20 · Escopo: `ARCHITECTURE.md`, `ADR-0001`, `diagrams/*.drawio`. Lidos como restrição: `AREA_HANDOFF.md` e as decisões confirmadas em `USER_DECISIONS.md`. D-41, D-42 e D-43 estão pendentes (dúvidas da pessoa) e **não** foram tratadas como defeito. PRD, RN e NFR foram consultados só por referência. Nenhum documento foi editado.
> Veredito: a stack é viável e o estilo cumpre a política de simplicidade no nível macro. O núcleo puro é testável. Há 6 problemas graves, todos de especificação incompleta ou inconsistente, e nenhum exige trocar a stack. O que mais pesa é o ciclo de atualização e migração, que é o ponto de maior risco de perda de dados.
> Não rodei código nem consultei fontes externas. Onde digo "conhecido", é conhecimento geral não verificado hoje (hipótese).

## Problemas graves

**G1. O ciclo de atualização do service worker (SW) está especificado só para uma aba e sem pipeline de build.** (ARCH §10, §4)
- Falta definir o que acontece com as outras abas ou janelas abertas quando o SW novo ativa. Elas continuam com o JS antigo, que pode pedir arquivos já apagados pela regra "ativação apaga caches `rf-*` antigos". Elas também mantêm a conexão com o IndexedDB, que bloqueia uma migração.
- É preciso definir o tratamento de `controllerchange` (recarregar ou bloquear todas as abas) e como a aba escritora (RN-75) participa.
- O SW é cache-first sobre o app inteiro. Sem um mecanismo de recuperação (por exemplo, o SW buscar `index.html` na rede quando o `rf-<id>` falhar), um build quebrado publicado prende o aparelho numa versão ruim.
- Também não consta como o `sw.ts` sai do Vite. O SW precisa de URL fixa, sem hash, e de uma lista de pré-cache e um identificador de build injetados depois do empacotamento. Isso fica por conta de `build-precache.mjs`, descrito em uma linha.
- A idade de cache HTTP que o Pages aplica a `sw.js` não está verificada. Ela define o atraso real de detecção de nova versão.
- É a parte mais frágil do "SW próprio" (ADR-0001 F). Ela precisa de um desenho de duas páginas e de um teste E2E com duas versões e duas abas, hoje só mencionado em §14.

**G2. A migração de esquema, como descrita, não é executável nessa ordem.** (ARCH §8, RN-74, NFR-11)
- O passo (1) copia tudo para `rotinafacil-backup` **antes** do `onupgradeneeded`. Mas o `onupgradeneeded` só dispara ao abrir com versão maior. É preciso abrir o banco na versão atual, copiar, fechar e reabrir na nova versão. A sequência não está escrita.
- A cópia vive na mesma origem e no mesmo armazenamento. Ela protege contra bug de migração, mas não contra o apagamento que R1 descreve. Além disso, "apagar tudo" a remove e ela duplica o volume de dados. Isso deve estar dito.
- A cópia e a migração são em bancos diferentes, então não são atômicas entre si. Falta definir o estado se o app morrer entre as duas e como se detecta cópia velha na próxima abertura.
- O `open` pode ficar **bloqueado** (`blocked`) por outra aba aberta na versão antiga. Falta o comportamento visível.
- `fake-indexeddb` (§14) não reproduz bem aborto em upgrade, `blocked` nem várias abas. O teste de "falha injetada" precisa rodar também em navegador real (Playwright), senão NFR-11 fica sem prova.
- Na v1 não há migração real, então o risco é o desenho não ter sido exercitado. Exigir o teste de migração v1→v2 sintética antes de aprovar.

**G3. A mitigação central de R1 depende de comportamento do iPhone que não foi verificado.** (ARCH §8, §9, R1, RN-76)
- A recomendação é instalar o app na Tela de Início. É conhecido (hipótese, não verificado hoje) que o PWA instalado no iOS tem armazenamento separado do Safari. Quem usou o app no Safari e depois o instala começa **vazio**. O texto de onboarding/instalação (tela 02) deve mandar exportar antes de instalar, ou instalar no primeiro uso. Isso não está em ARCH nem em R1.
- Exportar e importar são a única proteção real contra perda (D-10). Não há verificação de que o download por `<a download>` e o `<input type=file>` funcionam no PWA instalado no iPhone. Também não há plano B (Web Share API com arquivos, ou texto copiável).
- Isso tem de entrar no roteiro de aparelho real (§14) como bloqueante antes de dizer que RN-72 e RN-76 estão atendidas. Hoje o roteiro cita só voz, notificação, badge e persistência.

**G4. O algoritmo de proposta diverge da regra confirmada.** (ARCH §7 passos 4 e 5 contra RN-21(4)(b) e RN-27)
- RN-21(4)(b) diz que empate de distância ao dia-alvo vai ao **dia mais cedo**. A chave de ARCH `(fora, distância, início diferente, carga, início, dia)` não tem esse desempate antes de (c) e (d). Os resultados diferem sempre que dois dias empatam em distância e diferem em carga.
- RN-27 manda escolher o índice `s mod m` "em ordem de início". ARCH diz "ordem (dia, início)". Isso muda quem é escolhido.
- O ADR e o handoff vendem "determinismo conforme RN-21/27". Os testes citando o ID da RN passariam sobre a especificação errada.
- Corrigir a chave e a ordenação para refletir o texto de RN-21/27. Se o arquiteto discorda, isso vira proposta de mudança de RN (D-29, ainda "Proposta"), e não divergência silenciosa.

**G5. Publicação sem portão de teste e sem recuperação.** (ARCH §13, D-30)
- `pages.yml` roda em push na `main`: build, upload e `deploy-pages`. Ele não depende de `ci.yml` nem repete os testes.
- D-30 autoriza mesclar PR sem revisão da pessoa, após testes e revisão por outro agente. Logo, qualquer mesclagem vai a produção sem outro portão, para um app cache-first com migração de dados (G1, G2).
- Faltam: `needs`/etapa de testes dentro do `pages.yml`, e o que fazer ao publicar uma versão ruim (reverter o commit e republicar). Falta também deixar claro que a pessoa só recebe a correção por toque. Com G1, isso mostra a necessidade de um mecanismo de recuperação.
- As permissões do workflow e os minutos de Actions já estão como hipótese. Isso é correto, mas o desenho do fluxo é o que precisa mudar.

**G6. O formato de exportação não prova a "ida e volta idêntica" (RN-71, NFR-12).** (ARCH §8 e §9)
- §8 diz que os contadores de ID ficam em `kv/meta`. O exemplo de §9 traz `meta: { lastExportAt }` sem contadores. Sem eles, depois de importar, um novo ID pode repetir o de um item removido. RN-20 usa o ID como ordem de cadastro, então a proposta mudaria.
- RN-71 inclui "carimbos de criação/edição" e os contadores de "Meu uso". O formato não lista campos de entidade. Faltam o esquema de cada store e o formato dos carimbos. Isso conflita com o domínio sem relógio, e a injeção do relógio nos casos de uso deve ser dita.
- "Listas ordenadas por ID": `weeks` usa `weekStart` como chave, sem ID. `subroutine.items` e as configurações por tipo (RN-81, RN-84) não têm ordem definida.
- Limite de 5 MB (hipótese) para importar: no máximo de RN-73 (156 semanas, cópia dos até 60 fixos por semana, 100 sessões por semana) e com JSON legível, o arquivo pode ficar perto de alguns MB. É estimativa não calculada, mas o limite pode rejeitar um backup legítimo. Calcular com a fixture de máximo.
- O validador "próprio" cobre formato, grade, limites e integridade referencial de 9 entidades. Não há fixture de arquivos inválidos listada, só `export-v1.json`.

## Problemas menores

- **M1. Estimativas de código próprio estão subavaliadas e variam entre documentos.** A camada IndexedDB é "~100 linhas" (§3) e "algumas centenas no total" (ADR F), mas inclui transação multi-store, contadores de ID, cópia, migração, `blocked`/`versionchange` e Web Locks. Os módulos próprios somam: SW + atualização, camada IDB, validador, `check-layers`, `build-precache`, `check-size`, varredura de i18n. Isso é dívida declarada, não problema, mas o "sem dependência" precisa mostrar o custo total. Reavaliar `idb` e o plugin de PWA (ADR F Q5) com D-42.
- **M2. Rótulos Fato/Hipótese inconsistentes.** §11 marca "Fato (Chrome, via busca)" para Notification Triggers, mas §18 diz que a página não foi aberta. Isso é hipótese. "Preact (~4 KB)" está sem rótulo em §3 e é hipótese no ADR D. A API de reconhecimento no aparelho (`processLocally`, `available()`, `install()`) é marcada como fato, mas é experimental. O adaptador precisa detectar por recurso e não pode depender dela (D-43 pendente).
- **M3. `ui → app` proíbe `ui → domain`**, mas a UI precisa dos tipos do domínio. Declarar a exceção "somente `import type`" e ajustar o `check-layers`.
- **M4. Duplicidade de responsabilidade em exportação.** `domain/exchange/` e `persistence/exchange/` existem. A tabela diz que validação e migração do formato estão no domínio. Definir quem lê, quem valida e quem grava.
- **M5. Estado de lembretes só em memória** (§5). Ao recarregar dentro do mesmo intervalo, o lembrete dispara de novo, contra "no máximo 1 por intervalo" (RN-82). NFR-19 também exige "nunca durante edição de formulário", e ARCH não trata. Duas abas ou janelas somam o problema. Guardar o último índice disparado no armazenamento ou na sessão.
- **M6. Custo da proposta.** ~125 mil candidatos (conta confere: 40×7×7×64) é por tentativa, mas RN-27 permite até 10 tentativas por "propor de novo". Estimar ×10 antes de afirmar que cabe em 1 s. Mantém-se a saída por Web Worker.
- **M7. Testes.** `setOffline` do Playwright pode não afetar o fetch do SW (conhecido, hipótese): validar o teste com um servidor que realmente cai. WebKit do Playwright não é o Safari do iPhone (já citado).
- **M8. "Domínio nunca usa Date".** Dia da semana e soma de dias sobre `AAAA-MM-DD` exigem aritmética de calendário própria (bissexto, ano, virada). É código a testar com tabela, e não consta como módulo em §5.
- **M9. Contrato do interpretador fraco para TypeScript estrito.** `fields: Record<string, {value: unknown ...}>` desfaz a vantagem declarada do TS (ADR B). Usar união discriminada por `kind`.
- **M10. ADR-0001 agrupa 7 decisões** (estilo, TS, Vite, Preact, testes, código próprio, hospedagem). Mudar uma (D-42) obriga a reabrir o conjunto. Separar ao menos Preact e hospedagem/CI em ADRs próprios.
- **M11. Pipeline.** Fixar ações por SHA e não só "por versão"; padronizar `base` relativo (`./`) em dev e produção para reduzir diferença de ambiente. Precache e `start_url` precisam de URLs com `base` consistente.
- **M12. NFR-06 / RN-74** dizem "troca só por toque **ou ao reabrir**". ARCH §10 diz só por toque. Definir o que "reabrir" faz (o SW em espera ativa quando todas as abas fecham, mas no iPhone o app instalado pode nunca fechar).
- **M13. "Apagar tudo" e importar** precisam fechar a conexão e exigir o papel de escritor. Se outra aba mantém conexão, o `deleteDatabase` fica bloqueado. Definir também o que `lastExportAt` vale depois de importar (uma data antiga dispara o lembrete de exportar logo em seguida).
- **M14. Diagramas.** Estão coerentes com o texto. Mas `context.drawio` mostra "Domínio... validação do arquivo" e nenhum deles representa o fluxo de atualização e migração (G1, G2), que é o ponto de maior risco. Acrescentar um terceiro diagrama de sequência.

## Verificado e sem objeção
- Estilo e camadas: viáveis; relógio e semente injetados tornam `domain`, `interpreter` e `propose` testáveis sem navegador.
- Rotulagem honesta da limitação de lembretes (sem push) e da voz, coerente com RN-70, RN-82 e D-38. D-41 e D-43 estão marcadas como pendentes onde são usadas.
- RN-29 inexistente está anotada em §7.
- Política de simplicidade: as 8 perguntas existem para cada item. Preact está declarado como escolha sem protótipo e com alternativa registrada (D-42).

## Tabela de resolução (2026-12-20, `software-architecture`)

Documentos corrigidos: `ARCHITECTURE.md`, `adr/ADR-0001..0004`, `diagrams/*.drawio`. D-41, D-42 e D-43 agora confirmadas. Nada foi executado nem testado em aparelho.

| ID | Estado | Resolução |
|---|---|---|
| G1 | Resolvido | ARCH §10 e ADR-0004: `sw.js` de nome fixo com pré-cache e id do build injetados por `build-precache.mjs`; `updateViaCache: 'none'` (Fato MDN); `controllerchange` seguro em todas as abas (aba com edição não recarrega); `recover.ts` recupera build que não inicia; E2E com duas versões e duas abas; cache HTTP do Pages segue hipótese. Diagrama novo `update-migration.drawio` |
| G2 | Resolvido | ARCH §8: sequência abrir sem versão, copiar (sempre refeita), fechar, reabrir com versão nova; `blocked` visível; estados se morrer no meio; cópia não protege contra apagamento; teste v1→v2 sintético em Chromium real exigido antes de aprovar |
| G3 | Resolvido | ARCH §8, §17 (R1, R16), §19: armazenamento do PWA instalado no iPhone tratado como hipótese; instalar antes de cadastrar e exportar antes de instalar (texto da tela 02 pedido à Área 3); plano B de arquivo; V1 a V3 pendentes de aparelho, nada afirmado |
| G4 | Resolvido | ARCH §7: chave `(a, distância, dia, c, d, e, f)` e `s mod m` em ordem de início conforme RN-21/27; consequência registrada em D-44 (pendente); testes citam o texto |
| G5 | Resolvido | ARCH §13 e ADR-0003: `pages.yml` com job `build` (todos os testes e E2E) antes do `deploy`, permissões mínimas, proteção da `main`, plano de reversão e recuperação |
| G6 | Resolvido | ARCH §8 e §9: esquema por store, carimbos em segundos UTC, `meta.counters` no arquivo, ordenação definida, `lastExportAt` fora do arquivo, serialização canônica, limite 25 MB (hipótese) a recalcular com `export-max.json`, fixtures hostis, teste de ida e volta byte a byte. D-45 pendente |
| M1 | Resolvido | ARCH §3: custo revisado (1.200 a 1.800 linhas mais testes), módulos listados, gatilho de reavaliação de `idb`/plugin PWA; ADR-0001 E |
| M2 | Resolvido | ARCH §3, §11: Notification Triggers e Preact marcados como hipótese; API de voz local detectada por recurso (Fato MDN: "Limited availability") |
| M3 | Resolvido | ARCH §2: exceção `import type` de `ui` para `domain`; `check-layers` distingue |
| M4 | Resolvido | ARCH §2: `domain/exchange` puro (validar, canonicalizar, migrar), `persistence/exchange` lê e substitui, `platform` entrega o arquivo, `app` orquestra |
| M5 | Resolvido | ARCH §11: `reminderState` persistido em `kv/device`, só a aba escritora avisa; marca `editing` bloqueia a faixa (NFR-19) |
| M6 | Resolvido | ARCH §7: pior caso ~1,25 milhão de candidatos (10 tentativas), hipótese de 1 s não medida; Worker ou poda com teste de equivalência |
| M7 | Resolvido | ARCH §10, §14: teste offline com servidor que cai; WebKit só indicador |
| M8 | Resolvido | ARCH §5: módulo `calendar` com teste em tabela; domínio sem `Date` |
| M9 | Resolvido | ARCH §6: `ParsedItem` como união discriminada por `kind` |
| M10 | Resolvido | Criados ADR-0002 (Preact) e ADR-0003 (hospedagem/CI/supply chain) e ADR-0004 (atualização e migração); ADR-0001 reduzido |
| M11 | Resolvido | ARCH §10, §13: `base: './'` em dev e produção; ações por SHA; E2E sob subcaminho |
| M12 | Resolvido | ARCH §10: "ao reabrir" = ativação quando todas as abas fecham; no iPhone instalado, só por toque. Sem mudança em RN-74/NFR-06 |
| M13 | Resolvido | ARCH §8, §9: apagar e importar só pela escritora, fechando conexões; `lastExportAt` = agora após importar (proposta, D-45 pendente) |
| M14 | Resolvido | `update-migration.drawio` (atualização, migração, apagar tudo); `context.drawio` e `data-flow.drawio` atualizados |
