# Regras de negócio — RotinaFácil

> Departamento: `business-product`, revisado por `software-architecture` e `qa-testing` · Criado em 2026-12-20 · Corrigido após revisões em 2026-12-20 · Área 2
> Estado: **Confirmada** = vem de D-01..D-23 confirmadas pela pessoa em `docs/readiness/USER_DECISIONS.md`; **Proposta** = decisão minha ainda `pendente` (D-25..D-29). Origem "RF-xx" = `docs/discovery/PRD.md`.
> **Fatos:** as decisões D-01..D-06, D-08..D-23 (confirmadas). **Hipóteses:** limites de quantidade (RN-73), dias-alvo (RN-21), intervalo do lembrete (RN-72), vocabulário fechado (RN-15, RN-34). **Desconhecido:** se os números combinam com a rotina real da pessoa; comportamento do armazenamento e da Web Speech em cada aparelho dela.
> **Numeração:** os IDs são agrupados por tema (01.., 10.., 20.., 30.., 40.., 50.., 60.., 70..) e **não são contíguos de propósito**, para manter estáveis as referências já feitas em `USER_DECISIONS.md`. Contagem real: **53 regras** (6 + 3 + 6 + 9 + 6 + 4 + 5 + 7 + 7 por seção, na ordem em que aparecem). IDs livres nas faixas (RN-16..19, 29, 36..39, 44..49, 55..59, 67..69, 77..) não existem.

## Regras

### Compromissos fixos e horários (6 regras: RN-01 a RN-05, RN-09)
| ID | Regra | Exemplo | Exceções | Origem | Estado |
|---|---|---|---|---|---|
| RN-01 | Compromisso fixo é uma regra semanal: dia(s) da semana, início e fim no mesmo dia (início < fim) e um tipo. O fim pode ser 24:00 (só como fim de bloco); início 24:00 não existe. | "Trabalho seg-sex 9h-18h" = 5 blocos 09:00-18:00. "Das 22h à meia-noite" = 22:00-24:00. | Bloco que cruza a meia-noite (plantão 22h-06h) é cadastrado como dois blocos ligados em par (RN-66), um em cada dia; o app oferece a divisão. | RF-03, RF-06; D-22 | Confirmada |
| RN-02 | **Grade de 15 min e arredondamento (um único comportamento).** O interpretador arredonda com aviso por campo ("ajustei de 9h07 para 09:00"). O formulário nunca recebe valor fora da grade: o seletor só oferece múltiplos de 15 min. A importação de arquivo com valor fora da grade é inválida (RN-71). Tabela de decisão abaixo. | Ver tabela. | Se o arredondamento deixar início = fim, nada é gravado e o app pergunta o fim (RN-31). | D-11; RF-03, RF-05, RF-06 | Confirmada |
| RN-03 | Fixos são reservados primeiro: antes de qualquer proposta todos os fixos ocupam seu horário e ficam bloqueados. | Fixo 09:00-18:00 nunca recebe sessão. | Nenhuma. | RF-07, RF-08 | Confirmada |
| RN-04 | Nenhuma operação automática (propor, reajustar, importar sessões) altera ou sobrepõe um fixo. Só edição explícita da pessoa altera um fixo. | "Montar semana" nunca mexe no trabalho. | Nenhuma. | RF-07, RF-10 | Confirmada |
| RN-05 | Sobreposição: (a) sessão sobre fixo é proibida, inclusive no ajuste manual; (b) sessão sobre sessão é permitida só no ajuste manual, com confirmação, e fica marcada "conflito" até ser resolvida; (c) fixo sobre fixo é permitido com aviso e marcado "conflito", sem impedir o salvamento; (d) fixo sobre fixo de mesmo tipo e horário idêntico é tratado como duplicado e pede confirmação. | Mover treino para 10:00 (dentro do trabalho): bloqueado. Dois fixos às 19:00: aviso. | Nenhuma. | D-20; RF-06, RF-07, RF-10 | Confirmada |
| RN-09 | Lacunas livres são calculadas sobre a **união** de todos os fixos (inclusive os que se sobrepõem entre si), das sessões travadas e das já alocadas, dentro do dia ativo e respeitando o intervalo (RN-07). | Dois fixos 19:00-21:00 e 20:00-22:00: bloqueado 19:00-22:00. | Nenhuma. | RF-07, RF-08 | Confirmada |

**Tabela de decisão de RN-02** (horários de fixo: minutos 00-07 descem para :00, 08-22 vão a :15, 23-37 a :30, 38-52 a :45, 53-59 sobem para a próxima hora; duração de atividade sempre sobe ao próximo múltiplo de 15):

| Entrada (no interpretador) | Resultado | Aviso |
|---|---|---|
| Fixo "9h07" | 09:00 | "ajustei de 9h07 para 09:00" |
| Fixo "9h08" | 09:15 | sim |
| Fixo "9h10" | 09:15 | sim |
| Fixo "8h01" | 08:00 | sim |
| Fixo "9h53" | 10:00 | sim |
| Fixo "9h05 às 9h10" | 09:00-09:15 | sim |
| Fixo "9h00 às 9h05" (colapsa em 09:00-09:00) | não grava; pergunta o fim | pergunta |
| Duração "5 minutos" | 15 min | "subi de 5 para 15 min" |
| Duração "20 minutos" | 30 min | sim |
| Duração "9 h" (acima de 8 h) | não aceita; pergunta (RN-10) | pergunta |
| Duração "0" | pergunta | pergunta |

### Limites do dia, intervalo e fuso (3 regras: RN-06 a RN-08)
| ID | Regra | Exemplo | Exceções | Origem | Estado |
|---|---|---|---|---|---|
| RN-06 | Limites do dia ativo: por padrão 06:00 a 22:00. Sessões propostas só caem dentro deles. Fixos podem estar fora (turno da noite) e então o dia ativo se estende só para exibição. Horários de hoje já passados não recebem sessões novas. | Estudar 2 h não é proposto às 23h. | No ajuste manual, a pessoa pode colocar sessão fora dos limites após confirmar. | D-12; RF-08, RF-10, RF-21 | Confirmada |
| RN-07 | Intervalo mínimo entre uma sessão e o bloco vizinho (fixo ou sessão): padrão 0 min; configurável em 0, 15 ou 30. Vale para propostas; no ajuste manual vira aviso, não bloqueio. | Intervalo 15 min: academia termina 18:00, estudo começa a partir de 18:15. | Não se aplica entre tarefas do dia. | D-16; RF-08, RF-10, RF-21 | Confirmada |
| RN-08 | Hora de parede no fuso do aparelho, 24 h, sem conversão; sem vários fusos. A semana começa na segunda (configurável em RF-21). Mudança de fuso ou de horário de verão do aparelho não move itens. | Fixo 09:00 continua 09:00 ao viajar. | Nenhuma no MVP. | D-17; RF-13, RF-14, RF-21 | Confirmada |

### Atividades a encaixar (6 regras: RN-10 a RN-15)
| ID | Regra | Exemplo | Exceções | Origem | Estado |
|---|---|---|---|---|---|
| RN-10 | Duração de uma sessão: mínimo 15 min, máximo 8 h, múltiplo de 15. Abaixo de 15 min o interpretador sobe para 15 com aviso (RN-02); acima de 8 h não aceita e pergunta. Duração declarada ou editada pela pessoa vale até 8 h; o teto de 90 min vale só na divisão automática de total semanal (RN-14). | "Ler 5 minutos" vira 15 min com aviso. "Estudar 2 h, 1 vez por semana" = uma sessão de 120 min (duração declarada). | Nenhuma. | D-13; RF-04, RF-06, RF-08, RF-10 | Confirmada |
| RN-11 | Frequência: toda atividade tem sessões por semana (1 a 7) ou um total semanal de minutos (RN-14). No máximo uma sessão por dia por atividade. | "Academia 1 h, 3 vezes" = 3 sessões de 60 min em 3 dias distintos. | Mais de uma sessão no mesmo dia só se a pessoa definir manualmente. | D-13; RF-04, RF-06, RF-08 | Confirmada |
| RN-12 | **Janela preferida (preferência).** Janelas padrão por tipo (editáveis em RF-12): Treino 06:00-09:00 ou 17:00-21:00; Estudos 08:00-12:00 ou 19:00-22:00; Pessoal 12:00-22:00; Trabalho sem janela (só fixos); Outros 06:00-22:00. Palavras do texto: manhã 06:00-12:00, tarde 12:00-18:00, noite 18:00-22:00, "depois do trabalho" = após o fim do fixo Trabalho do dia. Palavra do texto prevalece sobre o padrão do tipo ("estudar de manhã" usa 06:00-12:00, não 08:00-12:00). Janela é **sempre preferência**; só vira restrição pela lista fechada de RN-13. "Depois do trabalho" em dia sem fixo Trabalho, ou com fim fora do dia ativo, não gera janela naquele dia (vale a janela padrão do tipo) e a sessão mostra esse motivo. | "De manhã": prefere 06:00-12:00. | Nenhuma. | D-14; RF-04, RF-08, RF-12 | Confirmada |
| RN-13 | **Preferência × restrição.** Preferência: o app tenta dentro da janela; sem espaço, usa o dia ativo inteiro e marca "fora da preferência" com o motivo. Restrição: só quando o texto traz uma das palavras **só, somente, apenas, exclusivamente** imediatamente antes do período (lista fechada); sem espaço na janela, a sessão vai para "Não coube". | "Treino de manhã" sem vaga pela manhã: proposto às 18:00 (ou o 1º horário válido) com aviso "fora da preferência". "Treino só à noite" sem vaga: Não coube. | Nenhuma. | D-14; RF-04, RF-08, RF-09 | Confirmada |
| RN-14 | **Divisão de total semanal** (quando a pessoa dá só o total, ex.: "estudar 2h por semana"). Total T arredondado para cima a múltiplo de 15 (RN-02); k = menor número de sessões tal que cada uma tenha até 90 min, ou seja, k = teto(T / 90); T é dividido em partes iguais em unidades de 15 min, e as unidades que sobram vão para as primeiras sessões; cada sessão em dia diferente (RN-11). Se k > 7 (T > 630 min = 10 h 30), o app não divide: pergunta frequência e duração por sessão. Tabela abaixo. | Ver tabela. | A pessoa pode editar a divisão (sessão de até 8 h, RN-10). | D-13, D-23; RF-04, RF-08 | Confirmada |
| RN-15 | Vocabulário fechado de frequência e prioridade. Frequência: "N vez(es) por semana", "Nx", "N x por semana", "uma/duas/três... vez(es)", "todo dia", "diariamente", "dias úteis", "fins de semana", "por semana" (total). Prioridade alta: "importante", "prioridade", "urgente"; baixa: "se der", "se sobrar", "quando puder"; sem palavra = média. Fora da lista: o trecho vai para "Não entendi" ou o campo é perguntado (RN-31); nunca é suposto. | "Ler 30 minutos todo dia à noite" = 7 sessões, janela noite. | Nenhuma. | D-22; RF-04 | Proposta (D-26) |

**Tabela de RN-14** (T = total semanal; sessões em minutos):

| T | k | Sessões |
|---|---|---|
| 30 | 1 | 30 |
| 90 | 1 | 90 |
| 105 | 2 | 60 + 45 |
| 120 | 2 | 60 + 60 (D-23: "estudar 2h por semana") |
| 150 | 2 | 75 + 75 |
| 180 | 2 | 90 + 90 |
| 195 | 3 | 75 + 60 + 60 |
| 630 | 7 | 7 x 90 |
| 900 ("15h por semana") | 10 > 7 | não divide; pergunta frequência e duração |

### Prioridade, proposta e ajustes (9 regras: RN-20 a RN-28)
| ID | Regra | Exemplo | Exceções | Origem | Estado |
|---|---|---|---|---|---|
| RN-20 | Prioridade e ordem de alocação: fixos (sempre) > sessões travadas > alta > média (padrão) > baixa. Dentro do mesmo nível, ordena pela restrição mais estreita (com "só" antes de preferência, menor total de minutos da janela antes), depois maior duração, depois ordem de cadastro (ID crescente). | Treino "importante" é alocado antes de "ler se der". | Nenhuma. | D-15; RF-04, RF-08 | Confirmada |
| RN-21 | **Algoritmo da proposta (guloso, determinístico).** (1) Calcular as lacunas (RN-09). (2) Ordenar as atividades por RN-20. (3) Para cada atividade, alocar suas sessões i = 1..k, uma por vez, no melhor candidato (dia, início em passos de 15 min) válido (dentro do dia ativo e das lacunas, 1 sessão por dia da atividade, cabe duração + intervalo, respeita restrição "só"). (4) Melhor = menor chave lexicográfica: (a) fora da janela preferida (0 dentro, 1 fora); (b) distância em dias ao dia-alvo da sessão i (tabela abaixo; empate de distância vai ao dia mais cedo); (c) início diferente do início da 1ª sessão da atividade (hábito; não se aplica à 1ª); (d) menor carga do dia (minutos de fixos + sessões); (e) início mais cedo; (f) dia mais cedo. (5) Sem retrocesso: a proposta pode deixar em "Não coube" algo que caberia com outra ordem; é uma limitação aceita. A ordem de sacrifício (RN-23) é consequência da ordem de RN-20. | Cenário: fixo Trabalho seg-sex 09:00-18:00, dia ativo 06-22, intervalo 0, Academia 60 min x 3, preferência noite. Dias-alvo seg, qua, sex; todos têm 18:00-22:00 livre: sessões seg 18:00, qua 18:00, sex 18:00. | Nenhuma. | D-15, D-29; RF-08 | Proposta (D-29) |
| RN-22 | Quando não cabe: o app nunca remove fixos, nunca apaga sessão e nunca sobrepõe. (a) aloca o que couber seguindo RN-20/21; (b) o restante vai para "Não coube" com o motivo; (c) sugere até 3 saídas: reduzir duração, ampliar janela/dia, reduzir frequência. Sessões parciais aparecem como "2 de 3 couberam". | Pediu 3 treinos e só há 2 dias livres: 2 alocados, 1 em Não coube. | Nenhuma. | D-15; RF-08, RF-09 | Confirmada |
| RN-23 | Ordem de sacrifício quando falta espaço: perdem espaço primeiro as de prioridade baixa, depois média, depois alta; travadas e fixos nunca. É a ordem inversa de RN-20 e resulta do algoritmo guloso (quem é alocado por último é quem não cabe). | Sem espaço: "ler" (baixa) vai para Não coube antes de "treino" (alta). | Nenhuma. | D-15; RF-08, RF-09 | Confirmada |
| RN-24 | Cada sessão proposta guarda o motivo em texto curto (janela atendida, fora da preferência, único espaço do dia etc.). | "Quarta 18:00: janela noite atendida." | Nenhuma. | RF-09 | Confirmada |
| RN-25 | Ajuste manual e travas: mover sessão, trocar duração ou "fixar aqui" trava a sessão. "Montar semana" e "Propor de novo" recalculam somente sessões não travadas e tratam as travadas como bloqueios. Mudança manual nunca dispara recálculo das outras sessões sozinha. | Pessoa trava o treino de quarta; "montar" de novo reorganiza o resto. | Nenhuma. | D-15; RF-08, RF-10, RF-11 | Confirmada |
| RN-26 | Aceitar semana: marca a semana como planejada, grava a data e **congela** o número de ajustes (RN-28) como "ajustes na aceitação". Semana aceita pode continuar sendo editada, mas o valor congelado não muda (nem em nova aceitação). | Aceita com 2 ajustes: fica 2. | Nenhuma. | D-08, D-09; RF-11, RF-23 | Confirmada |
| RN-27 | **Propor de novo (alternativa por semente).** Cada semana guarda uma semente inteira (0 na primeira proposta, +1 a cada "Propor de novo"). O resultado é função determinística de (entradas, semente). Semente 0 usa RN-21. Semente s > 0 troca o desempate (e): entre os candidatos empatados em (a) a (d), escolhe o de índice s mod m (m = número de empatados), em ordem de início. Se o resultado for igual ao atual, o app tenta s+1, s+2... até 10 vezes; se nenhum diferir, avisa "esta é a única disposição possível". "Diferente" = ao menos uma sessão em outro dia ou horário. | 1º "Propor de novo" (semente 1) pode mover treino de 18:00 para 18:15 se ambos empatam. | Nenhuma. | D-15, D-29; RF-11 | Proposta (D-29) |
| RN-28 | **Contagem de ajustes (H2).** Conta 1 cada operação de ajuste **confirmada** pela pessoa sobre uma sessão da semana, desde a primeira proposta (a primeira "Montar semana" que alocou alguma sessão) até "Aceitar semana". Tabela abaixo. | 3 operações contadas = 3 ajustes (meta H2: no máximo 3). | Nenhuma. | D-09, D-25; RF-10, RF-11, RF-17, RF-23 | Meta: Confirmada (D-09); contagem: Proposta (D-25) |

**Dias-alvo de RN-21** (semana começando na segunda; i-ésima sessão da atividade): k=1: seg · k=2: seg, qui · k=3: seg, qua, sex · k=4: seg, ter, qui, sex · k=5: seg a sex · k=6: seg a sáb · k=7: todos. Hipótese de partida, a confirmar em D-29.

**Tabela de RN-28** (ação -> conta?):

| Ação | Conta |
|---|---|
| Mover sessão para outro dia/horário (um gesto confirmado) | 1 |
| Mover a mesma sessão duas vezes | 2 |
| Trocar duração de uma sessão | 1 |
| Remover uma sessão | 1 |
| Adicionar sessão manualmente | 1 |
| Travar ou destravar | 0 |
| Montar semana, Propor de novo | 0 |
| Confirmar a revisão do interpretador (cadastro) | 0 |
| Editar fixo, tipo, configurações ou tarefa do dia | 0 |
| Desfazer (RF-17) de uma ação que contou | desconta 1 (volta ao valor anterior); não há "refazer" |
| Ações depois de "Aceitar semana" | não alteram o valor congelado; são mostradas à parte como "ajustes pós-aceite" (informativo, fora de H2) |

Leitura da meta H2: por semana aceita, "dentro da meta" = ajustes na aceitação <= 3. O relatório mostra a proporção de semanas dentro da meta; o limiar global (todas? a maioria?) é desconhecido e fica para D-25.

### Interpretação (texto e voz) (6 regras: RN-30 a RN-35)
| ID | Regra | Exemplo | Exceções | Origem | Estado |
|---|---|---|---|---|---|
| RN-30 | O interpretador é local, por regras, em pt-BR, sem rede nem custo, atrás de interface trocável. Entrada e saída são estruturas simples (itens com tipo, dias, horário/duração, frequência, prioridade, trecho de origem). Texto vindo de voz recebe o mesmo tratamento do digitado. Maiúsculas, acentos e variações ("terca", "ter.") são normalizados. | "terça e quinta" = ter, qui. | Nenhuma. | D-04, D-06; RF-01..RF-04 | Confirmada |
| RN-31 | **Nunca chuta (D-22).** Informação faltante ou ambígua é perguntada em formulário rápido com valores sugeridos (ex.: duração 30 min, 1 h, 2 h); o app não preenche valor padrão sozinho para horário ou duração. Palavras de janela ("de manhã") não são chute: são preferência explícita (RN-12). | "Inglês sábado 10h" pergunta o período (manhã ou noite) e a duração. | Nenhuma. | D-22; RF-03, RF-04, RF-05 | Confirmada |
| RN-32 | Nada é gravado antes da confirmação da pessoa. Frases não entendidas aparecem em "Não entendi" com a opção de cadastro manual e contam para H3 (RN-35). | "Preciso ver mais a minha mãe" sem horário: Não entendi, vira cadastro manual. | Nenhuma. | D-09, D-22; RF-05 | Confirmada |
| RN-33 | Apresentação: fixos e sessões se distinguem por forma além da cor; tipo tem cor e ícone próprios; horas livres visíveis; conflitos e "fora da preferência" têm marca própria. | Fixo sólido, sessão com borda tracejada. | Nenhuma. | RF-13, RF-14 | Confirmada |
| RN-34 | **Leitura de horários (substitui a antiga regra de "casos limite").** Tabela abaixo: o horário só é aceito se for inequívoco; do contrário o app pergunta. | Ver tabela. | Nenhuma. | D-22, D-26; RF-03, RF-04, RF-02 | Proposta (D-26) |
| RN-35 | **Corpus e medição de H3.** (a) O vocabulário suportado é o das RN-15, RN-34 e RF-03/RF-04; o que estiver fora vai a "Não entendi", nunca a um chute. (b) Existe um corpus versionado `tests/fixtures/interpreter-corpus.pt-BR.json` (**a criar na construção**) com no mínimo 60 frases, cada uma com a saída esperada: itens, ou "pergunta: <campo>", ou "não entendi", e o D-xx de que depende. É critério de aceite de RF-03/RF-04: 100% do corpus passa (é teste de regressão). (c) H3 usa **frases reais da pessoa**, no mínimo 20 (hipótese; D-26); uma frase conta como **entendida** quando, após responder no máximo uma pergunta obrigatória de RN-31/RN-34, a pessoa confirma o cartão sem editar outros campos; "Não entendi" ou edição de campos = não entendida. | Corpus inclui "às 6", "10 da noite", "das 7 às 9 da noite", "inglês sábado 10h". | Nenhuma. | D-09, D-26; RF-03, RF-04, RF-23 | Meta: Confirmada (D-09); definições: Proposta (D-26) |

**Tabela de RN-34 (leitura de horário):**

| Forma escrita/falada | Leitura | Exemplo |
|---|---|---|
| 0 a 23 com 13 a 23 ou 0 ("18h", "18:30", "0h30") | 24 h, inequívoco | "18h" = 18:00 |
| "meio-dia", "meia-noite" | 12:00 e 00:00 (ou 24:00 como fim) | "ao meio-dia" |
| Número 1 a 12 com marcador explícito: "da manhã" (1 a 11), "da tarde" (1 a 6), "da noite" (6 a 11), "da madrugada" (1 a 5) | manhã = hora; tarde e noite = hora + 12; madrugada = hora | "10 da noite" = 22:00; "6 da tarde" = 18:00; "3 da madrugada" = 03:00 |
| Marcador no fim de um intervalo ("das 7 às 9 da noite") | vale para os dois números se resultar em início < fim | = 19:00-21:00 |
| Número 1 a 12 sem marcador, sem dedução única | **pergunta** "manhã ou tarde/noite?" com os dois valores | "às 6", "10h" sozinho, "12h" |
| Número 1 a 12 sem marcador em intervalo cuja outra ponta é inequívoca e só uma leitura dá início < fim no mesmo dia | dedução única, mostrada na revisão | "9h às 18h" = 09:00-18:00 (21:00-18:00 é impossível) |
| Número com marcador fora das faixas ("12 da manhã", "1 da noite", "11 da tarde") | pergunta | "12 da manhã" |
| "e meia", "e quinze", "e quarenta e cinco" após hora legível | soma 30, 15, 45 min | "às nove e meia" (sem período: pergunta o período) |
| Qualquer outro | "Não entendi" | "depois do almoço" como horário exato |

O dia ativo (RN-06) **não** é usado para escolher entre manhã e tarde. Todo horário lido por dedução ou por marcador aparece editável no cartão de revisão (RF-05).

### Tipos de rotina (4 regras: RN-40 a RN-43)
| ID | Regra | Exemplo | Exceções | Origem | Estado |
|---|---|---|---|---|---|
| RN-40 | Tipos iniciais: Trabalho, Estudos, Treino, Pessoal, Outros. Todo item tem exatamente um tipo; sem indicação, o interpretador usa palavras-chave (academia, treino, corrida = Treino; estudar, faculdade, curso, aula = Estudos; trabalho, expediente = Trabalho) e, sem acerto, Outros (o tipo aparece editável na revisão). | "Corrida 30 min" = Treino. | A pessoa muda o tipo na revisão (RF-05). | D-19; RF-04, RF-05, RF-06, RF-12 | Confirmada |
| RN-41 | A pessoa pode criar, renomear e recolorir tipos; máximo 10; nomes únicos (sem diferenciar maiúsculas). | Criar "Idiomas". | Nenhuma. | D-19; RF-12 | Confirmada |
| RN-42 | Remover tipo em uso exige reatribuir seus itens a outro tipo; "Outros" não pode ser removido. | Remover "Idiomas" move seus itens para o tipo escolhido. | Nenhuma. | D-19; RF-12 | Confirmada |
| RN-43 | Visão filtrada por tipo só esconde os demais visualmente; o cálculo da proposta sempre considera todos os tipos. | Filtrar Treino não libera horários de Trabalho. | Nenhuma. | D-19; RF-12, RF-13 | Confirmada |

### Tarefas do dia (5 regras: RN-50 a RN-54)
| ID | Regra | Exemplo | Exceções | Origem | Estado |
|---|---|---|---|---|---|
| RN-50 | Tarefa do dia é um item curto (título até 80 caracteres) ligado a uma data, com horário opcional e tipo opcional. Não entra no cálculo da proposta. | "Pagar boleto" hoje, sem horário. | Nenhuma. | D-18; RF-15 | Confirmada |
| RN-51 | Tarefa com horário (início e duração múltiplos de 15 min) só pode ficar em horário livre de fixo; ao tentar sobrepor um fixo, o app mostra as lacunas livres do dia. Pode sobrepor sessão proposta, com aviso. | "Ligar ao banco 12:00" cai no almoço (livre). | Nenhuma. | D-18, D-20; RF-15 | Confirmada |
| RN-52 | Tarefa sem horário aparece no topo do dia, por ordem de cadastro, e pode ser reordenada manualmente (arrastar, ou botões "subir/descer" como alternativa). | Lista do dia. | Nenhuma. | D-18; RF-15 | Confirmada |
| RN-53 | Tarefas pendentes de dias passados não migram sozinhas: ficam em "Pendentes" com "mover para hoje" ou "descartar". Tarefas concluídas ficam por 90 dias e depois são removidas, **só ao abrir o app e só depois de um aviso** exibido na tela inicial a partir de 7 dias antes ("N tarefas concluídas serão apagadas em X dias; exporte se quiser"). A exportação (RF-19) inclui tudo o que ainda existe. Teste com relógio simulado. | Tarefa de ontem aparece em Pendentes. | Nenhuma. | D-18; RF-15, RF-19 | Confirmada |
| RN-54 | Tarefa de dia é pontual (não recorre) no MVP. | "Tomar remédio todo dia" fica fora; usar atividade de 15 min. | Nenhuma. | D-18, D-21; RF-15 | Confirmada |

### Edição, remoção e modelo de semanas (7 regras: RN-60 a RN-66)
| ID | Regra | Exemplo | Exceções | Origem | Estado |
|---|---|---|---|---|---|
| RN-60 | Remover item recorrente (fixo ou atividade) pergunta o alcance: "só esta ocorrência" (apenas a semana exibida, ver RN-65) ou "todas" (remove da regra semanal). | Remover o treino de quarta desta semana. | Exceções por data futura: fora do MVP (D-21). | D-21; RF-16 | Confirmada |
| RN-61 | Remover exige confirmação, exceto tarefa de dia, que é desfeita pelo aviso de desfazer (RN-64). | Remover fixo: confirmação. | Nenhuma. | D-18; RF-16 | Confirmada |
| RN-62 | Editar um fixo (dia ou horário) que passa a sobrepor sessões: as sessões afetadas viram "precisa reajustar" (marcadas, mantidas onde estão) e a pessoa escolhe "propor de novo" ou mover. Nada é apagado. | Trabalho passa de 9h-18h para 9h-19h: a sessão das 18:15 às 19:15 vira "precisa reajustar". | Nenhuma. | D-20; RF-16 | Confirmada |
| RN-63 | Remover um tipo, atividade ou fixo não apaga dados de outros tipos. Remover uma atividade remove todas as suas sessões, mas não as tarefas do dia. | — | Nenhuma. | RF-16 | Confirmada |
| RN-64 | **Desfazer.** A unidade de desfazer é **uma ação da pessoa que termina em confirmar**: confirmar a revisão de 8 itens = 1 passo; "Montar semana" ou "Propor de novo" = 1 passo (restaura as sessões e a semente anteriores; travas não mudam pelo propor); remover = 1 passo. Aviso de 10 s após cada mudança e histórico de até 20 passos enquanto o app estiver aberto; o histórico não é salvo na exportação. | Remoção desfeita. | Nenhuma. | RF-17 | Confirmada |
| RN-65 | **Modelo de recorrência e semanas.** Fixos e atividades são **regras semanais** (modelo). Uma **semana** (identificada pela segunda-feira) é *materializada* (gravada) quando recebe a primeira proposta, uma edição de sessão, uma aceitação ou uma supressão. Ao materializar, grava uma cópia (snapshot) dos fixos vigentes. Semanas não materializadas, atuais ou futuras, são derivadas do modelo atual ao serem exibidas. Semanas passadas são congeladas: editar ou remover uma regra "todas" altera a semana atual e as futuras, nunca as passadas materializadas (preserva H2 e D-08); semanas passadas não materializadas mostram só os fixos do modelo atual e não entram nas métricas. "Só esta ocorrência" grava uma supressão **na semana exibida** (que passa a ser materializada); semanas seguintes continuam derivadas e o item reaparece nelas (D-21). | Remover o treino de quarta nesta semana: na semana seguinte ele reaparece. | Nenhuma. | D-21, D-28; RF-16, RF-11 | Proposta (D-28) |
| RN-66 | Fixo que cruza a meia-noite é um **par** (duas regras com o mesmo identificador de par: ex. domingo 22:00-24:00 e segunda 00:00-06:00). Editar ou remover uma metade oferece aplicar ao par; "só esta ocorrência" suprime as duas metades da mesma noite. | Plantão 22h-06h. | Nenhuma. | D-22; RF-03, RF-16 | Confirmada |

### Dados no aparelho (7 regras: RN-70 a RN-76)
| ID | Regra | Exemplo | Exceções | Origem | Estado |
|---|---|---|---|---|---|
| RN-70 | Os dados do usuário ficam só no navegador do aparelho; nenhum dado pessoal é enviado a servidor por este app e não há telemetria. **Única exceção: a voz (RF-02).** A Web Speech API na prática precisa de rede em vários navegadores (Chrome) e pode enviar o áudio a servidor do fabricante; por isso o app avisa na primeira utilização, só usa o microfone quando a pessoa tocar, e **desabilita o botão de voz quando está sem rede** (detecção de offline e erro de rede do reconhecimento), com a mensagem "Voz precisa de internet; digite o texto". Todo o resto funciona 100% offline. | — | Nenhuma além da voz. | D-05, D-06; RF-02, RF-18, RF-20, RF-22, RF-23 | Confirmada |
| RN-71 | Exportação: um arquivo JSON legível, com `schemaVersion` (inicia em 1) e data, baixável sem conta. O sistema fica **preparado para migrar** versões futuras (na v1 não existe versão anterior); versão desconhecida ou valor inválido (inclusive fora da grade de 15 min) é rejeitado sem alterar nada. A exportação inclui: tipos, fixos, atividades, semanas materializadas (sessões, supressões, ajustes na aceitação, semente), tarefas, configurações e os contadores de "Meu uso" (RF-23). Exclui: histórico de desfazer e a data de exportação do critério de igualdade. **Ida e volta idêntica** = exportar, importar e exportar de novo gera o mesmo conteúdo lógico (IDs, campos e carimbos de criação/edição; listas ordenadas por ID), ignorando apenas a data de exportação. | — | Nenhuma. | D-10; RF-19, RF-23 | Confirmada (mitigação); detalhe do formato na arquitetura |
| RN-72 | Importar substitui todos os dados atuais, só após confirmação explícita mostrando o resumo do arquivo e o que será substituído; sugere exportar antes. **Lembrete de exportar a cada 2 semanas** (padrão; a pessoa pode alterar o intervalo ou adiar, mas não há opção de desligar por completo enquanto os dados não tiverem sido exportados nenhuma vez). Critério de teste: com relógio simulado, o lembrete aparece 14 dias após a última exportação e some ao exportar. | — | Nenhuma. | D-10, D-27; RF-19, RF-24 | Proposta (D-27) |
| RN-73 | **Limites de quantidade** (hipóteses para desempenho e cota; D-28): texto de entrada 1 a 2000 caracteres e até 50 itens por interpretação; até 60 fixos, 40 atividades, 100 sessões por semana, 1000 tarefas ativas e 156 semanas materializadas. Ao atingir o limite, o app avisa e oferece exportar ou remover; nunca descarta em silêncio. | — | Nenhuma. | RF-01, RF-18; D-28 | Proposta (D-28) |
| RN-74 | **Atualização do app.** O app mostra a versão. Ao detectar nova versão em segundo plano, avisa "Nova versão disponível: atualizar" e só troca quando a pessoa tocar (ou ao reabrir o app). Antes de usar um esquema novo de dados, migra com cópia de segurança; se a migração falhar, mantém os dados e a versão anterior e oferece exportar. | — | Nenhuma. | RF-20 | Confirmada |
| RN-75 | **Gravação e múltiplas abas.** Cada ação da pessoa (um passo de desfazer, RN-64) é gravada como uma única operação atômica: ou entra inteira ou não entra. Se o app for aberto em duas abas ou janelas, a segunda avisa e fica somente leitura até a pessoa recarregar; assim não há "último a gravar apaga o outro". | — | Nenhuma. | RF-18 | Confirmada |
| RN-76 | **Risco de perda no iPhone.** No Safari do iPhone, dados de um site não instalado podem ser apagados após cerca de 7 dias sem uso, e o pedido de armazenamento persistente pode ser negado (segundo a revisão de arquitetura; confirmar em fonte oficial na construção). O app: (a) recomenda instalar na Tela de Início no primeiro uso em iOS; (b) pede armazenamento persistente quando possível e mostra se foi concedido; (c) mantém o lembrete de exportar (RN-72) como requisito Must. O risco D-10 é, portanto, mais grave no iPhone e a pessoa deve saber disso. | — | Nenhuma. | D-10, D-27; RF-18, RF-20, RF-24 | Proposta (D-27) |

### Subrotina e lembretes (8 regras: RN-77 a RN-84; acrescentadas por D-38, não alteram a contagem de 53 acima)
| ID | Regra | Exemplo | Exceções | Origem | Estado |
|---|---|---|---|---|---|
| RN-77 | **Subrotina** = lista de checagem ligada a um tipo de rotina, existente para todos os tipos. Item = título de 1 a 80 caracteres, sem duração. Limite (hipótese): 30 itens por tipo; ao atingir, avisa e oferece remover ou exportar, sem descartar em silêncio. | Trabalho: "fazer tarefa X". | Nenhuma. | D-38; RF-25 | Confirmada (conceito); limite = hipótese |
| RN-78 | Item tem estado pendente ou feito; marcar e desfazer a marcação são livres. Ordem manual (subir/descer ou arrastar). A subrotina **não** é por semana: itens e estados persistem entre semanas até a pessoa apagar. Não há reinício automático; "desmarcar todos" é ação manual com confirmação. Remover tipo (RN-42) move os itens para o tipo escolhido, respeitando RN-77 (excedente pede escolha). | Segunda seguinte: item feito segue feito. | Nenhuma. | D-38; RF-25 | Confirmada |
| RN-79 | Criação por texto ou voz: "dentro de <tipo>: item, item e item" (separadores vírgula, ponto e vírgula, "e"). Cada item vira um cartão de revisão (RF-05); nada grava antes de confirmar (1 passo de desfazer, RN-64). Tipo ausente ou desconhecido: pergunta. Texto acima de 80 caracteres: pergunta como abreviar. Vocabulário fechado (hipótese, como RN-15). Equivalente manual sempre disponível. | "dentro de Trabalho: fazer tarefa X, falar com fulano, mandar email para xpo" = 3 itens. | Nunca chuta o tipo. | D-38; RF-26 | Proposta (hipótese de vocabulário) |
| RN-80 | **Quando lembrar.** Um lembrete só existe se: (a) a configuração do tipo está ligada; (b) há ao menos 1 item pendente; (c) existe um bloco ativo daquele tipo (fixo ou sessão da semana atual) cujo início <= agora < fim, no relógio do aparelho. Dispara ao entrar no bloco e a cada intervalo (padrão 30 min) contado do início do bloco, e para quando qualquer condição deixar de valer. Dois blocos do mesmo tipo sobrepostos geram um único lembrete. Tipos diferentes ativos juntos geram um lembrete por tipo, agrupados. | Trabalho 09:00-18:00: 09:00, 09:30... | Tarefas do dia (RN-50) não geram lembrete. | D-38; RF-27 | Confirmada (30 min, condição); detalhe = hipótese |
| RN-81 | **Configuração.** Por tipo: ligado/desligado (padrão ligado) e intervalo entre 15, 30, 45 ou 60 min (padrão 30). Valores ficam nos dados do aparelho e entram na exportação (RN-71). | Desligar Estudos. | Nenhuma. | D-38; RF-28 | Confirmada (ligar/desligar e ajuste); lista de intervalos = hipótese |
| RN-82 | **Limitação técnica (hipótese a verificar na arquitetura, área 4).** O app não tem servidor, logo não há push. Notificação do navegador (Notification API, service worker) só é confiável com o app aberto ou instalado; no iPhone exige PWA instalado na Tela de Início e permissão; com o app fechado o lembrete pode não chegar. **Comportamento degradado obrigatório:** o lembrete aparece dentro do app ao abrir ou voltar ao primeiro plano (no máximo 1 por intervalo, sem acumular perdidos) e, quando o navegador permitir, em badge com a contagem de pendentes; sem badge, contagem no ícone do tipo. Nunca prometer alarme com o app fechado nem marcar como verificado sem teste no aparelho. | iPhone no Safari comum: só lembrete dentro do app. | Nenhuma. | D-38; RF-27, RF-29 | Hipótese |
| RN-83 | **Fora do MVP (futuro):** duração por tarefa, cronômetro e tempo gasto. O MVP é só checklist. | — | — | D-38; RF-25 | Confirmada |
| RN-84 | Itens, estados, ordem e configurações da subrotina fazem parte da exportação e da ida e volta (RN-71) e do "apagar todos os meus dados" (D-32). Contam para o armazenamento (RN-73). | — | — | D-38, D-32; RF-19, RF-25 | Confirmada |

## Casos limite e conflitos conhecidos
- **Semana sem nenhum espaço:** todas as sessões vão para "Não coube", com sugestões (RN-22); o app não falha.
- **Fixo que ocupa o dia inteiro** (00:00-24:00): o dia fica indisponível para sessões (RN-01 aceita o fim 24:00).
- **Pedido com duração maior que qualquer lacuna:** vai para "Não coube" com sugestão de dividir (RN-14, RN-22).
- **Frase com vários itens** ("trabalho seg a sex 9h às 18h, academia 1h 3 vezes por semana"): separada em itens independentes; cada um é confirmado (até 50, RN-73).
- **Mesma atividade informada duas vezes:** detectada por nome e tipo iguais; pede confirmação para mesclar ou duplicar.
- **Horários ambíguos ("às 6", "10 da noite"):** regidos por RN-34; nunca por faixa do dia ativo.
- **Dia da semana atual:** propor para a semana visível inclui hoje, mas horários já passados de hoje não recebem sessões novas (RN-06).
- **Horário de verão/fuso do aparelho:** itens permanecem na hora do relógio (RN-08); risco aceito.
- **Perda de dados por limpeza do navegador ou por iOS:** D-10, RN-72, RN-76.
- **Voz indisponível, sem rede ou com permissão negada:** digitação completa (D-06, RN-70).

## Glossário do domínio
| Termo | Significado |
|---|---|
| Rotina | Conjunto de compromissos fixos e atividades da pessoa, organizados por tipo. |
| Compromisso fixo (fixo) | Bloco recorrente semanal que não muda sozinho (trabalho, faculdade, almoço). |
| Atividade a encaixar | O que a pessoa quer fazer na semana (academia, estudar), com duração e frequência, ainda sem horário. |
| Sessão | Uma ocorrência concreta de uma atividade num dia e horário de uma semana. |
| Proposta | Conjunto de sessões que o app sugere para os horários livres. |
| Semente | Número da alternativa de proposta da semana (0 = original). |
| Travar (fixar aqui) | Impedir que o app mova uma sessão ao montar ou propor de novo. |
| Não coube | Lista de sessões que o app não conseguiu alocar, com o motivo. |
| Janela preferida | Faixa de horário em que a pessoa prefere uma atividade; restrição só com "só/somente/apenas/exclusivamente". |
| Dia ativo | Faixa do dia em que sessões podem ser propostas (padrão 06:00-22:00). |
| Intervalo mínimo | Folga mínima entre blocos vizinhos. |
| Semana materializada | Semana gravada com snapshot dos fixos, por ter proposta, edição, aceitação ou supressão. |
| Ajuste | Operação de RN-28 que conta para H2. |
| Tarefa do dia | Item curto e pontual ligado a uma data, fora do cálculo de sessões. |
| Tipo de rotina | Categoria (Estudos, Treino, Trabalho...) com cor, ícone e janelas padrão. |
| Interpretador | Componente local por regras que converte texto em itens estruturados. |
| Semana aceita | Semana marcada como planejada; base das métricas D-08 e H2. |
