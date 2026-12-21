# Revisão de QA — Área 2 (PRD e Regras de negócio) — RotinaFácil

> Revisor: `qa-testing` · 2026-12-20 · Escopo: `docs/discovery/PRD.md`, `docs/requirements/BUSINESS_RULES.md` (lidos antes: `AREA_HANDOFF.md`, `USER_DECISIONS.md`). Nenhum documento foi editado.
> Visão geral: a maioria dos RFs tem critério Dado/Quando/Então ou exemplos concretos, o que é bom. Os problemas abaixo impedem escrever testes sem adivinhar o resultado esperado.

## Problemas graves (bloqueiam a aprovação da Área 2)

**G1. RN-14 se contradiz e o exemplo do RF-04 não tem resultado esperado único.**
- RN-14 diz "sessões de até 90 min", mas o mesmo texto e o exemplo dizem "2 h = 1 sessão de 120 min se couber".
- A frase "Total acima de 90 min por dia nunca é concentrado em mais de uma sessão por dia" é ilegível.
- RF-04 define "estudar 2h por semana" como "1 ou mais sessões conforme RN-14". Um teste não consegue dizer o que é certo.
- Falta o caso em que o total excede o máximo possível: RN-11 limita a 1 sessão por dia, então 7 sessões x 90 min = 630 min por semana. E "estudar 15h por semana"?
- Correção: definir o algoritmo de divisão (tabela entrada -> saída) e o comportamento acima do teto.

**G2. RN-12 contradiz RN-13 sobre "de manhã".**
- RN-12 diz que "De manhã" restringe a 06:00-12:00. RN-13 diz que janela é preferência e só "somente" restringe. RF-04 usa "de manhã" como janela.
- Resultado esperado de "academia de manhã" sem vaga pela manhã: Não coube (RN-12) ou 18:30 fora da preferência (RN-13)?
- Correção: um único texto, mais a lista fechada de palavras que viram "só".

**G3. Arredondamento (RN-02) contradiz a validação (RF-06) e RN-10.**
- RN-02 arredonda horário e duração com aviso (para cima, no caso da duração). RF-06 manda "validar múltiplos de 15" com erro por campo. RN-10 recusa duração menor que 15 min ("Ler 5 minutos" -> pede 15 ou mais).
- Não está definido quando arredonda e quando recusa, nem se isso muda entre o interpretador e o formulário.
- O arredondamento do fim de fixo e o do início podem gerar duração zero (ex.: 9h05-9h10 -> 09:00-09:15 ou 09:00-09:00?).
- Correção: tabela de decisão com casos limite (9h07, 9h08, 9h10, fim igual ao início, 5 min, 8h01).

**G4. A métrica "100% dos fluxos RF-01 a RF-19 em modo avião" contradiz RF-02.**
- Voz pode depender de rede (RN-70 admite isso). A métrica também engloba RF-19, em que "baixar arquivo" no iPhone pode ter restrições.
- Correção: excluir RF-02 explicitamente e listar os fluxos verificados offline. Dizer como a automação simula modo avião no PWA (service worker).

**G5. Requisitos não funcionais não mensuráveis ou sem referência.**
- "Celular de referência" (RF-08, NFR, métricas) não está definido: modelo, CPU, versão do Chrome e do Safari. O mesmo vale para "recentes".
- "Carregamento inicial leve (alvo a definir)" não tem número. "Texto escalável", "legível em 360 px" (RF-13) e "muito visual" (RF-13/14) são subjetivos.
- O alvo de 200 ms / 1 s é uma hipótese: sem aparelho e sem tamanho de entrada (30 sessões, quantos fixos?), o teste não é reproduzível.
- Correção: definir aparelho e navegador de referência, o cenário de carga (fixos x sessões) e o orçamento de tamanho do app, ou marcar tudo como "meta não bloqueante". Tornar o critério visual verificável (sem rolagem horizontal em 360 px, contraste calculado, alvo de toque >= 44 px).

**G6. A contagem de ajustes (RN-26 / H2) é ambígua e a métrica fica dependente dela.**
- Não está definido se "Propor de novo" conta como ajuste. Também não está definido o que acontece com mover a mesma sessão duas vezes, ou com desfazer (RF-17): decrementa?
- "Desde a primeira proposta" não diz o que vale após a semana aceita voltar a ser editada.
- O estado diz "Confirmada (metas)", mas a contagem é proposta. Isso fixa uma meta mensurável sobre uma regra não confirmada (D-09 vs RN-26).
- Correção: tabela ação -> conta/não conta, com casos de desfazer, travar e mover duas vezes.

**G7. A regra de horários ambíguos existe só em "Casos limite", sem RN e sem teste.**
- "1 a 5 = tarde, 6 = 06:00, 7 a 11 = manhã" não cobre 12, 13+, 0, nem "às 10 da noite" ou "às 6 da tarde".
- Também não cobre o conflito com o dia ativo: "às 10" pode ser 22:00?
- RF-03 só lista exemplos com "9h" e "meio-dia". H3 depende dessa regra para medir 80%.
- Correção: virar uma RN com tabela de tokens (hora x marcador de período) e adicionar ao RF-03/RF-04 uma lista de frases de teste. O conjunto de frases em arquivo versionado já é prometido nos NFR, mas não está previsto como entregável.

## Problemas menores

- **M1. Rastreabilidade RF -> RN incompleta.**
  - RF-08 cita "RN-10 a RN-24", mas depende também de RN-03, RN-06 e RN-07, que estão fora da faixa.
  - RF-10 não cita RN-07 (intervalo vira aviso no ajuste manual).
  - RF-21 cita RN-21 sem motivo claro.
  - RF-01 impõe 1-2000 caracteres e RF-20 "indicador de versão", e nenhuma RN os sustenta nem tem critério.
  - RN-52 (reordenar tarefas) não tem critério em RF-15.
  - RN-08 só é citada por RF-21.
- **M2. Numeração e contagem.** O handoff diz "RN-01..RN-72", mas existem 41 regras (há lacunas: RN-09, 15-19, 27-29, 34-39 etc.). Corrigir o handoff ou documentar que as lacunas são intencionais.
- **M3. Dependência de prioridade.** RF-10 (Must) exige que "sessões travadas não mudam ao propor de novo", mas "propor de novo" é RF-11 (Should). RF-12 (Must) fala de janelas editáveis, e a edição está em RF-21 (Should). Definir o mínimo Must testável.
- **M4. RN-62 tem exemplo errado.** "Trabalho passa a 8h-17h30: sessões às 17:45 viram conflitadas". Encurtar o fim para 17:30 libera o 17:45. O caso correto é um fixo que aumenta.
- **M5. RN-21 não tem oráculo testável.** "Mais espaçados possível" e "preferir dias com menos carga" não têm fórmula. A promessa de determinismo (RF-08) exige uma ordem total, com desempate completo e exemplos numéricos (ex.: academia 3x -> seg/qua/sex 18:30).
- **M6. RF-19 "dados idênticos".** Falta definir o que entra na igualdade: IDs, timestamps, contadores de RF-23 ("podem ser incluídos"), histórico de desfazer (fora, RN-64). O lembrete de 4 semanas e o "desligável" (RN-72) não têm critério. RN-71 "aceita versões anteriores" não tem fixture no MVP, que só tem a v1.
- **M7. RN-53 sem critério de aviso.** "Avisar antes" de apagar concluídas após 90 dias não diz com quanta antecedência nem como testar (relógio simulado). O texto "(marcado como proposta)" dentro da regra é confuso.
- **M8. RN-60 "só esta ocorrência" na semana visível.** Falta o resultado esperado ao navegar para a semana seguinte (reaparece?) e em "Montar semana" depois da remoção. Sessões são geradas por semana e fixos recorrem: o modelo de dados não está claro.
- **M9. Fim 24:00.** O caso limite aceita "24:00" como fim, mas RN-01 e a validação de RF-06 não o mencionam. Também falta o caso "das 22h à meia-noite" no RF-03.
- **M10. Meta H3 sem amostra.** "80% das frases" não tem tamanho mínimo da amostra. Com 5 frases, 4/5 passa. D-08 ("3 de 4 semanas seguidas") não diz se a janela é deslizante.
- **M11. Vocabulário de frequência e prioridade.** RF-04 só traz 2 palavras de prioridade ("importante", "se der") e nenhuma lista de formas de frequência ("2x", "duas vezes", "diariamente"). Sem lista, o aceite do RF-04 não é testável além dos exemplos.
- **M12. Dependência de decisões pendentes.** D-11..D-22 e D-07 estão pendentes e quase todas as RNs são "Proposta". Os números dos testes (15 min, 06-22, 90 min, 10 tipos, 80 caracteres) mudam se a pessoa alterar uma decisão. Marcar nos casos de teste quais dependem de qual D-xx.
- **M13. Sobreposição de fixos (RN-05c).** A detecção de "duplicado" (mesmo tipo e horário idêntico) está só em RN-05. O RF-07 diz "nenhum ajuste sobrepõe fixo" e não menciona fixo sobre fixo.

## Tabela de resolução

| ID | Resolvido | o que mudou |
|---|---|---|
| G1 | Resolvido | RN-14 reescrita com algoritmo e tabela (30 a 900 min); teto de 90 min só na divisão automática; acima de 7 sessões (630 min) pergunta; "2h/semana" = 2x60 (D-23); RF-04 e exemplos corrigidos; frase ilegível removida. |
| G2 | Resolvido | RN-12 só define janela como preferência; RN-13 define restrição pela lista fechada "só, somente, apenas, exclusivamente"; RF-04 e RF-09 com os dois resultados esperados ("de manhã" sem vaga = fora da preferência; "só à noite" sem vaga = Não coube). |
| G3 | Resolvido | RN-02: um comportamento (interpretador arredonda com aviso; formulário só oferece múltiplos; importação inválida rejeita) e tabela com 9h07, 9h08, 9h10, 8h01, 9h53, início = fim, 5 min, 20 min, 9 h; RN-10 alinhada (sobe a 15 min, recusa acima de 8 h); RF-06 sem ramo de rejeição. |
| G4 | Resolvido | Métrica de offline exclui RF-02 explicitamente e lista os fluxos (RF-01, RF-03 a RF-19, RF-21 a RF-24); verificação por offline simulado do navegador de teste mais modo avião manual; exportação no iPhone com verificação manual. |
| G5 | Resolvido | Aparelho de referência definido (Android de entrada com Chrome atual, 360 px, registrando modelo e versões); cenário de carga; metas de tempo não bloqueantes sem benchmark inventado; tamanho inicial "desconhecido, medir"; critérios visuais verificáveis (sem rolagem horizontal, 44 px, 12 px, contraste AA calculado). |
| G6 | Resolvido | RN-28 nova com tabela ação -> conta (mover duas vezes = 2; travar, propor de novo = 0; desfazer desconta); contagem congelada na aceitação (RN-26); RN-26 e RN-28 separadas; contagem marcada como Proposta (D-25 pendente) e a meta como Confirmada (D-09). |
| G7 | Resolvido | RN-34 com tabela de tokens (24 h, meio-dia, marcadores, 12, 0, "10 da noite", "6 da tarde", intervalo, dedução única, perguntas); corpus RN-35 como entregável e critério de aceite de RF-03/RF-04; exemplos adicionados ao RF-03. |
| M1 | Sim | Coluna de regras do PRD refeita; todas as 53 RN são citadas por ao menos um RF (RF-08 inclui RN-03/06/07/09; RF-10 inclui RN-07; RF-21 sem RN-21; RN-73 sustenta RF-01; RN-74 sustenta RF-20; RN-52 em RF-15; RN-08 em RF-13/14/21). |
| M2 | Sim | Contagem real: 53 regras; IDs agrupados por tema e não contíguos de propósito (para não quebrar referências em USER_DECISIONS); documentado em BUSINESS_RULES e no handoff. |
| M3 | Sim | RF-08 já recalcula só não travadas (Must); "Propor de novo" (Should, RF-11) é só a alternativa; janelas editáveis passaram para RF-12 (Must), RF-21 (Should) mantém os padrões. |
| M4 | Sim | Exemplo de RN-62 corrigido (fixo aumenta de 9h-18h para 9h-19h). |
| M5 | Sim | RN-21 com chave lexicográfica completa e dias-alvo; exemplo numérico no PRD RF-08 (seg, qua, sex 18:00). |
| M6 | Sim | RN-71 define "idêntico"; contadores incluídos; histórico excluído; RN-72 com critério de teste do lembrete (14 dias, relógio simulado); "preparado para migrar" no lugar de "aceita anteriores". |
| M7 | Sim | RN-53: aviso a 7 dias na tela inicial, remoção só ao abrir o app, teste com relógio simulado; texto confuso removido. |
| M8 | Sim | RN-65 e RF-16: após "só esta ocorrência", a semana seguinte mostra o item de novo; semanas derivadas do modelo. |
| M9 | Sim | RN-01 aceita fim 24:00; RF-06 e RF-03 incluem o caso; exemplo "das 22h à meia-noite". |
| M10 | Sim | RN-35: amostra mínima de 20 frases reais e definição de "entendida"; D-08 lida como janela deslizante (em D-25, pendente). |
| M11 | Sim | RN-15 com vocabulário fechado de frequência e prioridade; RF-04 referencia a lista. |
| M12 | Sim | Regras ligadas a D-11..D-23 confirmadas; novas ligadas a D-25..D-29 pendentes e marcadas "Proposta"; o corpus de teste registra o D-xx de cada caso (RN-35, NFR Testabilidade). |
| M13 | Sim | RN-05(d) e RF-07 cobrem fixo sobre fixo e duplicado; lacunas por união (RN-09). |
