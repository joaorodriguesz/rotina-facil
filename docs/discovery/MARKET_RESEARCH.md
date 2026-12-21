# Pesquisa de mercado — RotinaFácil

> Departamento: `business-product` · Criado em 2026-12-20 · Consulta às fontes em 2026-12-20
> Não invente dados de mercado. Todo número precisa de fonte e data.
> Contexto: produto de uso pessoal e gratuito. Não há objetivo de mercado nem de receita; esta pesquisa serve para contextualizar, não para dimensionar um negócio.

## Tamanho e segmento do mercado
**Não dimensionado (desconhecido).** Não foi encontrada, nesta pesquisa, fonte confiável sobre o número de usuários de apps de planejamento de rotina no Brasil, e não foi estimado nenhum TAM/SAM/SOM. Como o produto é de uso pessoal sem monetização, o tamanho de mercado não é critério de decisão.

Contexto de acesso (fatos, com ressalva de fonte):
- Segundo resumos de busca do IBGE (PNAD Contínua TIC), o celular era usado para acessar a internet em 99,5% dos domicílios com internet, em 2021 e em 2019 (verificação parcial: páginas não abertas, só resumo). Isso mede a presença do celular entre os meios de acesso, não que seja o "principal" dispositivo; é um indício a favor do mobile-first, não prova.
- 95% dos domicílios com internet em 2025: não verificado (a página retornou 403; só o título foi visto). Fica em Desconhecido.

## Tendências relevantes
- Planejadores com IA e "auto-agendamento" são oferta paga de peso: Motion e Reclaim vendem agendamento automático de tarefas no calendário (preços em `COMPETITOR_ANALYSIS.md`). Fato verificado nas páginas de preço.
- Voz no navegador: a Web Speech API (`SpeechRecognition`) tem disponibilidade limitada (não é Baseline) e, em alguns navegadores, usa reconhecimento em servidor por padrão, portanto não funciona offline a menos que se exija reconhecimento local (`processLocally`). Isso afeta a promessa de "offline" para a voz: a digitação precisa ser sempre uma alternativa completa. Fonte: MDN, 2026-12-20.
- Se há tendência de IA local em navegador relevante para este caso: desconhecido (não pesquisado; é tema da Área de arquitetura).

## Comportamento e disposição a pagar do público
**Desconhecido** para o público brasileiro. Referência de preços praticados por concorrentes (fato), útil só como ponto de comparação: Todoist Pro US$ 5/mês anual; Sunsama US$ 17/mês anual; Motion US$ 19/mês; Reclaim Starter US$ 10/mês anual; Structured Pro com valores variando por loja (obtidos via resumo de busca, conflitantes entre listagens: tratar como não confirmados). Em moeda americana; não há preços em reais verificados. Como o produto é gratuito, disposição a pagar não é critério.

## Regulação e restrições do setor
- Dados pessoais: os dados (rotina, horários) ficam só no aparelho e não são enviados a servidor pelo app; mesmo assim, a rotina de uma pessoa é dado pessoal. Se um dia houver outros usuários ou sincronização, a LGPD passa a exigir análise (hipótese; avaliação formal é da Área de segurança/privacidade).
- Voz: se o navegador usar reconhecimento em servidor, o áudio sai do aparelho por decisão do navegador, não do app. O app deve avisar isso à pessoa (recomendação; decisão de UX é de outra área).
- Plataformas: sem app nas lojas, não há regras de loja nem comissões aplicáveis (D-01, só web).
- Hospedagem: ainda não definida (D-07 pendente); qualquer conta ou custo exige "sim" explícito.

## Fontes
| # | Fonte (link) | Data de acesso | O que sustenta |
|---|---|---|---|
| 1 | https://agenciadenoticias.ibge.gov.br/pt/agencia-noticias/34954-internet-ja-e-acessivel-em-90-0-dos-domicilios-do-pais-em-2021.html | 2026-12-20 (via resumo de busca) | Celular em 99,5% dos domicílios com internet, 2021 |
| 2 | https://agenciadenoticias.ibge.gov.br/agencia-sala-de-imprensa/30521-pnad-continua-tic-2019-internet-chega-a-82-7-dos-domicilios-do-pais.html | 2026-12-20 (via resumo de busca) | Celular em 99,5%, 2019 |
| 3 | https://agenciadenoticias.ibge.gov.br/pt/agencia-noticias/47410-internet-chega-a-95-de-domicilios-do-pais-em-2025.html | 2026-12-20 (página retornou 403; só o título) | Internet em 95% dos domicílios, 2025 |
| 4 | https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition | 2026-12-20 | Disponibilidade limitada; reconhecimento em servidor por padrão; `processLocally` |
| 5 | https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API | 2026-12-20 | Controle de reconhecimento on-device |
| 6 | Páginas de preço dos concorrentes | 2026-12-20 | Ver `COMPETITOR_ANALYSIS.md` |

## Fatos verificados / Hipóteses / Desconhecido
- **Fatos verificados:** limitações da Web Speech API (MDN); preços de Todoist, Sunsama, Motion e Reclaim nas páginas, na data de consulta (Structured: não confirmado).
- **Verificação parcial (só resumo de busca):** celular presente em 99,5% dos domicílios com internet (2019, 2021, IBGE); não prova que seja o "principal" dispositivo.
- **Hipóteses:** a LGPD pode exigir análise se houver outros usuários ou sincronização; hoje, uso pessoal sem backend, aplicabilidade não analisada (análise formal é da Área de segurança/privacidade).
- **Desconhecido:** tamanho do mercado; disposição a pagar no Brasil; adoção de planejadores no segmento; dado de 2025 (95% de internet nos domicílios e uso de celular), não verificado.

## Desconhecidos e como descobrir
| Desconhecido | Como descobrir |
|---|---|
| Número de 2025 de celular como meio de acesso | Abrir o release completo do IBGE (PNAD Contínua TIC 2025) fora desta ferramenta |
| Tamanho de mercado de planejadores no Brasil | Só se houver intenção de público externo; relatório setorial pago ou dados de lojas |
| Se outras pessoas teriam a dor | Entrevistas com 5 a 10 pessoas com rotina fixa (fora do escopo atual) |
