# Revisão Área 2 — software-architecture

> Revisor: `software-architecture` · 2026-12-20 · Documentos: `PRD.md`, `BUSINESS_RULES.md`. Restrições D-01..D-10 respeitadas; nada foi editado.
> Viabilidade geral: interpretador por regras em pt-BR, PWA offline, IndexedDB e Web Speech são viáveis com TypeScript puro no cliente, sem backend. Os problemas abaixo são de especificação, não de viabilidade.

## Graves

**G1. Hospedagem/HTTPS não definida, mas PWA offline e voz dependem dela (RF-20, RF-02, D-07).** Service worker, instalação e Web Speech exigem contexto seguro (HTTPS ou localhost). Acesso por "rede local Wi-Fi" via HTTP não instala o PWA nem funciona offline. RF-20 e a meta "100% dos fluxos offline" não são testáveis sem isso. Ação: registrar HTTPS como pré-requisito de RF-20/RF-02 e de D-07; cada alternativa de D-07 deve dizer se atende.

**G2. Armazenamento no iPhone (RF-18, RF-20, D-10).** No Safari iOS, dados de site não instalado podem ser apagados após cerca de 7 dias sem uso (ITP), e `navigator.storage.persist()` tem suporte irregular. "Sobrevivem a reiniciar" e "pede armazenamento persistente quando permitido" não garantem nada no iPhone. Ação: exigir no PRD que a instalação na tela inicial seja o caminho recomendado no iOS, tornar o lembrete de exportação (RF-19) Must junto de RF-18, e reduzir ou justificar o intervalo de 4 semanas. O risco D-10 sobe de gravidade, e a pessoa precisa saber disso.

**G3. Web Speech API contradiz privacidade e offline (RF-02, RN-70, NFR Privacidade).** O PRD diz "nenhuma chamada de rede para dados do usuário" (RF-18) e "nenhum dado sai do aparelho" (RF-23), mas a voz pode enviar áudio ao servidor do fabricante, e no Chrome ela quase sempre exige rede. RN-70 trata voz como exceção só em parte. Ação: reescrever RF-18, RF-23 e a NFR "Privacidade" com a exceção explícita da voz. Declarar que voz é online na prática e que o botão deve ficar desabilitado quando offline (detectar `navigator.onLine` e o erro `network`). Hoje o critério de RF-02 cobre só "sem suporte" e "permissão negada".

**G4. Gramática do interpretador sem fronteira testável (RF-03, RF-04, RN-30, RN-31, H3).** Os critérios listam 4 a 5 frases de exemplo e um vocabulário aberto ("às nove", "de X a Y"). Não há definição do que está dentro do escopo (numerais por extenso, "e meia", "um quarto pra", "depois do almoço", ranges em dias como "seg, qua e sex", "duas vezes ao dia"). Sem isso, H3 (80%) não é verificável e o RF-03 não pode ser dado como pronto. Ação: criar um corpus versionado de frases (mínimo cerca de 60, com resultado esperado) como critério de aceite, e listar o vocabulário suportado. Declarar que o que estiver fora vai a "Não entendi", nunca a um chute.

**G5. Regras de horários ambíguos contradizem "nunca chutar" (RN-31, D-22 vs. Casos limite).** RN-31 e D-22 dizem "não chuta horário"; a seção de casos limite diz que "às 6" = 06:00, "7 a 11" = manhã e "1 a 5" = tarde por padrão. Isso é um chute (ainda que editável). Pior, "às 7" para um fixo noturno ou "estudar às 8" ficam sem tratamento. Ação: decidir se é regra de leitura padrão documentada (então RN-31 precisa dessa exceção e entra na pendência D-22) ou se exige pergunta. Incluir no corpus de G4.

**G6. RN-02 incoerente e RN-14 inconsistente (arredondamento e divisão).**
- RN-02 arredonda "para o mais próximo" nos fixos e "para cima" nas durações. "9h10" vira 09:15 (nearest), mas 9h07 vira 09:00 sem aviso claro, e fim e início podem colapsar (9h05-9h10 → início = fim). RF-06 diz validar "múltiplos de 15" (rejeitar), enquanto RN-02 arredonda: dois comportamentos para o mesmo campo. Ação: separar interpretador (arredonda com aviso) de formulário (rejeita ou ajusta com aviso), e tratar início = fim após o arredondamento.
- RN-14 diz "Total acima de 90 min por dia nunca é concentrado em mais de uma sessão por dia", mas o próprio exemplo permite 1 sessão de 120 min (acima do teto de 90 min de D-13). Teto de 90 min e a sessão única de 120 min se contradizem. A mesma regra afirma "até 90 min" e "menor quantidade de sessões", e o PRD RF-04 espera "1 ou mais sessões". Ação: definir um algoritmo único (ex.: número mínimo de sessões k com duração ≤ 90, arredondada a 15 min) ou remover o exemplo de 120 min. Hoje o resultado de "estudar 2h por semana" não é determinado.

**G7. Proposta determinística: algoritmo subespecificado e sem teste de otimalidade (RF-08, RN-20..23).** As regras RN-21 (6 critérios) misturam restrições e preferências sem pesos: "mais espaçadas" vs. "mesmo horário" vs. "dias menos carregados" podem entrar em conflito, e não há ordem de resolução definida entre elas (só "em ordem", o que pode ser lexicográfico, mas não está dito). RN-20 (ordem de alocação) e RN-23 (ordem de sacrifício) se sobrepõem: a alocação gulosa em ordem de prioridade pode deixar "Não coube" sessões que caberiam com outra ordem, e isso não é discutido. Ação: declarar o algoritmo como guloso por ordem de RN-20 com desempates lexicográficos de RN-21, aceitar o resultado como não ótimo, e definir "propor de novo" (RF-11: "alternativa diferente da atual quando existir") como determinística (ex.: rotação do critério de desempate ou exclusão do slot atual), pois "mesmas entradas, mesma proposta" colide com "propor de novo diferente".

**G8. Modelo de dados e identidade de ocorrência (RN-60, RN-62, RN-63, D-21).** Fixos são recorrentes semanais, mas sessões são concretas por dia/semana. "Remover só esta ocorrência" sem exceção por data, valendo "só para a semana visível", não tem representação definida: sem entidade de exceção, a semana seguinte reaparece o fixo, e a semana passada pode mudar quando se edita a recorrência (histórico alterado retroativamente). Faltam: sessões pertencem a uma semana específica (ISO)? A edição de um fixo altera semanas passadas já aceitas (afeta H2/D-08)? Ação: decidir que recorrência é modelo e semanas são materializadas a partir da primeira proposta ou da primeira visualização, e especificar a regra para semanas passadas (congeladas) e futuras (derivadas). Sem isso, RN-60 e RN-26 não são implementáveis de forma consistente.

## Menores

**M1.** RF-08 e NFR: meta de 1 s para 30 sessões e 200 ms por frase são "hipótese" sem dispositivo de referência concreto (RF diz 360 px, não CPU). Definir o aparelho/emulação (ex.: Chrome com throttling 4x) para torná-las testáveis.

**M2.** RF-13 "legível em 360 px sem rolagem horizontal" com 7 colunas e blocos de 15 min é um desafio de UX, mas "legível" não é mensurável. Definir tamanho mínimo de fonte e de bloco.

**M3.** RF-17 e RN-64: "aviso por 10 s" e "histórico de 20 passos" não dizem como se comportam com alterações em lote (confirmar a revisão de 8 itens = 1 passo ou 8?) nem se "propor" desfaz as travas. Definir a unidade de transação.

**M4.** RF-18 "gravação atômica": definir como (uma transação IndexedDB por operação). Edição simultânea em duas abas não é tratada; ao menos exigir detecção de múltiplas abas ou estratégia de último a gravar vence com aviso.

**M5.** RN-71/RN-72: formato "aberto e legível" (JSON) já pode ser fixado agora, com `schemaVersion` e migrações. "Importa versões anteriores" é inverificável no v1 (não há versão anterior); reformular como "preparado para migrar". O teste de ida e volta (RF-19) precisa definir "idêntico" (ordem, IDs, timestamps). O histórico de desfazer está fora da exportação, mas "Meu uso" (RF-23) entra "podendo": decidir.

**M6.** RN-53: remoção automática de concluídas após 90 dias é uma ação destrutiva automática; RF-18 diz que falha de armazenamento "nunca apaga em silêncio". Aviso "antes na tela de configurações" não basta. Exigir aviso na exportação ou tornar manual/opcional.

**M7.** RN-06 diz que fixos fora do dia ativo "estendem o dia só para exibição", mas RN-08 e RN-14 não tratam fixos que cruzam a meia-noite: RN-01 divide em dois blocos, mas semanas diferentes (domingo 22h-segunda 06h) caem em semanas distintas, e a edição de um bloco não atualiza o par. Definir vínculo entre as duas metades.

**M8.** RN-05(c) e RF-07: "fixo sobre fixo permitido com aviso" contradiz RF-07 "nenhuma proposta ... sobrepõe um fixo" apenas aparentemente, mas o cálculo de lacunas precisa da união dos fixos. Explicitar que lacunas são calculadas sobre a união.

**M9.** RN-26: "Confirmada (metas); contagem proposta" mistura estados. Dividir em duas regras. RN-43 e RF-12 dizem que o filtro por tipo é visual, o que está coerente; só falta a referência a D-19.

**M10.** RF-20 "Indicador de versão" e atualização do service worker (como a pessoa recebe uma nova versão sem perder dados em uso) não estão especificados; sem isso, o offline pode servir uma versão antiga indefinidamente. Definir a estratégia (aviso "atualizar" ao detectar nova versão) e a migração de esquema do IndexedDB no mesmo ponto.

**M11.** RF-01 aceita até 2000 caracteres; não há limite de itens por texto nem de total de itens armazenados (tarefas, sessões). Definir máximos para o desempenho e a quota de armazenamento.

**M12.** RN-12 mistura "janelas padrão por tipo" com "manhã/tarde/noite" (06-12, 12-18, 18-22); "Estudos 08-12 ou 19-22" tem janelas que não coincidem com "manhã". O texto "de manhã" para Estudos usa 06-12 ou 08-12? A precedência está dita (texto prevalece), mas "depois do trabalho" quando o fixo Trabalho termina fora do dia ativo, ou em dia sem Trabalho, não está definido.

**M13.** Acessibilidade: "arrastar" em RF-10 precisa de alternativa por toque (já mencionada) e de teclado/leitor de tela; "contraste AA" é testável, mas "rótulos para leitor de tela" não tem critério. Acrescentar critérios verificáveis.

## Tabela de resolução

| ID | Resolvido | o que mudou |
|---|---|---|
| G1 | Pendente (depende da pessoa) | Não resolvido de propósito: D-07 segue aberta. Documentado como restrição no PRD ("Restrições técnicas pendentes" e RF-20/RF-02): PWA instalável, offline e voz exigem contexto seguro (HTTPS ou localhost); Wi-Fi local por HTTP não serve. Cada alternativa de hospedagem deve dizer se oferece HTTPS. |
| G2 | Sim | RN-76 e RF-24 novos: instalar na Tela de Início no iPhone, pedir armazenamento persistente e mostrar o resultado, convite no RF-22; lembrete de exportar virou Must e passou a 2 semanas (RN-72, D-27 pendente); risco D-10 declarado mais grave no iPhone. |
| G3 | Sim | RF-02, RF-18, RF-23, RN-70 e NFR Privacidade reescritos com a exceção da voz; voz declarada online na prática, botão desabilitado sem rede (offline e erro de rede) com mensagem. |
| G4 | Sim | RN-34 (tabela de leitura de horários), RN-15 (vocabulário fechado de frequência e prioridade) e RN-35 (vocabulário suportado; fora dele = "Não entendi"; corpus `tests/fixtures/interpreter-corpus.pt-BR.json` com 60+ frases como critério de aceite de RF-03/RF-04, a criar na construção). RF-03 ganhou exemplos (plantão, "às 6", "10 da noite"). |
| G5 | Sim | A regra de faixa padrão ("1 a 5 = tarde") foi removida. RN-34: só aceita o inequívoco; "às 6" e "10h" sozinhos perguntam; dedução única mostrada na revisão. RN-31 sem exceção. Casos incluídos no corpus. Pendência em D-26. |
| G6 | Sim | RN-02 reescrita: interpretador arredonda com aviso; formulário só oferece múltiplos de 15 (sem ramo "rejeitar"); tabela de decisão com início = fim tratado (pergunta). RN-14: algoritmo único k = teto(T/90), partes iguais em unidades de 15 min, tabela de entrada e saída; "2h/semana" = 2x60 (D-23); exemplo de 120 min removido; RF-04 atualizado. |
| G7 | Sim | RN-21 reescrita como guloso por ordem de RN-20 com chave lexicográfica completa (a a f) e dias-alvo; não otimalidade declarada; RN-27 define "Propor de novo" por semente (função determinística de entradas e semente); RN-23 deixada como consequência de RN-20. Propostas D-29 pendente. |
| G8 | Sim | RN-65: fixos e atividades como regras semanais; semana gravada com snapshot dos fixos ao ter proposta, edição, aceitação ou supressão; passadas congeladas; supressão "só esta ocorrência" gravada na semana exibida, semanas seguintes derivadas. RN-66 para pares de meia-noite. D-28 pendente. |
| M1 | Sim | Dispositivo de referência definido (Android de entrada com Chrome atual, 360 px); cenário de carga (15 fixos, 10 atividades, 30 sessões) e mediana de 10 execuções; metas viram alvos não bloqueantes. |
| M2 | Sim | RF-13: 360 px sem rolagem horizontal, coluna de 44 px ou mais, fonte de 12 px ou mais, blocos pequenos só cor e ícone com detalhe ao toque. |
| M3 | Sim | RN-64: unidade de desfazer = uma ação que termina em confirmar (revisão de 8 itens = 1; montar/propor = 1; propor não altera travas). |
| M4 | Sim | RN-75: gravação atômica por ação; segunda aba fica somente leitura com aviso. |
| M5 | Sim | RN-71: JSON com `schemaVersion` 1, "preparado para migrar", definição de "idêntico", contadores de "Meu uso" incluídos, histórico de desfazer excluído. |
| M6 | Sim | RN-53: remoção só ao abrir o app, com aviso na tela inicial a 7 dias antes e exportação incluindo tudo que existe. |
| M7 | Sim | RN-66: par de meia-noite com vínculo; edição e remoção aplicam ao par. |
| M8 | Sim | RN-09: lacunas calculadas sobre a união dos fixos; RF-07 menciona fixo sobre fixo. |
| M9 | Sim | RN-26 (aceitar) separada de RN-28 (contagem); RN-43 cita D-19. |
| M10 | Sim | RN-74: aviso "atualizar" ao detectar versão nova, troca só pela pessoa, migração de esquema com cópia de segurança. |
| M11 | Sim | RN-73: limites de texto, itens e totais armazenados (hipóteses, D-28 pendente). |
| M12 | Sim | RN-12: texto prevalece sobre o padrão do tipo ("estudar de manhã" = 06-12); "depois do trabalho" sem fixo Trabalho ou fora do dia ativo não gera janela e mostra o motivo. |
| M13 | Sim | NFR Acessibilidade com critérios verificáveis (nome acessível, alternativa por toque e teclado em arrastar, contraste AA calculado, texto até 200%); RF-10 e RN-52 com alternativa ao arrastar. |
