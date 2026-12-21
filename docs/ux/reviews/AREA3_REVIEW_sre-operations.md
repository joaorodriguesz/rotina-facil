# Revisão da Área 3 — sre-operations

> Revisor: `sre-operations` · 2026-12-20 · Uma rodada, checklist curto. Documentos revisados não foram editados.
> Lidos: AREA_HANDOFF, USER_DECISIONS (D-31..D-40), NFR completo, UX_UI_SPECIFICATION completa, PRD (RF-01..RF-29), RN-77..84; mockups por amostragem (07, 15, 20, 21, 22, 23, index; grep em todos) e screen-flow.drawio (contagem de telas/setas).
> Não verificado: contrastes, renderização dos mockups, conteúdo de cada seta do fluxo.

## Resultado do checklist
| Item | Resultado |
|---|---|
| NFRs verificáveis, com meta e método | Em geral sim (NFR-01..18 têm meta, como verificar, natureza); ressalvas G2, M1, M2 |
| Coerência com PRD/regras e restrições (offline, HTTPS/Pages, dados locais, notificações) | Boa na base; a subrotina (RF-25..29) ficou fora dos NFR (G2); pendências desatualizadas (G1) |
| Cobertura RF-01..RF-29 por tela | Todos os fluxos têm tela, exceto "apagar todos os meus dados" (D-32) (G3) |
| Acessibilidade | Spec sólida; um texto de 11 px (M3); rótulos de ícone e roles verificáveis só na construção |
| Consistência spec x mockups x fluxo | 23 telas, 23 nós e 68 setas batem com a spec; divergências em G4, M4 |
| Nada inventado | Sem inventar resultados; metas marcadas como hipótese. Ressalva em M5 |
| Ausência de emojis | Nenhum encontrado em md, html e drawio (busca por faixas Unicode de emojis) |
| Ressalvas honestas | Sim (contraste "estimado", prints não gerados, nada medido) |

## Problemas graves
- **G1. Status de decisões desatualizado, contradiz USER_DECISIONS.** D-31 e D-32 (NFR, "Decisões pendentes geradas" e cabeçalhos de NFR-04/07/08) e D-33..D-37, D-39, D-40 (spec: cabeçalho, "Design system", "Decisões de UX pendentes", "Perguntas em aberto"; handoff, "Pendente (pessoa)") aparecem como pendentes, mas estão `confirmada`. Pela regra, confirmadas são restrições; a spec e os NFR as tratam como propostas. Sobra de verdade pendente: aprovação da identidade visual (não consta como decisão) e D-07 já `alterada`. Corrigir os textos e deixar claro o que realmente falta aprovar.
- **G2. NFR não cobre a subrotina e os lembretes (RF-25..RF-29, RN-77..84).** (a) NFR-05 e o PRD listam offline só até RF-24: RF-25..RF-29 (inclusive lembrete com relógio) precisam entrar na meta de 100% offline. (b) NFR-16 omite o limite de 30 itens por tipo (RN-77); RN-84 diz que contam para o armazenamento. (c) Não há NFR para o lembrete: precisão do disparo com app aberto, no máximo 1 lembrete por intervalo, degradação sem permissão/suporte/app fechado (RN-82), uso de Notification API/badge a verificar, e sem push (exigiria servidor, contra D-02/D-05). (d) Exportação e "apagar todos os dados" precisam incluir a subrotina (RN-84) em NFR-12 e NFR-10. Sem isso, a verificação dessas metas fica incompleta.
- **G3. "Apagar todos os meus dados" (D-32, confirmada; NFR-10) não tem tela nem estado.** Nenhum mockup (busca em todos os html) nem linha da spec ou do fluxo descreve o botão, a confirmação destrutiva e a sugestão de exportar antes. É ação destrutiva local sem tela, logo requisito confirmado sem cobertura. Sugestão: em Configurações (15) ou Exportar/importar (16), com confirmação e Cancelar como foco inicial, igual a 11.
- **G4. Atribuição Font Awesome (CC BY 4.0, D-40 confirmada) ausente da tela prevista.** A spec e D-40 pedem o crédito em Mais/Sobre; `20-mais.html` e `01-boas-vindas.html` não contêm "Font Awesome" nem "CC BY" (só `index.html`). A própria spec diz "Mais > Boas-vindas ou linha de créditos", vago. Incluir o crédito em 20 e fixar o local.

## Problemas menores
- **M1. NFR-04 e NFR-07 já têm decisão (D-31) mas continuam com texto de "hipótese; pendente"**; D-31 fixa "2 últimas versões principais" e 500 KB não bloqueante. Atualizar a natureza.
- **M2. Diagnóstico local (NFR-14) sem tela.** NFR-14 promete em "Meu uso" versão, esquema, armazenamento, persistência, última exportação, últimos erros e "copiar diagnóstico". O mockup 18 mostra só contadores de uso (RF-23); a spec não lista esses itens em 18 (parte está em 15). Alinhar spec e mockup ou mover o texto do NFR.
- **M3. Texto de 11 px em 07-semana** (rótulos de hora, `.hs{font-size:11px}`), contra o mínimo de 12 px da spec, NFR-08 e RF-13.
- **M4. Faixa de lembrete na tela Dia.** A spec/D-39 diz "faixa no topo de Semana e Dia"; o mockup 07 mostra a faixa, e a busca em `08-dia.html` não achou nenhuma. Confirmar se 08 deve exibi-la. Também falta na spec a menção ao badge de pendentes (RF-29) e ao estado "iPhone não instalado" na 15 (está só na nota do mockup).
- **M5. Fontes e datas.** NFR e spec datam de 2026-12-20 consultas "não reabertas" (spec admite; NFR cita MDN/Pages sem data nem "não consultado"). Marcar explicitamente NFR-17 (Pages: HTTPS, subcaminho, cabeçalhos) como "a verificar na documentação oficial" com data, e não como fato.
- **M6. RPO/RTO do NFR-11.** RTO "< 1 min" para importar é hipótese bem marcada, mas o RPO só é o intervalo de exportação (14 dias por padrão); vale destacar que no iPhone não instalado o dado pode sumir antes (7 dias, RN-76). Hoje a informação está dispersa.
- **M7. "Aparelho de referência" sem modelo** (conhecido como desconhecido): o NFR já avisa; registrar como bloqueio de qualquer medição de NFR-01..04.

## Ressalvas honestas
- Revisão documental; não executei os mockups nem medi nada. O que foi dito "não medido" na spec e nos NFR é fiel. Contrastes e WCAG continuam não verificados.
- Amostragem de mockups: 7 abertos ou buscados por trecho, 23 verificados por grep; não revi cada estado visual.
- O fluxo foi conferido só por contagem (23 nós, 68 arestas, todas com origem e destino); não validei cada ligação contra a tabela de jornadas.

## Tabela de acompanhamento
| ID | Status | o que mudou |
|---|---|---|
| G1 | Resolvido | NFR, spec e handoff passam a tratar D-31..D-37, D-39, D-40 como confirmadas; sobra só a aprovação formal da identidade visual |
| G2 | Resolvido | NFR-05 até RF-29; NFR-16 com 30 itens; novos NFR-19 (lembrete sem push, degradado aceito em D-38) e NFR-20 (subrotina offline, limite, exportar, apagar); NFR-10 e NFR-12 incluem subrotina |
| G3 | Resolvido | Nova tela 24 (`24-apagar-dados.html`, ícone trash-can, digitar APAGAR, foco em Cancelar), acessada em Exportar e importar (16); spec (J9, tabela), índice e screen-flow (nó e 3 setas) |
| G4 | Resolvido | Texto "Ícones: Font Awesome Free, CC BY 4.0" no rodapé de Mais (20) e Boas-vindas (01); local fixado na spec |
| M1 | Resolvido | Natureza de NFR-04, NFR-07 e NFR-08 atualizada para D-31/D-32 confirmadas |
| M2 | Resolvido | Mockup 18 e spec ganham o diagnóstico local (versão, armazenamento, persistência, última exportação, erros, copiar) |
| M3 | Resolvido | `07-semana.html`: rótulos de hora de 11 px para 12 px |
| M4 | Resolvido | Faixa de lembrete em `08-dia.html` (e seta 08 para 23 no fluxo); spec cita badge (RF-29) e iPhone não instalado na 15 |
| M5 | Resolvido | NFR-17 marca requisitos do Pages como "a verificar", sem consulta em 2026-12-20 (spec já declara fontes não reabertas) |
| M6 | Resolvido | NFR-11 destaca que no iPhone não instalado o dado pode sumir em ~7 dias, antes dos 14 do lembrete (RN-76) |
| M7 | Resolvido | Aparelho de referência sem modelo registrado como bloqueio de medição de NFR-01..04 (NFR e spec) |
