# Product Brief — RotinaFácil

> Departamento: `business-product` · Criado em 2026-12-20 · Factory v0.4.1
> Origem: descrição da própria pessoa no chat (não há material do Idea Lab). Tudo que não está marcado como fato é hipótese.

## Problema
Do ponto de vista de quem usa: a pessoa tem uma rotina fixa (trabalho, faculdade ou curso) e quer encaixar coisas novas (academia, estudo, tarefas do dia a dia), mas não sabe onde cabem. Hoje ela provavelmente faz essa conta de cabeça ou ajustando uma agenda genérica (hipótese, não verificada), o que seria trabalhoso e frágil: um compromisso novo exigiria reavaliar a semana inteira.

- Frequência: toda semana (hipótese, baseada no relato da pessoa).
- Custo de não resolver: coisas que a pessoa quer fazer (treino, estudo) não acontecem ou ficam espremidas (hipótese; sem medição).
- Fonte do problema: relato da própria pessoa, que é a única usuária prevista. Não houve entrevistas (ver `BUSINESS_VALIDATION.md`).

## Público-alvo e personas
| Persona | Contexto | Dor principal | Como resolve hoje |
|---|---|---|---|
| Pessoa única (autora/testadora) — persona principal | Uso pessoal, no celular; rotina fixa; exemplo dado pela pessoa no pedido: trabalho de segunda a sexta, 9h às 18h (exemplo, não dado de pesquisa), mais faculdade/curso (horários a informar) | Encaixar academia, estudo e tarefas nos horários livres sem refazer a conta toda vez | Hipótese: cabeça, agenda do celular, anotações (não verificado) |
| Estudante/trabalhador com rotina fixa — persona extensível (hipótese, não validada) | Mesmo perfil, outras pessoas | Idem | Hipótese: Google Agenda, apps de tarefas, papel |

Não há público externo definido: o produto é de uso pessoal e gratuito.

## Proposta de valor e diferenciais
- Descrever a rotina em linguagem natural (texto ou voz) em vez de preencher formulários e blocos um a um.
- O app reserva os compromissos fixos e **propõe** horários livres; a pessoa ajusta até a rotina caber.
- Rotinas separadas por tipo (estudos, treino etc.), com visão visual de semana e dia.
- Funciona offline, sem conta, sem custo e sem enviar dados a servidor: a interpretação é local por regras (solução proposta pela Factory, a confirmar na arquitetura) e os dados ficam só no navegador do aparelho.
- Diferencial frente aos concorrentes (hipótese): "gratuito" sozinho não diferencia, pois Todoist, Reclaim, Structured e Google têm camada gratuita. A hipótese de diferencial é a combinação descrever a rotina em linguagem natural + proposta de horários livres + sem conta + dados só no aparelho + offline desde o primeiro uso (detalhes e o que foi verificado em `COMPETITOR_ANALYSIS.md`). Não é um diferencial de "IA mais inteligente": o interpretador por regras é deliberadamente simples.

## Monetização e precificação (hipótese inicial)
Nenhuma. Produto gratuito, de uso pessoal, sem pagamentos, sem anúncios e sem plano pago (decisão da pessoa, D-02). Custo de IA zero: o requisito é da pessoa ("IA local, leve, offline, grátis"); o interpretador por regras é solução proposta pela Factory (D-04, a confirmar na arquitetura). Custo de operação esperado: zero (ver `BUSINESS_VALIDATION.md`). Não há preço a aprovar.

## Escopo do MVP
Em uma frase: uma mini agenda inteligente, mobile-first e offline, em que a pessoa descreve em texto ou voz seus compromissos fixos e o que quer encaixar, recebe propostas de horários livres e ajusta até caber.

- **Dentro:**
  - entrada por texto, com voz (Web Speech API do navegador) como alternativa;
  - interpretação local por regras de compromissos fixos recorrentes e de itens a encaixar (duração, frequência semanal);
  - proposta de horários livres e ajuste manual;
  - rotinas separadas por tipo;
  - visão de semana e dia;
  - tarefas do dia a dia fora dos horários fixos (primeiro momento);
  - dados apenas no navegador do aparelho; instalável como PWA.
- **Fora (por ora):** contas e login, sincronização entre aparelhos, backend, pagamentos, notificações push, integração com Google Agenda e outros calendários, compartilhamento, IA em nuvem, apps nativos, hospedagem paga.

## Métricas de sucesso
- Critério principal (decisão da pessoa): **uso pessoal contínuo** — a pessoa continua abrindo o app para planejar a semana.
- Limiar mensurável (D-08, confirmado pela pessoa): usar o app para montar/ajustar a semana em pelo menos 3 de 4 semanas consecutivas. Persona única = a própria pessoa. Como os dados ficam só no aparelho, a medição é por autorrelato ou contador local, sem telemetria.
- Qualidade da proposta (D-09, confirmado): agenda aceita com no máximo 3 ajustes (H2); ao menos 80% das frases da rotina da própria pessoa entendidas pelo interpretador (H3).
- Risco aceito (D-10): dados só no navegador podem se perder ao limpar o navegador ou trocar de aparelho; mitigação: exportar/importar arquivo, sem custo.

## Evidências
| Afirmação | Tipo (fato / hipótese / premissa / desconhecido) | Fonte e data |
|---|---|---|
| A pessoa quer um app web mobile-first, gratuito, para uso pessoal, com IA local e offline | Fato (requisito dito pela pessoa) | Chat com a pessoa, 2026-12-20 |
| O problema (encaixar rotina nos horários livres) é recorrente e relevante | Hipótese | Relato da própria pessoa; sem entrevistas |
| Apps existentes não resolvem de graça, sem conta e offline | Hipótese parcial: há camadas gratuitas; offline/sem conta só verificado em parte | `COMPETITOR_ANALYSIS.md` |
| "Trabalho seg–sex 9h–18h" | Exemplo dado pela pessoa no pedido, não dado de pesquisa | Chat com a pessoa, 2026-12-20 |
| A Web Speech API pode enviar áudio a servidor em alguns navegadores e não é Baseline | Fato | MDN, acesso em 2026-12-20 |
| Quantas pessoas além da autora teriam esse problema | Desconhecido | — |
