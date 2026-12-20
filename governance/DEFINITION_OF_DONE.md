# Definition of Done

> Fonte: seção 14 do prompt mestre. Vale para entregas de SaaS **e** da própria Factory.

Uma entrega só está concluída quando **todos** os itens aplicáveis estão marcados, com evidência:

- [ ] Requisitos e critérios de aceite validados.
- [ ] Revisão de código realizada.
- [ ] Testes relevantes executados — resultado registrado (comando + saída ou relatório).
- [ ] Arquitetura respeitada (ADRs vigentes).
- [ ] Segurança avaliada; permissões e isolamento verificados.
- [ ] Erros tratados.
- [ ] Documentação e diagramas atualizados quando necessário.
- [ ] `CHANGELOG.md` atualizado na mesma entrega.
- [ ] QA aprovado.
- [ ] Homologação humana realizada, quando aplicável.

## Evidência aceita
- Saída de comando ou relatório gerado por script (ex.: `local/reports/acceptance-*.md`).
- Link para execução de CI, PR ou Issue.
- Captura de tela para mudanças visuais.

"Funciona na minha máquina" sem registro **não** é evidência.

## Específico da Factory
- [ ] `node tests/acceptance/run.mjs` sem falhas.
- [ ] `documentation/COMMAND_CATALOG.md` reflete exatamente as skills existentes.
- [ ] README não anuncia nada que não esteja implementado.
