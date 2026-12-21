# Backlog de tarefas — RotinaFácil

> Departamento: `project-delivery` · Criado em 2026-12-21 · Gate aprovado: João em 2026-12-21
> O `/saas-status` lê a tabela abaixo. Uma tarefa por linha; ID no formato `T-001`.
> Status válidos: Pendente · Em andamento · Em revisão · Bloqueada · Concluída.
> Prioridade: MoSCoW (Must, Should, Could), herdada dos RF do PRD e dos portões de `TEST_STRATEGY.md`. Estimativa: P, M, G = **hipótese** relativa, nunca medida (uma tarefa = um PR revisável, cerca de uma sessão de trabalho do agente).
> Regras de todas as tarefas: testes entram **na própria tarefa** (não há tarefa de "testes" no fim); só documentação até T-001; dependência nova de npm só com "sim" da pessoa (D-42 lista as permitidas); ação restrita no GitHub só com "sim" na hora; a Factory **não executa deploy**: as tarefas marcadas "[Pessoa]" são manuais ou aprovadas pela pessoa, e `/saas-deploy check` só prepara.
> Legenda do título: "[Pessoa]" = a execução é da pessoa (ou depende de um "sim" na hora); o agente prepara o roteiro e registra o resultado.

| ID | Título | Épico/Feature | Departamento | Agente | Prioridade | Estimativa | Dependências | Critérios de aceite | Status |
|---|---|---|---|---|---|---|---|---|---|
| T-001 | Esqueleto do projeto: Vite, Preact e TypeScript, camadas e scripts vazios, sem funcionalidade | F0 / E0.1 Esqueleto e verificações / Projeto base | Engenharia | engineering | Must | M | — | `npm ci --ignore-scripts`, `npm run build` e `npm run typecheck` passam; pastas de ARCHITECTURE seção 4 existem (`src/domain`, `interpreter`, `persistence`, `platform`, `app`, `pwa`, `ui`); `.gitignore` e `.npmrc` conforme seção 4; nenhuma tela nem regra de negócio; só dependências de D-42, cada uma com "sim"; nada de segredo (SEC-24..27) | Pendente |
| T-002 | Verificações estáticas `check-layers` e `check-sinks` e comando `check:static` | F0 / E0.1 / Verificações | Engenharia | engineering | Must | M | T-001 | `ui` só com `import type` do domínio (falha se importar valor); `check-sinks` falha com `innerHTML`, `eval`, `href`/`src` montados de dado (SEC-01..05); cada regra tem fixture de violação que o script reprova e fixture limpa que ele aprova; `npm run check:static` verde no esqueleto | Pendente |
| T-003 | Alinhar textos e mockups de UX pendentes das Áreas 4 a 6 (telas 02, 15, 16, 24, recuperação, voz) | F0 / E0.1 / Documentação de UX | UX/UI | ux-ui-design | Must | P | — | Tela 02 diz "instale antes de cadastrar; exporte antes de instalar"; tela 24 declara que não revoga permissões nem apaga arquivos baixados e traz "Descartar cópia" (D-50, SEC-29, SEC-34); tela 16 e recuperação avisam texto claro (SEC-35); rótulo cauteloso da voz (SEC-16); tela 15 com opção de texto dos avisos (D-47); só mockups e spec, sem código | Pendente |
| T-004 | Ícones: SVG Font Awesome Free embutidos, atribuição CC BY 4.0 e `check-icons` | F0 / E0.1 / Ícones e paleta | Engenharia | engineering | Must | P | T-001 | `check-icons` falha com ícone fora da lista aprovada, sem licença ou carregado de CDN (D-40, SEC-19); paleta fechada de `colorId`/`iconId` com combinações de contraste registradas (D-34); teste cobre ícone válido e inválido | Pendente |
| T-005 | Vitest, `test-commands.json` com comandos reais e `check:trace` (rastreabilidade RN para teste) | F0 / E0.1 / Portões de teste | QA e Testes | qa-testing | Must | M | T-001, T-002 | `npm run test:unit` roda um teste de exemplo verde; `docs/quality/test-commands.json` lista só comandos que existem e rodam; `npm run check:trace` falha quando uma RN confirmada não tem teste que cita o ID e passa com fixture completa (G6, D-56); Vitest adicionado com "sim" | Pendente |
| T-006 | Script de build com CSP por `<meta>`, Playwright de fumaça, `check-size` e `vite preview` | F0 / E0.1 / Build e CSP | Engenharia | engineering | Must | M | T-001, T-002 | `npm run build` gera pacote estático com `base: './'`; CSP completa por `<meta>` sem `style` inline (SEC-01..05); E2E de fumaça a 360 px abre a página sem `securitypolicyviolation` e sem requisição de outra origem; `check-size` registra o tamanho comprimido sem bloquear (G9); Playwright adicionado com "sim" | Pendente |
| T-007 | CI descrito em ADR-0003: `ci.yml` e `dependabot.yml` (arquivos, sem ligar nada no GitHub) | F0 / E0.2 Remoto sob controle / CI | DevOps e Plataforma | devops-platform | Must | M | T-005, T-006 | `ci.yml` roda install com `--ignore-scripts`, tipos, unitários, `check:static`, audit alto/crítico, build e E2E; `permissions: contents: read`; ações fixadas por SHA conferido na hora (SEC-18..23); sem segredos (`secrets: []`); `actionlint` ou leitura revisada sem erro; Dependabot descrito como hipótese de gratuidade; a marcação do job como verificação obrigatória da `main` fica registrada como passo com "sim" na hora | Pendente |
| T-008 | [Pessoa] Varredura de segredos e de dados pessoais no histórico atual do remoto e nos commits locais | F0 / E0.2 / Segredos (R-09) | Segurança e Privacidade | security-privacy | Must | P | — | Varredura local do histórico e do índice sem achados, ou achados tratados; e-mail e nome dos commits conferidos (SEC-24..27, D-51); resultado registrado em `docs/security/` sem imprimir segredo; feita antes de **todo** push de código | Pendente |
| T-009 | [Pessoa] Proteger a `main` (inclusive administradores), ligar secret scanning e fixar permissões de Actions | F0 / E0.2 / Remoto sob controle | DevOps e Plataforma | devops-platform | Must | P | T-008 | Com "sim" na hora e ação, alvo, riscos e rollback registrados: `main` exige PR e vale para administradores, secret scanning ligado, `GITHUB_TOKEN` somente leitura por padrão (SEC-22, SEC-25, D-30); estado conferido por leitura da configuração e anotado; sem o "sim", o desenvolvimento segue em branches locais sem merge no remoto (R-16) | Pendente |
| T-010 | Página mínima sem dados e roteiro do teste de viabilidade do Pages (F0-V) | F0 / E0.2 / Teste F0-V | DevOps e Plataforma | devops-platform | Must | P | T-006, T-007, T-009 | Página estática mínima, sem JavaScript de terceiros e sem dados, construída pelo script de build; roteiro lista passo a passo, riscos, rollback e como retirar; checklist de `/saas-deploy check` preenchido sem executar deploy (R-01, R-23) | Pendente |
| T-011 | [Pessoa] Executar o teste F0-V: publicar a página mínima no Pages, conferir HTTPS e retirar | F0 / E0.2 / Teste F0-V | DevOps e Plataforma | devops-platform | Must | P | T-009, T-010 | Com "sim" na hora: Pages serve `https://joaorodriguesz.github.io/rotina-facil/` em HTTPS, ou o fallback só local fica registrado; página retirada ao fim; resultado em `docs/infrastructure/` revisando D-07, D-30 e R-01 (fato ou "não serve") | Pendente |
| T-012 | Camada de dados mínima: `db.ts` IndexedDB, `Result`/`DataError`, contadores de ID e relógio injetável | F0 / E0.3 Dados mínimos / Persistência | Engenharia | engineering | Must | M | T-001, T-005 | Abre o banco `rf-rotinafacil` com os stores de DATA_MODEL; uma transação por caso de uso; IDs inteiros crescentes com contador persistido; `platform/clock.ts` injetável; testes com `fake-indexeddb` (adicionado com "sim") cobrem criar, ler e transação revertida em erro (RN-75, I-01..I-11) | Pendente |
| T-013 | Modelo de domínio, calendário (semana na segunda, 24 h, grade de 15 min) e `limits.ts` | F1 / E1.1 Domínio e dados / Modelo | Engenharia | engineering | Must | M | T-001 | Tipos do domínio puro conforme DATA_MODEL; arredondamento para 15 min com aviso e rejeição fora da grade (RN-01, RN-02); semana começa na segunda (RN-08); limites de RN-73 e D-48 em `limits.ts` com testes de limite e de limite mais um | Pendente |
| T-014 | Regras de itens: sobreposição, união de fixos, lacunas livres e par noturno | F1 / E1.1 / Regras | Engenharia | engineering | Must | M | T-013 | Sessão sobre fixo proibida; fixo sobre fixo com aviso; lacunas calculadas sobre a união dos fixos (RN-03..05, RN-09, RF-07); fixo que cruza meia-noite vira par de dois blocos (RN-66, RF-03e); testes de tabela para cada regra | Pendente |
| T-015 | Tipos de rotina: domínio e persistência (iniciais, criar, renomear, remover e reatribuir) | F1 / E1.1 / Tipos | Engenharia | engineering | Must | M | T-012, T-013 | Cinco tipos iniciais e exatamente um padrão "Outros" não removível; máximo de 10 tipos (RN-40..42, D-19); remover tipo em uso exige destino e reatribui também cópias congeladas (D-49); janelas padrão editáveis (RN-12, RN-13, RN-43); nome até 30 caracteres (D-48); testes unitários | Pendente |
| T-016 | Interpretador: interface trocável, vocabulário pt-BR e leitura de dias e horas | F1 / E1.2 Interpretador / Base | Engenharia | engineering | Must | M | T-013 | Interface `Interpreter` com retorno por campo (valor, aviso, trecho de origem) e "Não entendi"; horas pela tabela de RN-34 ("meio-dia", "e meia", "às 6" pergunta período); dias nomeados, abreviados, intervalos e listas (RF-03); fora do vocabulário nunca chuta (RN-30, RN-31, D-22, D-26); testes de tabela | Pendente |
| T-017 | Interpretador de compromissos fixos recorrentes (RF-03) | F1 / E1.2 / Fixos | Engenharia | engineering | Must | M | T-016, T-014 | As sete frases (a) a (g) de RF-03 devolvem exatamente os campos do PRD (5 fixos seg a sex; par noturno; perguntas de período e duração); aviso de arredondamento "ajustei de 9h07 para 09:00" (RN-02); nenhuma rede (RN-30); cada frase vira teste citando RF-03 e RN-34 | Pendente |
| T-018 | Interpretador de atividades a encaixar (RF-04) | F1 / E1.2 / Atividades | Engenharia | engineering | Must | M | T-016 | "Academia 1h, 3 vezes por semana, de manhã" devolve Treino, 60 min, 3 sessões, janela como preferência; "Estudar 2h por semana" vira 2 sessões de 60 min (D-23, RN-14); "só à noite" vira restrição (RN-13); "Estudar 15h por semana" pergunta (RN-14); prioridade por RN-15; um teste por exemplo do PRD | Pendente |
| T-019 | Corpus pt-BR de 60+ frases, medição por corpus e fixtures públicas fictícias | F1 / E1.2 / Corpus | QA e Testes | qa-testing | Must | M | T-017, T-018 | `tests/fixtures/interpreter-corpus.pt-BR.json` com 60 ou mais frases fictícias (nenhuma frase real da pessoa no Git); teste do corpus 100% verde e gate G3; relatório por categoria (RN-35, D-26); H3 com frases reais fica fora do Git | Pendente |
| T-020 | Repositórios de fixos e atividades e caso de uso "confirmar revisão" atômico | F1 / E1.1 / Persistência | Engenharia | engineering | Must | M | T-012, T-014, T-015 | Confirmar N itens grava tudo ou nada em uma transação (RN-75, RF-05); limites de RN-73 recusam o 61º fixo e a 41ª atividade; nada é gravado antes de "Confirmar"; teste de falha no meio não deixa gravação parcial; atividades e fixos lidos de volta idênticos | Pendente |
| T-021 | Proposta de horários: núcleo guloso determinístico (domain/proposal) | F1 / E1.3 Proposta de semana / Algoritmo | Engenharia | engineering | Must | G | T-014 | Mesmas entradas e mesma semente dão a mesma proposta (RF-08, RN-21); oráculo do PRD (Trabalho seg a sex 09-18, "Academia 1h 3 vezes à noite" resulta em seg, qua e sex 18:00-19:00); nenhuma sessão fora do dia ativo, sobre fixo ou sobre outra sessão; desempate fixo conforme D-44; relógio e semente injetáveis; cenário de 30 sessões roda em teste | Pendente |
| T-022 | "Não coube": motivos, parcial "2 de 3" e até 3 sugestões | F1 / E1.3 / Explicação | Engenharia | engineering | Must | M | T-021 | Cada sessão tem motivo de uma linha (RN-24); o que não cabe vai a "Não coube" com motivo, parcial e até 3 sugestões (reduzir duração, ampliar janela, reduzir frequência; RF-09, RN-22, RN-23); nunca remove fixo nem descarta em silêncio; testes de tabela por motivo | Pendente |
| T-023 | Travadas, "propor de novo" por semente e contagem de ajustes (RN-28) | F1 / E1.3 / Ajuste | Engenharia | engineering | Must | M | T-022 | Travada não se move (RN-25); nova semente recalcula só as não travadas e dá disposição diferente quando existir, senão "única disposição possível" (RN-27, RF-11); contagem de ajustes por operação conforme D-25 (mover, duração, remover e adicionar = 1; travar, montar, propor = 0); testes de cada operação | Pendente |
| T-024 | Casos de uso da semana: gravar semana com cópia dos fixos, aceitar e congelar | F1 / E1.3 / Casos de uso | Engenharia | engineering | Must | M | T-020, T-023 | Semana gravada ao ter proposta, edição ou aceitação (RN-65, D-28); aceitar guarda a data e congela o contador de ajustes (RN-26, RF-11); semanas passadas congeladas; limite de 156 semanas (RN-73); testes com `fake-indexeddb` de gravar, reabrir e aceitar | Pendente |
| T-025 | Shell da interface: navegação inferior, i18n pt-BR, estilos e componentes base | F1 / E1.4 Telas de cadastro e proposta / Shell | Engenharia | engineering | Must | M | T-004, T-006 | Barra Semana, Dia, "+ Adicionar", Tarefas e Mais (D-33); coluna única até 430 px, alvos de 44 px (RF-13, RF-14); todo texto em `i18n/pt-BR.ts`; sem tema escuro (D-37); E2E a 360 px sem rolagem horizontal; `check:static` verde | Pendente |
| T-026 | Tela de entrada de texto (03) e pergunta de campo faltante (05) | F1 / E1.4 / Entrada | Engenharia | engineering | Must | M | T-016, T-025 | Campo aceita 1 a 2000 caracteres e até 50 itens, com mensagem clara fora disso (RF-01, RN-73); texto vai ao interpretador sem rede (modo avião no E2E); horário ambíguo mostra a pergunta e segue com a resposta (RN-34, E-02); texto da pessoa nunca entra por `innerHTML` (SEC-01) | Pendente |
| T-027 | Tela de revisão (06), "Não entendi" e marcador local "entendida / não entendida" | F1 / E1.4 / Revisão | Engenharia | engineering | Must | G | T-017, T-018, T-019, T-020, T-026 | Cartão por item com trecho de origem e avisos de arredondamento; editar, descartar e confirmar; nada gravado antes de "Confirmar" (RF-05); "Não entendi" leva ao cadastro manual (RF-06); contadores locais e marcador automático sem perguntar (RF-23 parte 1, D-36, RN-35); E2E E-01 e E-02 | Pendente |
| T-028 | Cadastro e edição manual por formulário (12) de fixos e atividades | F1 / E1.4 / Formulário | Engenharia | engineering | Must | M | T-020, T-025 | Seletores só com múltiplos de 15 min; erro por campo para início maior ou igual ao fim e duração fora de 15 min a 8 h; fim 24:00 aceito; fixo sobreposto avisa (RF-06, RN-05, RN-10, RN-11); mesmos campos do interpretador; E2E de criar por formulário | Pendente |
| T-029 | Tela Tipos (14): cor, ícone, janelas, criar, renomear e remover com destino | F1 / E1.4 / Tipos | Engenharia | engineering | Must | M | T-015, T-025 | Filtra a visão por tipo; cria até 10 tipos; renomeia; remove em uso exigindo destino (RF-12, RN-40..43); cor sempre com ícone e nome (D-34); texto de erro do limite de 30 itens do destino quando houver subrotina (D-49); E2E E-07 | Pendente |
| T-030 | "Montar semana": resultado em lista simples por dia e tela "Não coube" (09) | F1 / E1.4 / Proposta | Engenharia | engineering | Must | G | T-024, T-025, T-027 | Botão monta a semana e mostra sessões por dia com motivo (RF-08, RF-09); "2 de 3 couberam" e sugestões visíveis; resultado reproduzível; **provisório**: a grade visual vem em T-032; E2E parte de E-03 até "Não coube" | Pendente |
| T-031 | Ajustar por toque (10), travar, "propor de novo" e "aceitar semana" | F1 / E1.4 / Ajuste | Engenharia | engineering | Must | G | T-030 | Mover por dia e horário, duração em passos de 15 min, remover, adicionar e travar, com validação de sobreposição e confirmações (RF-10, RN-04..07); "propor de novo" e "aceitar" (RF-11); toda ação tem alternativa por toque e teclado; E2E E-03 completo; marco M1 | Pendente |
| T-032 | Visão da semana (07): grade de 7 dias a 360 px | F2 / E2.1 Semana e dia / Semana | Engenharia | engineering | Must | G | T-031 | Grade sem rolagem horizontal, coluna de dia com pelo menos 44 px, texto de bloco de pelo menos 12 px, blocos pequenos só com ícone e toque abre detalhes (RF-13, RN-33); fixo sólido, sessão tracejada, trava e conflito com ícone; hoje destacado e navegação entre semanas; E2E a 360 px | Pendente |
| T-033 | Visão do dia (08): linha do tempo, hora atual e "Adicionar aqui" | F2 / E2.1 / Dia | Engenharia | engineering | Must | M | T-031 | Linha do tempo com fixos, sessões e lacunas; hora atual marcada quando hoje (relógio simulado); dia anterior, seguinte e atalho para hoje; toque na lacuna oferece "Adicionar aqui" (RF-14, E-04); alvos de 44 px | Pendente |
| T-034 | Persistência robusta (RF-18): aba única, armazenamento cheio, `persist()` e tela de estados (19) | F2 / E2.2 Tarefas, edição e uso / Persistência | Engenharia | engineering | Must | M | T-012, T-024 | Segunda aba abre somente leitura com aviso (single-writer, RN-75); erro de cota avisa e oferece exportar sem apagar em silêncio; `persist()` pedido e resultado mostrado (RF-18, RN-76); dados sobrevivem a fechar e reabrir (E-08 parte); estados vazio, carregando, erro e sucesso na tela 19 | Pendente |
| T-035 | Tarefas do dia (13): criar, concluir, reordenar, pendentes e limpeza de 90 dias | F2 / E2.2 / Tarefas | Engenharia | engineering | Must | M | T-012, T-014, T-025 | Título até 80 caracteres; horário opcional só em lacuna livre de fixos; reordenar por subir e descer funciona offline; pendentes aparecem em "Pendentes" com "mover para hoje" e "descartar"; concluídas com mais de 90 dias removidas só após aviso de 7 dias, com relógio simulado (RF-15, RN-50..54, RN-61); E2E E-05 | Pendente |
| T-036 | Editar e remover itens (11): "só esta ocorrência" e "todas", par noturno e "precisa reajustar" | F2 / E2.2 / Edição | Engenharia | engineering | Must | G | T-031, T-034 | Remover item recorrente pergunta "só esta ocorrência" (semana exibida; a seguinte o mostra de novo) ou "todas" (atual e futuras; passadas intactas); confirmação exceto tarefa; editar par noturno edita os dois; fixo que passa a sobrepor sessão marca "precisa reajustar" sem sumir (RF-16, RN-60..66); E2E E-11 sem o desfazer | Pendente |
| T-037 | "Meu uso" (18): semanas aceitas, ajustes por semana e taxa H3 com amostra | F2 / E2.2 / Medição local | Engenharia | engineering | Could | M | T-024, T-025, T-027 | Mostra semanas aceitas, ajustes na aceitação, proporção de semanas dentro da meta e taxa H3 com tamanho da amostra (RF-23 parte 2, RN-26, RN-28, RN-35); janela deslizante de 3 de 4 semanas (D-25); nenhum dado sai do aparelho (RN-70); teste com relógio simulado | Pendente |
| T-038 | Subrotina: domínio e persistência (store `subroutine_items`, limite de 30, estado feito) | F3 / E3.1 Subrotinas / Dados | Engenharia | engineering | Must | M | T-012, T-015 | Adicionar, marcar, desmarcar, editar, remover e reordenar; item vazio ou de 81 caracteres dá erro por campo; o 31º item do tipo é recusado (RF-25, RN-77); estado e ordem sobrevivem a virar a semana (RN-78); sem duração nem cronômetro (RN-83); testes unitários e de persistência | Pendente |
| T-039 | Subrotina na interface (21): cartão do tipo no Dia, Tipos e atalho em Tarefas | F3 / E3.1 / Telas | Engenharia | engineering | Must | M | T-029, T-033, T-035, T-038 | Abre por três caminhos (D-39); lista de checagem com modo "Editar" para reordenar e apagar (subir e descer e arrastar opcional); funciona offline; alvos de 44 px; E2E parte de E-09 (criar, marcar, desmarcar, 31º item recusado) | Pendente |
| T-040 | Criar itens da subrotina por texto (22) passando pela revisão | F3 / E3.1 / Entrada por texto | Engenharia | engineering | Should | M | T-019, T-027, T-038 | "dentro de Trabalho: fazer tarefa X, falar com fulano, mandar email para xpo" gera 3 itens no tipo Trabalho em ordem, mostrados na revisão antes de gravar; frase sem tipo pergunta o tipo; trecho não entendido vai a "Não entendi" (RF-26, RN-79, RN-34); 5 frases novas no corpus (RN-35) com 100% | Pendente |
| T-041 | Exportação canônica JSON `schemaVersion` 1 com contadores e ida e volta idêntica | F4 / E4.1 Exportar e importar / Exportação | Engenharia | engineering | Must | G | T-024, T-035, T-037, T-038 | Arquivo inclui tipos, fixos, atividades, semanas, tarefas, subrotinas, configurações e contadores de uso, e não inclui `lastExportAt` nem `device` (D-45); exportar, importar e exportar de novo dá o mesmo conteúdo lógico (RN-71, RF-19); fixtures `export-v1.json` e `export-max.json` fictícias | Pendente |
| T-042 | Validador de importação por lista de permissão, tudo-ou-nada, e fixtures hostis | F4 / E4.1 / Validação | Segurança e Privacidade | security-privacy | Must | G | T-041 | Valida versão, migração e esquema nessa ordem; limite de 25 MB (D-48); rejeita campo desconhecido, tipo errado, contador incoerente, `__proto__` e texto gigante (SEC-08..11); sobreposição nunca rejeita a importação (RN-62, RN-05); arquivo inválido não altera nada; fixtures em `tests/fixtures/hostile/` | Pendente |
| T-043 | Tela exportar/importar (16): baixar, compartilhar, copiar texto, resumo e substituir tudo | F4 / E4.1 / Telas | Engenharia | engineering | Must | M | T-003, T-025, T-041, T-042 | Aviso de arquivo em texto claro antes de exportar, compartilhar ou copiar (SEC-35, R-20); resumo por tipo antes de substituir; arquivo inválido mostra o erro e nada muda; E2E E-06 (exportar, apagar em 2 abas, importar, conteúdo igual); sem rede (RN-70) | Pendente |
| T-044 | Migração v1 para v2 com banco de cópia temporária, `blocked` e teste em Chromium real | F4 / E4.2 Migração e apagar / Migração | Engenharia | engineering | Must | G | T-012, T-041 | Abrir sem versão, copiar, fechar, reabrir com versão nova; `blocked` tratado; cópia apagada só após verificação e mantida após falha com "Descartar cópia" (D-50, SEC-11, SEC-34); NEWER_SCHEMA recusa banco mais novo (D-63); teste com `export-v2-synthetic.json` em Chromium real passa por estado | Pendente |
| T-045 | "Apagar todos os meus dados" (24) com `blocked`, falha parcial e verificação | F4 / E4.2 / Apagar | Engenharia | engineering | Must | M | T-003, T-043, T-044 | Confirmação com sugestão de exportar; apaga a cópia primeiro e marca pendência se falhar; aba travada tratada; verificação de que os bancos sumiram (SEC-28, SEC-29, NFR-10, D-32); "Limpar dados do site" como última saída no texto; E2E em duas abas | Pendente |
| T-046 | Lembrete de exportar a cada 2 semanas (17) e aviso de risco no iPhone | F4 / E4.2 / Lembrete | Engenharia | engineering | Must | M | T-012, T-043 | Aviso discreto 14 dias após a última exportação, alterável e adiável (RF-24, RN-72); importar marca a última exportação como agora (D-45); no iPhone o texto explica o apagamento de RN-76 sem afirmar além das hipóteses; teste com relógio simulado de 14 dias | Pendente |
| T-047 | PWA: manifesto, ícones, service worker com pré-cache e abertura offline | F5 / E5.1 PWA e offline / Instalação e offline | Engenharia | engineering | Must | G | T-006, T-045, T-046 | Após o primeiro carregamento o app abre em modo avião, inclusive o interpretador (RF-20); manifesto com `scope` para o subcaminho; `sw.js` fixo e `build-precache.mjs`; instalável em `localhost`; E2E offline cobre RF-01, 03..19, 21..24 (TEST_STRATEGY); SW sem `eval` (SEC-12, SEC-13) | Pendente |
| T-048 | Atualização só por toque, versão exibida e `controllerchange` seguro em várias abas | F5 / E5.1 / Atualização | Engenharia | engineering | Must | M | T-044, T-047 | Versão nova mostra "atualizar" e só troca ao toque sem perder dados (RF-20, RN-74); `updateViaCache: 'none'`; duas abas não gravam com versão antiga; E2E E-08 (atualização v1 para v2 por toque) | Pendente |
| T-049 | `recover.ts` para build que não inicia e "Reparar o app" em Meu uso | F5 / E5.1 / Recuperação | Engenharia | engineering | Must | M | T-037, T-048 | Build que falha ao iniciar leva à recuperação (E-08, SEC-13); "Reparar o app" limpa o cache do app sem apagar dados; recuperação baixa o despejo bruto `rotinafacil-raw` não importável e oferece "Apagar" (SEC-28, SEC-35); testado com build quebrado simulado | Pendente |
| T-050 | Primeira execução, estado vazio, 3 frases de exemplo e convite de instalação (02) | F5 / E5.1 / Primeira execução | Engenharia | engineering | Should | M | T-026, T-048 | Sem dados mostra campo, 3 frases tocáveis e a linha "dados ficam só neste aparelho"; iPhone/Safari não instalado mostra o convite com "instale antes de cadastrar; exporte antes de instalar" (RF-22, RN-70, RN-76); concluir o primeiro cadastro leva à semana (E-01) | Pendente |
| T-051 | Entrada por voz (04): reconhecimento local primeiro, aviso prévio e desabilitar sem rede | F6 / E6.1 Voz / Entrada | Engenharia | engineering | Should | M | T-026, T-047 | Botão de microfone transcreve para o campo de RF-01 e a pessoa edita antes de confirmar; local primeiro, serviço do navegador só após aviso por toque (D-43, RN-70, SEC-15..17); sem suporte, permissão negada ou sem rede o botão fica desabilitado com explicação e a digitação segue completa; testes com a API simulada; áudio nunca gravado | Pendente |
| T-052 | Itens da subrotina por voz (RF-26 por voz) | F6 / E6.1 / Voz na subrotina | Engenharia | engineering | Should | P | T-040, T-051 | Mesma frase de T-040 ditada gera os mesmos 3 itens na revisão; mesmo aviso e mesma desabilitação sem rede; teste com a API simulada (RF-26, RN-79) | Pendente |
| T-053 | Motor de lembretes da subrotina e faixa no topo (23) a cada 30 minutos | F7 / E7.1 Lembretes / Motor | Engenharia | engineering | Must | G | T-033, T-038, T-047 | Com tipo ligado, bloco do tipo cobrindo o horário e ao menos 1 pendente, dispara ao iniciar o bloco e a cada 30 min; bloco Trabalho 09:00-18:00 com 2 pendentes dispara em 09:00, 09:30, 10:00; marcar tudo feito, sair do bloco ou desligar interrompe; sem bloco ativo nada dispara (RF-27, RN-80); relógio simulado; E2E E-09 | Pendente |
| T-054 | Comportamento degradado dos lembretes: ao abrir, badge e contagem no ícone | F7 / E7.1 / Degradado | Engenharia | engineering | Must | M | T-053 | Sem permissão, sem suporte ou app fechado: ao abrir ou voltar ao primeiro plano dentro do bloco mostra o lembrete no topo, no máximo 1 por intervalo (RF-29, RN-82); badge quando existir, senão contagem no ícone do tipo; iPhone não instalado explica que exige instalar; testes de permissão negada e de API ausente | Pendente |
| T-055 | Configurações dos lembretes por tipo (15) e avisos do sistema só por gesto | F7 / E7.1 / Configuração | Engenharia | engineering | Should | M | T-053 | Por tipo: ligar e intervalo 15, 30, 45 ou 60 (valor fora da lista impossível); mudança vale a partir do próximo lembrete e não apaga itens (RF-28, RN-81); "Ativar avisos do sistema" é o único ponto que pede permissão e mostra concedida, negada ou indisponível (D-41); texto genérico na tela de bloqueio, nome do tipo só por opção (D-47); escolhas entram na exportação; E2E E-12 parte | Pendente |
| T-056 | Configurações do dia e da semana (15): dia ativo, intervalo mínimo e início da semana | F8 / E8.1 Polimento e acessibilidade / Configurações | Engenharia | engineering | Should | M | T-055 | Define início e fim do dia ativo, intervalo 0, 15 ou 30 e início da semana; mudar só revalida e itens fora do limite ficam sinalizados sem mover (RF-21, RN-06..08); valores sobrevivem a recarregar e entram na exportação; E2E E-12 completo | Pendente |
| T-057 | Desfazer: aviso de 10 s e histórico de até 20 passos | F8 / E8.1 / Desfazer | Engenharia | engineering | Should | M | T-031, T-036 | Última ação desfeita por 10 s no aviso e até 20 passos na sessão; confirmar revisão de 8 itens e Montar ou Propor valem 1 passo; desfazer ação que contou como ajuste desconta o ajuste; sem refazer (RF-17, RN-28, RN-64); E2E E-11 completo | Pendente |
| T-058 | Boas-vindas (01), crédito Font Awesome e texto de privacidade em Mais e Sobre | F8 / E8.1 / Textos finais | UX/UI | ux-ui-design | Should | P | T-025, T-050 | Crédito CC BY 4.0 no rodapé de Mais (20) e Boas-vindas (01) (D-40); texto de privacidade com voz como exceção, IP no GitHub e arquivo não cifrado (D-52, SEC-33); aviso da voz revisitável em Configurações; textos em `i18n/pt-BR.ts` revisados | Pendente |
| T-059 | Acessibilidade: axe nas 24 telas e contraste reverificado com ferramenta | F8 / E8.1 / Acessibilidade automática | QA e Testes | qa-testing | Must | M | T-049, T-054, T-056, T-057, T-058 | Zero violações `serious` ou `critical` do axe-core (adicionado com "sim") nos percursos das 24 telas (G8, D-56); contraste das combinações da paleta medido por ferramenta e registrado (R-22); E-10 sem `securitypolicyviolation`; violações corrigidas na própria tarefa | Pendente |
| T-060 | [Pessoa] Roteiro TalkBack em Android: executar e registrar, ou declarar "não verificado" | F8 / E8.1 / Acessibilidade manual | QA e Testes | qa-testing | Should | P | T-059 | Roteiro manual cobre as jornadas principais (WCAG 2.2 AA, D-32); resultado por tela registrado; sem aparelho (D-57) fica "não verificado" e a limitação é declarada | Pendente |
| T-061 | Fechamento dos portões G1 a G10, rastreabilidade RN para teste e orçamento de 500 KB | F8 / E8.1 / Portões do MVP candidato | QA e Testes | qa-testing | Must | M | T-052, T-055, T-059, T-060 | `npm run check:trace` verde com toda RN confirmada citada em teste (G6); G1 a G5 e G8 verdes; cobertura de linhas do núcleo medida e registrada (G7, alvo 80%, D-56); tamanho comprimido e tempos medidos e registrados como informativos (G9); WebKit informativo (G10); marco M3 | Pendente |
| T-062 | Preparar o deploy de ensaio: `pages.yml`, versões de teste, dados fictícios e roteiro com retirada | F9a / E9.1 Deploy de ensaio / Preparação | DevOps e Plataforma | devops-platform | Must | M | T-009, T-011, T-061 | `pages.yml` com job `build` (todos os testes e E2E) antes do `deploy`, permissões mínimas, ações por SHA (ADR-0003); build marcado como teste e só com dados fictícios; roteiro com prazo, retirada e passos do ensaio de rollback; `/saas-deploy check` sem pendência; pedido de "sim" com ação, alvo, riscos e rollback redigido (D-62, R-23) | Pendente |
| T-063 | [Pessoa] "Sim" próprio do deploy de ensaio e publicação de duas versões de teste no Pages | F9a / E9.1 / Publicação do ensaio | DevOps e Plataforma | devops-platform | Must | P | T-062 | Registro do "sim" da pessoa com ação, alvo, quem aprovou, data, riscos e rollback (AUTONOMY_AND_APPROVALS); Pages ativado e ambiente `github-pages` restrito à `main` (V9); duas versões de teste no ar, endereço não divulgado; a Factory não executa o deploy | Pendente |
| T-064 | [Pessoa] Ensaio de rollback: revert de uma versão e revert após migração, com tempo medido | F9a / E9.1 / Rollback | DevOps e Plataforma | devops-platform | Must | M | T-063 | Revert da segunda versão volta a primeira ao ar e o tempo é registrado (V9, D-55); caso "revert após migração" executado ou limitação registrada, mostrando NEWER_SCHEMA e a regra "exportar antes, corrigir para a frente" (D-63, R-15); resultado em `docs/infrastructure/` | Pendente |
| T-065 | [Pessoa] Verificações manuais em Android: voz, notificações, atualização e `persist()` (V4 a V8) | F9a / E9.1 / Aparelho Android | QA e Testes | qa-testing | Should | M | T-063 | Roteiro V4 a V8 de TEST_STRATEGY seção 9 executado: voz em pt-BR local, avisos com app aberto, em segundo plano e fechado, badge, `persist()`, atualização por toque e duas janelas; cada item "funciona", "não funciona" ou "não verificado" (D-57); textos de SEC-16 e RN-82 ajustados ao fato | Pendente |
| T-066 | [Pessoa] Verificações manuais no iPhone: armazenamento do PWA, exportar e 7 dias (V1 a V3) | F9a / E9.1 / Aparelho iPhone | QA e Testes | qa-testing | Should | M | T-063 | V1 (dados do Safari aparecem no PWA?), V2 (baixar, escolher, compartilhar e copiar) e V3 (7 dias sem abrir) executados e registrados; sem iPhone ficam "não verificado" e o app mantém a limitação declarada, sem afirmar nada (D-57, R-02, R-03); texto da tela 02 vira fato ou continua hipótese | Pendente |
| T-067 | [Pessoa] Retirar o ensaio e atualizar a documentação com os fatos verificados | F9a / E9.1 / Retirada | DevOps e Plataforma | devops-platform | Must | P | T-064, T-065, T-066 | Pages desativado ou revertido, retirada registrada com data (R-23); `INFRASTRUCTURE_PLAN`, `RISK_REGISTER` e textos do app atualizados com os resultados de V1 a V9 e do rollback; hipóteses viram fato só com evidência; marco M3b | Pendente |
| T-068 | Checklist do primeiro deploy: pré-requisitos bloqueantes, `pages.yml` definitivo e pedido de "sim" | F9b / E9.2 Primeiro deploy / Preparação | DevOps e Plataforma | devops-platform | Must | M | T-067 | Pré-requisitos SEC-01..05, 08..11, 12, 13, 15..17, 18..23, 24..27, 28 e 29 verificados um a um com evidência; `pages.yml` definitivo sem versão de teste; `deploy.json` pronto para `configured: true` só após o script de build existir e o "sim" (D-55); pedido de "sim" próprio redigido (SEC-22, SEC-25) | Pendente |
| T-069 | [Pessoa] Primeiro deploy valendo no Pages, conferência de saúde e registro | F9b / E9.2 / Publicação | DevOps e Plataforma | devops-platform | Must | P | T-068 | "Sim" explícito da pessoa registrado; job `build` verde antes do `deploy`; `/rotina-facil/` responde em HTTPS e o app abre offline após o primeiro carregamento; release que mudar o `schemaVersion` exige exportar antes (D-63); CHANGELOG e documentação sincronizados; marco M4 | Pendente |

## Detalhes

> Definition of Done padrão (todas as tarefas): critérios de aceite verificados com evidência; testes da própria tarefa passando; `npm run check:static` e `npm run typecheck` verdes quando já existirem; revisão por **outro** agente registrada; CHANGELOG atualizado; documentação sincronizada com o que foi feito (regra 13); merge só após testes e revisão (D-30), com a `main` protegida a partir de T-009. As linhas "DoD extra" abaixo só acrescentam.

### T-001 — Esqueleto do projeto
- **Objetivo:** projeto que compila e roda local, sem funcionalidade.
- **Contexto:** F0, primeira tarefa e sequencial. Estrutura da seção 4 de `ARCHITECTURE.md`. Primeiro código do produto: pede o "sim" de cada dependência (Preact, Vite, TypeScript).
- **Riscos:** R-11 (cadeia de suprimentos), R-16 (merge antes da proteção da `main`: o merge no remoto só ocorre depois de T-008 e T-009; sem o "sim", fica em branch local).
- **Referências:** ADR-0001, ADR-0002, ADR-0003, D-42, NFR-15.

### T-002 — `check-layers` e `check-sinks`
- **Objetivo:** tornar as regras de camada e de sinks falhas de build.
- **Contexto:** F0. Paralelizável com T-003 e T-004 depois de T-001; é o primeiro item de G4.
- **Riscos:** regra frouxa demais deixa passar `innerHTML` (SEC-01); lista de exceções deve ser curta e revisada.
- **Referências:** ARCHITECTURE seção sobre sinks, SECURITY_REQUIREMENTS SEC-01..05, TEST_STRATEGY G4.

### T-003 — Alinhar textos de UX pendentes
- **Objetivo:** corrigir mockups e spec antes de implementar as telas afetadas.
- **Contexto:** só documentação; sem dependências; precisa estar pronta antes de T-043 e T-045. Itens vêm de AREA_HANDOFF (Áreas 4, 5 e 6).
- **Riscos:** texto que promete mais do que o verificado (iPhone, voz): manter "hipótese" até V1 a V4.
- **Referências:** UX_UI_SPECIFICATION, SEC-16, SEC-28, SEC-29, SEC-34, SEC-35, D-47, D-50.

### T-004 — Ícones e `check-icons`
- **Objetivo:** ícones sem CDN e com licença verificável.
- **Contexto:** F0; paralelizável. Catálogo `colorId`/`iconId` sai aqui (pendência de DATA_MODEL).
- **Riscos:** licença e atribuição (CC BY 4.0); conferir versão e licença na hora.
- **Referências:** D-34, D-40, SEC-19.

### T-005 — Vitest, `test-commands.json` e `check:trace`
- **Objetivo:** comandos de teste reais registrados e rastreabilidade RN para teste como portão.
- **Contexto:** F0; só entram em `test-commands.json` comandos que existem.
- **Riscos:** `check:trace` cria atrito inicial: começa com a lista de RN confirmadas ainda sem teste marcada como "a cobrir" até T-061, sem esconder lacunas.
- **Referências:** TEST_STRATEGY G1 a G10, D-56.

### T-006 — Build, CSP e Playwright de fumaça
- **Objetivo:** pacote estático servível com CSP por `<meta>` verificada em navegador real.
- **Contexto:** F0; Playwright exige browsers instalados: falha por ambiente é relatada como tal, não como sucesso.
- **Riscos:** R-14 (CSP por `<meta>` ainda não testada), R-22 (ferramentas do ambiente).
- **Referências:** ARCHITECTURE seção 10 e 13, SEC-01..05, ADR-0003.

### T-007 — CI e Dependabot (arquivos)
- **Objetivo:** descrever o CI de ADR-0003 como arquivos revisáveis.
- **Contexto:** F0. Criar o arquivo não liga nada; marcar o job como obrigatório na `main` é passo com "sim" na hora, depois de T-009. Para os SHAs, conferir na fonte oficial no dia.
- **Riscos:** R-11; gratuidade de Actions em repositório público é fato conferido (COST_ESTIMATION), Dependabot segue hipótese.
- **Referências:** ADR-0003, SEC-18..23.

### T-008 — [Pessoa] Varredura de segredos
- **Objetivo:** garantir que o repositório público não tem segredo nem dado pessoal.
- **Contexto:** manual ou com "sim" na hora; é o primeiro item do checklist antes do push; sem dependências, pode rodar já.
- **Riscos:** R-09.
- **Referências:** D-51, SEC-24..27, INFRASTRUCTURE_PLAN (checklist fase 1).
- **DoD extra:** resultado sem imprimir nenhum valor suspeito.

### T-009 — [Pessoa] Proteção da `main` e secret scanning
- **Objetivo:** transformar o portão de qualidade em regra técnica.
- **Contexto:** ação restrita, "sim" na hora, com registro de ação, alvo, quem aprovou, riscos e rollback.
- **Riscos:** R-16; sem o "sim", D-30 vale só como convenção e nada é mesclado no remoto.
- **Referências:** SEC-22, SEC-25, D-30, INFRASTRUCTURE_PLAN.

### T-010 — Página mínima F0-V
- **Objetivo:** preparar o teste mais barato da hipótese R-01.
- **Contexto:** F0; só prepara, a Factory não publica.
- **Riscos:** R-01, R-23 (exposição pública), R-07 (origem compartilhada).
- **Referências:** RISK_ANALYSIS R-01, PRODUCT_ROADMAP F0-V.

### T-011 — [Pessoa] Executar F0-V
- **Objetivo:** saber cedo se o Pages serve esta conta.
- **Contexto:** "sim" na hora; resultado decide fallback local (revisa D-07, D-30, R-01).
- **Riscos:** R-01.
- **Referências:** D-07, D-24, D-62.

### T-012 — Camada de dados mínima
- **Objetivo:** base de persistência que as tarefas de F1 em diante usam.
- **Contexto:** F0; `fake-indexeddb` entra com "sim". Migração e backup ficam em T-044.
- **Riscos:** R-19, R-15; se `db.ts` passar de 500 linhas, reabrir a questão em ADR (ARCHITECTURE seção 3).
- **Referências:** DATA_MODEL, API_CONTRACTS C-1..C-6, RN-75.

### T-013 — Modelo de domínio e calendário
- **Objetivo:** tipos e funções puras de tempo e limites.
- **Contexto:** F1; base de quase tudo; pode rodar em paralelo a T-012.
- **Riscos:** horário local e mudança de horário de verão: tratar com calendário próprio e testar.
- **Referências:** DATA_MODEL, RN-01, RN-02, RN-08, RN-73, D-48.

### T-014 — Regras de itens
- **Objetivo:** regras de sobreposição e lacunas num só lugar.
- **Contexto:** F1; usada pela proposta, pelo cadastro e pelas tarefas.
- **Riscos:** par noturno e semana de borda.
- **Referências:** RN-03..05, RN-09, RN-66.

### T-015 — Tipos de rotina
- **Objetivo:** tipos com regras de remoção e reatribuição.
- **Contexto:** F1; D-49 vale para cópias congeladas das semanas.
- **Riscos:** integridade sem FK no IndexedDB: uma transação por caso de uso.
- **Referências:** RN-40..43, D-19, D-48, D-49.

### T-016 a T-019 — Interpretador e corpus
- **Objetivo:** texto vira itens revisáveis, sem chute.
- **Contexto:** F1; T-017 e T-018 em paralelo; o corpus de T-019 é regressão a 100% (G3). H3 com frases reais fica fora do Git.
- **Riscos:** R-06 (H3 abaixo de 80%).
- **Referências:** RF-03, RF-04, RN-30..35, D-22, D-26.

### T-020 — Repositórios e confirmar revisão
- **Objetivo:** gravar itens confirmados de forma atômica.
- **Contexto:** F1.
- **Riscos:** gravação parcial.
- **Referências:** RN-75, RN-73, DATA_MODEL I-01..I-11.

### T-021 a T-024 — Proposta e semana
- **Objetivo:** proposta determinística, explicada e ajustável.
- **Contexto:** F1; sequenciais entre si (mesmo módulo, risco de conflito); núcleo puro com semente e relógio injetáveis; avaliar Web Worker só se NFR-01/02 falharem.
- **Riscos:** R-13 (desempenho no aparelho de entrada, sem medição), R-17 (guloso).
- **Referências:** RN-20..28, D-15, D-25, D-29, D-44.

### T-025 — Shell da interface
- **Objetivo:** base visual e de navegação das telas.
- **Contexto:** F1; muitos arquivos de UI nascem aqui; evitar tarefas paralelas editando o mesmo `i18n/pt-BR.ts` sem rebase: mesclar uma por vez.
- **Riscos:** R-25 (conflito de código).
- **Referências:** UX_UI_SPECIFICATION, D-33, D-34, D-37.

### T-026 a T-031 — Telas de F1
- **Objetivo:** fluxo ponta a ponta de texto até semana aceita.
- **Contexto:** F1; T-028 e T-029 em paralelo a T-026 e T-027; T-030 e T-031 sequenciais. Marco M1 ao fim de T-031 (a visão em grade só chega em T-032).
- **Riscos:** F1 é a fase de maior esforço relativo (G): se passar do dobro, rever escopo (R-21).
- **Referências:** RF-01, RF-05, RF-06, RF-08..12, RF-23, E-01 a E-03, E-07.

### T-032 a T-037 — F2
- **Objetivo:** ver e operar a agenda.
- **Contexto:** T-032 e T-033 paralelas; T-034 e T-035 paralelas; T-036 depende de T-034 por causa da edição de semanas gravadas; T-037 é Could e pode ser cortada (R-21) sem quebrar dependências de outras (apenas T-041 e T-049 a usam: ver nota em T-041).
- **Riscos:** blocos pequenos a 360 px (45 px por coluna).
- **Referências:** RF-13..16, RF-18, RF-23, E-04, E-05, E-11.
- **Nota de corte:** se T-037 for cortada, remover T-037 das dependências de T-041 e T-049 com nova aprovação de escopo.

### T-038 a T-040 — F3 Subrotinas
- **Objetivo:** checklist por tipo.
- **Contexto:** F3 e F4 podem andar em paralelo depois de F2; a verificação "subrotinas entram na exportação" fecha em T-041.
- **Riscos:** limite de 30 itens e D-49.
- **Referências:** RF-25, RF-26, RN-77..79, RN-83, D-38, D-39.

### T-041 a T-046 — F4 Exportar, importar, migrar e apagar
- **Objetivo:** proteger os dados antes de instalar o PWA (R-02, R-10, R-19, R-20).
- **Contexto:** T-041 antes de T-042 e T-044; T-043, T-044 em paralelo; T-045 e T-046 por último. Marco M2 ao fim: ponto de corte seguro. Fixtures hostis e `export-v2-synthetic.json` são fictícias.
- **Riscos:** R-10, R-15, R-19, R-20.
- **Referências:** RF-19, RF-24, RN-71, RN-72, SEC-08..11, SEC-28, SEC-29, SEC-34, SEC-35, D-45, D-50, D-63.
- **DoD extra (T-044):** teste em Chromium real, não só `fake-indexeddb`.

### T-047 a T-050 — F5 PWA
- **Objetivo:** app instalável e offline com atualização segura.
- **Contexto:** sequenciais entre T-047 e T-048; T-049 e T-050 paralelas depois de T-048. Offline completo só se confirma em HTTPS real no ensaio (T-063).
- **Riscos:** R-01, R-15, R-02.
- **Referências:** RF-20, RF-22, RN-74, SEC-12, SEC-13, ADR-0004.

### T-051 e T-052 — F6 Voz
- **Objetivo:** voz opcional sem custo.
- **Contexto:** F6 e F7 em paralelo; se houver atraso, F7 tem prioridade (tem Must). Só testes automáticos com API simulada; a verificação real é T-065.
- **Riscos:** R-04.
- **Referências:** RF-02, RF-26, D-06, D-43, SEC-15..17.

### T-053 a T-055 — F7 Lembretes
- **Objetivo:** lembretes dentro do app, com degradado honesto.
- **Contexto:** T-054 e T-055 paralelas depois de T-053. T-055 cria a tela 15 e T-056 acrescenta seções nela (conflito de arquivo previsto: sequenciais).
- **Riscos:** R-05 (aceito como limitação, D-61); revisar textos das telas 15 e 23 com `business-product` na revisão da fase.
- **Referências:** RF-27..29, RN-80..82, D-38, D-41, D-47.

### T-056 a T-061 — F8 Polimento e acessibilidade
- **Objetivo:** MVP candidato (M3).
- **Contexto:** T-056, T-057 e T-058 paralelas; T-059 depois delas; T-060 manual da pessoa; T-061 fecha os portões. Não é uma tarefa de "testes no fim": os testes já nasceram em cada tarefa, aqui só se mede e se fecha o que falta.
- **Riscos:** R-22, R-13, R-21.
- **Referências:** RF-17, RF-21, D-32, D-40, D-52, D-56, TEST_STRATEGY seção 8.

### T-062 a T-067 — F9a Deploy de ensaio
- **Objetivo:** verificar o que só se faz publicando (D-62).
- **Contexto:** sequencial; todas as ações no GitHub e nos aparelhos são da pessoa; T-064, T-065 e T-066 podem andar em paralelo depois de T-063. A Factory ainda não executa deploy.
- **Riscos:** R-23, R-15, R-02, R-03, R-04, R-07.
- **Referências:** D-55, D-57, D-62, D-63, TEST_STRATEGY seção 9 (V1 a V9).

### T-068 e T-069 — F9b Primeiro deploy
- **Objetivo:** publicar para uso real.
- **Contexto:** "sim" explícito próprio; depois do ensaio concluído e retirado. Divulgar o endereço a terceiros dispara a reavaliação jurídica (D-53) antes.
- **Riscos:** R-08, R-09, R-15, R-16.
- **Referências:** SEC-22, SEC-25, D-30, D-53, D-55, D-63, INFRASTRUCTURE_PLAN checklist fase 3.
