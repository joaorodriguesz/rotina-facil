Veredito: aprovado

Revisão de qa-testing (não é o dono) sobre `git diff main...HEAD`, contra a linha T-043, RF-14, E-04 e a tela 08 da UX. Duas rodadas: a primeira reprovou por G1 a G3; a segunda reavaliou os commits 9477ed6, e95fb78 e 5155b3d (guarda única em `src/ui/tap-guard.ts`).

Verificado na segunda rodada (Edge instalado, 360x640):
- Todas as suítes de `docs/quality/test-commands.json` com código de saída 0: `typecheck`, `build`, `static`, `static-selftest` (111 verificações), `ux` (24 frases), `unit-node` (25), `unit` (1446), `trace`, `coverage` (linhas 98,99%, ramos 88,6%), `e2e` (82 de 82) e `check-size` (69 KB gzip).
- G1 a G3 com specs temporários (já removidos), toque de tela (`hasTouch`) a 30, 80 e 350 ms: lacuna, "Salvar", cartão de sessão e "Travar" não atravessam mais; um toque isolado depois da guarda funciona no mesmo ponto.
- Toques rápidos legítimos a 60 ms no mesmo ponto: 10x dia seguinte e anterior, 4x semana seguinte e anterior, barra inferior em sequência e 4x "−15" no ajuste: nenhum perdido.
- Teclado não é atrasado (`detail` 0; E2E próprio). "Remover" com toque duplo abre a confirmação sem apagar; a confirmação responde depois de 600 ms.
- "Salvar" que pede confirmação (80 e 250 ms, sessão às 05:00): o segundo toque não confirma.
- Virada de domingo para segunda fecha a folha; o par noturno mostra "continua até" e "começou às" no cartão.
- A Semana passou a usar a mesma guarda; E2E da semana, E-03 e toque duplo em "Montar semana" passam.

Primeira rodada (continua válida): 360 e 320 px sem rolagem horizontal, alvos de 44 px, axe sem `serious` nem `critical` com sobreposição e par noturno; 00:00-24:00 e lacuna de 15 min; critérios de RF-14 e E-04 atendidos; nomes só como texto; nenhuma dependência nova.

Não verificado: aparelho físico (Android e iOS) e leitor de tela.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: toque duplo em "Adicionar aqui" alterava o tipo ou os dias no formulário recém-aberto. | Resolvido: guarda armada na troca de rota; verificado com mouse e toque. |
| G2 | grave: toque duplo num cartão de sessão acionava o botão da folha (travar, duração, remover). | Resolvido: guarda armada ao abrir e trocar a folha; E2E no Dia e na Semana. |
| G3 | grave: toque duplo em "Travar" acionava a lacuna atrás e abria "Novo item". | Resolvido: guarda armada ao fechar a folha; E2E no Dia e na Semana. |
| M1 | menor: folha aberta na virada da semana mostrava a data da semana nova. | Resolvido: a folha fecha quando a semana muda. |
| M2 | menor: com sobreposição, "agora 14:20" fica dentro do bloco 09:00 a 18:00 e acima do cartão "reunião 14:00 a 15:00", que está em curso. | — |
| M3 | menor: o cartão do par noturno não avisava a continuação no Dia. | Resolvido: "continua até" e "começou às" no cartão. |
| M4 | menor: toque duplo em "Salvar" levava a "Adicionar" em vez de voltar ao dia. | Resolvido: coberto pela mesma guarda. |
| M5 | menor: não havia E2E de toque duplo nas ações. | Resolvido: `tests/e2e/double-tap.spec.ts`. |
| M6 | menor: por 500 ms depois de uma troca de tela, um toque intencional em outro controle a até 40 px do anterior é ignorado sem aviso (por isso `types`, `proposal` e `e03` ganharam esperas de 600 ms). Custo aceitável para o ritmo de uma pessoa; observar no teste em aparelho. | — |
