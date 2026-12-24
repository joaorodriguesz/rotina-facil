# T-085 — Revisão UX/UI e acessibilidade (ux-ui-design)

Data: 2026-12-24. Escopo: cobertura das 24 telas e percursos, E-10, contraste, mudança de cor e texto de `docs/quality/ACCESSIBILITY.md`.

## Como foi revisado (limite)
Somente leitura dos arquivos da branch. Esta revisão não tinha shell: **não rodei `git diff main...HEAD`, os testes E2E, o axe nem `ui-contrast.test.mjs`**. Os resultados "zero violações" e as razões de contraste são os registrados pelo autor. Conferi a consistência entre teste, CSS e documento.

## Conferido
- **Cobertura:** a tabela traz as 24 telas. As "coberta" têm percurso em `accessibility.spec.ts` ou nos specs citados (axe). "Fora por D-81" (03 a 06 e 22) bate com o aceite. Início e tutorial estão incluídos.
- **E-10:** o percurso escuta `securitypolicyviolation`, erro de console, outra origem, cookie e pedidos de permissão; o `persist` observado serve de controle positivo do espião de permissões. O iframe (SEC-05) está em `shell.spec.ts`.
- **Mudança de cor:** `.day-card.gap` e `.pv-slot.free` usam `#64748b`. Alinha o CSS à especificação (bordas >= 3:1). A lacuna continua distinta das sessões por borda tracejada, fundo branco e texto, sem depender de cor. A guarda de `ui-contrast.test.mjs` reprovaria a volta de `#94a3b8`. Como é cor do design system, cabe citar a troca no pedido de mesclagem para a pessoa aprovar.
- **Afirmações:** o documento não declara conformidade WCAG 2.2 AA e remete o roteiro manual a T-087.

## Graves
Nenhum.

## Menores
- **M1 — Pendências de T-030 não registradas.** O M5 de T-030 ("decidir em T-085": foco e anúncio na troca de tela) não aparece no documento; em `App.tsx`, a troca de rota atualiza `document.title`, e não achei foco no título para a navegação comum. Registrar em "Limites" e levar ao roteiro de T-087.
- **M2 — Barra inferior a 200%.** O M2 de T-030 pedia ajuste e teste antes de T-085. A grade passou a `minmax(min-content, 1fr)`, mas o teste de `shell.spec.ts` usa rótulo de `1rem` (cerca de 133%), não 200%. Há texto a 200% em `scroll.spec.ts` e `undo.spec.ts`, sem medir a largura da barra. Não verificado se há rolagem horizontal ou corte; registrar ou testar.
- **M3 — Limites do axe.** A regra `target-size` (2.5.8) vem desligada por padrão no axe 4.14.1 e `axe.run(document)` não a liga. Dizer isso em "Limites".
- **M4 — Telas 03, 05 e 06.** "Código guardado" não diz tudo: `#/texto` segue na lista de rotas e o próprio percurso passa por 03 e 06 para semear os dados. Escrever "rota escondida, alcançável pelo endereço; axe em `entry` e `review`".
- **M5 — Alcance do contraste.** A lista de pares é manual. A guarda só pega cor hexadecimal nova: não pega combinação nova de cores já medidas, `rgb()`, nem o uso de `#e2e8f0` (isento) como borda de controle. Uma frase em "Contraste medido" basta.
- **M6 — Linha "agora" sobre bloco sólido.** `.day-now` (`#b91c1c`) passa por cima de cartões sólidos, como o azul `#1d4ed8`, com contraste entre os dois perto de 1:1. O rótulo "agora" tem fundo branco e mantém a informação. Par não medido; registrar ou dar contorno branco à linha em tarefa futura.
- **M7 — E-10 sem service worker.** `playwright.config.ts` bloqueia o service worker; o percurso vale para o app sem ele (os specs `pwa-*` cobrem o SW à parte). Dizer isso em "Limites".

## Resolução
| Item | Situação | Observação |
|---|---|---|
| M1 | Aceito | Não bloqueia; registrar e verificar em T-087 |
| M2 | Aceito | Não bloqueia; "200% na barra não verificado" até haver teste |
| M3 | Aceito | Ajuste de texto, pode entrar antes da mesclagem |
| M4 | Aceito | Ajuste de texto, pode entrar antes da mesclagem |
| M5 | Aceito | Ajuste de texto |
| M6 | Aceito | O texto "agora" preserva a informação |
| M7 | Aceito | Ajuste de texto |

Veredito: aprovado
