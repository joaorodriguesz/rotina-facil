# Resumo de passagem entre áreas — RotinaFácil

> Criado em 2026-12-20. Cada área, ao fechar, acrescenta sua seção com **no máximo 15 linhas**: decisões, números-chave e onde está cada coisa.
> Os agentes das áreas seguintes leem este resumo primeiro e abrem só os documentos de que precisam.
> Economia de tokens: ver a skill `/saas-create`, seção "Economia de tokens".

## Área 1 — Negócio e mercado
- Produto: mini agenda inteligente mobile-first (PWA), pessoal, gratuita, offline; sem monetização nem pagamentos (D-02).
- Persona única: a própria pessoa. Sem entrevistas nem usuários reais: registrado como risco/limitação, nada de validação inventada.
- Critério de sucesso: uso pessoal contínuo; limiar sugerido (3 de 4 semanas) pendente em D-08.
- MVP: texto/voz -> interpretação local por regras -> proposta de horários livres -> ajuste; semana/dia; rotinas por tipo; dados só no aparelho.
- Fora do MVP: login, sincronização, backend, notificações push, integração com calendários, IA em nuvem, apps nativos.
- Custo esperado: R$ 0 (hospedagem ainda indefinida, D-07).
- Concorrentes (preços US$, 2026-12-20): Motion US$ 19-29/mês; Reclaim grátis limitado, US$ 10-15; Todoist grátis, Pro US$ 5; Sunsama US$ 17 sem grátis; Structured Pro variável. Google Agenda já agenda tarefas.
- Mercado: celular em 99,5% dos domicílios com internet (IBGE 2021); tamanho de mercado desconhecido, não estimado.
- Risco técnico-chave: Web Speech API tem disponibilidade limitada e pode usar servidor; digitação sempre completa.
- Onde: `docs/discovery/` (PRODUCT_BRIEF, MARKET_RESEARCH, COMPETITOR_ANALYSIS, BUSINESS_VALIDATION). Decisão nova: D-08 em `USER_DECISIONS.md`.

## Área 2 — Requisitos e regras
- PRD: 24 requisitos RF-01..RF-24 (corrigido após revisões de arquitetura e QA). Must: texto, interpretador, revisão, cadastro manual, reserva, montar semana, "Não coube", ajuste, tipos, semana, dia, tarefas, editar/remover, persistência, exportar/importar, PWA offline, lembrete de exportar (RF-24). Should: voz, propor de novo, configurações, onboarding, desfazer. Could: RF-23.
- Regras: 53 regras em `docs/requirements/BUSINESS_RULES.md`; IDs por tema, não contíguos (RN-01..09, 10..15, 20..28, 30..35, 40..43, 50..54, 60..66, 70..76). Confirmadas: D-11..D-23. Propostas (D-25..D-29): RN-15, 21, 27, 28 (contagem), 34, 35, 65, 72, 73, 76.
- Números-chave: grade 15 min (interpretador arredonda com aviso; formulário só oferece múltiplos), dia ativo 06-22, sessão 15 min a 8 h, divisão automática até 90 min ("2h/semana" = 2x60), máx. 7 sessões, 10 tipos, lembrete de exportar a cada 2 semanas.
- Proposta: gulosa e determinística, desempate fixo, "propor de novo" por semente; nunca remove fixos; o que não cabe vai a "Não coube". Janela = preferência; só vira restrição com "só/somente/apenas/exclusivamente".
- Interpretador nunca chuta (horário ambíguo pergunta, RN-34); corpus `tests/fixtures/interpreter-corpus.pt-BR.json` (60+ frases) a criar na construção.
- Dados: semanas são gravadas ao ter proposta/edição/aceitação; exportação JSON `schemaVersion` 1; voz é a única exceção a offline/privacidade (precisa de rede).
- Referência de testes: Android de entrada com Chrome atual, 360 px; metas de tempo (200 ms, 1 s) são alvos não bloqueantes, ainda sem medição.
- Pendente (pessoa): D-07 hospedagem; PWA, offline e voz exigem HTTPS ou localhost (G1 de arquitetura segue aberto). Decisões novas D-25..D-29 pendentes.
- Para UX: telas = entrada texto/voz, revisão, semana, dia, tarefas, Não coube, formulário, tipos, configurações, exportar/importar, lembrete, meu uso, onboarding/instalação iPhone.
- Para arquitetura: NFR detalhado ainda não escrito; formato JSON e interface do interpretador a definir.
