# Revisão da Área 1 (Negócio e mercado) — project-delivery

> Revisor: project-delivery · Data: 2026-12-20 · Rodada 1
> Escopo: PRODUCT_BRIEF, MARKET_RESEARCH, COMPETITOR_ANALYSIS, BUSINESS_VALIDATION (lidos após AREA_HANDOFF e USER_DECISIONS). Documentos revisados não foram editados.

## Checklist
| Item | Resultado |
|---|---|
| Completude (seções do template presentes) | OK nos 4 documentos |
| Ausência de placeholders | OK; nenhum "TODO/TBD" encontrado |
| Separação fato/hipótese/desconhecido | Parcial: ver G2, M1, M2 |
| Dados não inventados | Parcial: ver G1, G3 |
| Coerência com o produto (web mobile-first, gratuito, IA local offline, dados no navegador, uso pessoal) | Parcial: ver G3, M3 |

## Problemas graves
- **G1. Dado do usuário sem origem rastreável.** O PRODUCT_BRIEF (tabela de personas) afirma "trabalho seg–sex 9h–18h". Essa informação não está em USER_DECISIONS nem nas falas da pessoa registradas neste projeto. Pode ser dado inventado. Cite a fonte (fala da pessoa) ou troque por "rotina fixa, horários a informar".
- **G2. Dado do IBGE apresentado como fato verificado sem ter sido aberto, e com interpretação inflada.** MARKET_RESEARCH diz "celular é o principal dispositivo de acesso" e lista a estatística em "Fatos verificados", mas as fontes 1 e 2 foram acessadas "via resumo de busca" (não a página). A estatística (99,5% dos domicílios com internet têm celular usado para acessar) mede presença do celular, não que seja o "principal" dispositivo. Corrija a redação, marque a verificação como parcial e retire o item de "Fatos verificados" ou ressalve-o ali. O mesmo vale para o preço do Structured, obtido "via resumo de busca" e com valores conflitantes entre listagens.
- **G3. Diferencial "gratuito, sem conta, offline" sustentado sem verificar os concorrentes nesses pontos.** COMPETITOR_ANALYSIS não verificou se Todoist, Google Agenda ou Structured funcionam offline ou sem conta (a coluna "exige conta" é hipótese ou está ausente). Além disso, Todoist, Reclaim, Structured e Google têm camada gratuita, então "ser gratuito" sozinho não diferencia, como o PRODUCT_BRIEF sugere. Reescreva o diferencial como hipótese e liste "offline e sem conta nos concorrentes" em Desconhecido.
- **G4. D-08 pendente e metas numéricas indefinidas bloqueiam a aprovação do critério de sucesso.** O limiar "3 de 4 semanas" está só proposto; as metas de H2, H3 e do percentual de propostas aceitas estão em branco. Isso é aceitável como pendência, mas precisa estar escrito como bloqueio para o gate (pergunta à pessoa) e não apenas como "a definir". Registre-o na seção de pendências do handoff com responsável (a pessoa).

## Problemas menores
- **M1.** MARKET_RESEARCH, "Hipóteses": diz que a LGPD "não se aplica de forma relevante", enquanto o corpo diz que a rotina é dado pessoal e que a LGPD exigiria análise com outros usuários. Alinhe: é hipótese não analisada, sem afirmar aplicabilidade; análise formal fica para segurança/privacidade.
- **M2.** COMPETITOR_ANALYSIS: o Motion tem "plan is not available" e "trial sem duração informada" em célula de preço. Esclareça que o preço pode estar desatualizado (estado desconhecido) e padronize a coluna "Fonte" para indicar quais linhas foram lidas direto e quais via resumo.
- **M3.** Atribuição de D-04: o texto da decisão diz "dita pela pessoa", mas a pessoa pediu "IA local leve, offline, grátis"; "interpretador por regras" é solução proposta pela Factory. PRODUCT_BRIEF e BUSINESS_VALIDATION escrevem "decisão da pessoa" para o custo de IA. Separe: requisito (pessoa) e solução (Factory, a confirmar).
- **M4.** BUSINESS_VALIDATION, unit economics: "Custo de lojas R$ 0" e "armazenamento R$ 0" são decisões, ok, mas "viável com ressalvas" é conclusão sem critério explícito de viabilidade. Diga que a viabilidade é técnica/custo e não de mercado.
- **M5.** MARKET_RESEARCH cita 95% em 2025 só pelo título (403); o texto de corpo usa como contexto de acesso. Mover para Desconhecido ou marcar "não verificado".
- **M6.** PRODUCT_BRIEF: a persona extensível (outras pessoas) e a frase "Hoje ela faz essa conta de cabeça" estão escritas no presente como relato; estão marcadas como hipótese só no restante. Marque "(hipótese)" na primeira.

## Tabela de resolução
| ID | Status | o que mudou |
|---|---|---|
| G1 | Resolvido | "Seg–sex 9h–18h" marcado como exemplo dado pela pessoa no pedido (não dado de pesquisa); horários de faculdade/curso "a informar" |
| G2 | Resolvido | IBGE reescrito como verificação parcial (resumo de busca), mede presença do celular, não "principal"; saiu de Fatos verificados; dado 2025 e preços do Structured como não verificados/conflitantes |
| G3 | Resolvido | Verificados Todoist (grátis; offline exige login prévio), Google Agenda (offline web, sem criar/editar), Reclaim (calendário Google, offline sem fonte), Structured (conta/offline sem fonte); "gratuito" deixou de ser diferencial, que passou a hipótese de combinação; offline/sem conta nos concorrentes em Desconhecido |
| G4 | Resolvido | Pessoa decidiu: D-08 (3 de 4 semanas, persona única), D-09 (H2 até 3 ajustes; H3 80%), D-10 (risco aceito, exportar/importar); registrado em BUSINESS_VALIDATION e PRODUCT_BRIEF |
| M1 | Resolvido | LGPD em MARKET_RESEARCH virou hipótese não analisada, sem afirmar aplicabilidade |
| M2 | Resolvido | Motion: preço possivelmente desatualizado; coluna Fonte indica leitura direta ou via resumo |
| M3 | Resolvido | Requisito (pessoa) separado da solução por regras (Factory, a confirmar) no BRIEF e na VALIDATION |
| M4 | Resolvido | Viabilidade declarada como técnica/de custo, não de mercado |
| M5 | Resolvido | 95% de 2025 marcado como não verificado e movido para Desconhecido |
| M6 | Resolvido | "Hoje ela faz essa conta de cabeça" reescrito como hipótese |
