# T-099: revisão de QA

Data: 2026-12-24. Revisor: qa-testing. Primeira rodada: commit `f0cc427` (`git diff main...HEAD`). Reavaliação: commit `24aa443`.

## Escopo e método

Revisão estática do diff e do código relacionado, mais a captura `t099-semana.png`. Não executei a suíte nem o Playwright (testes em andamento). As medidas abaixo para texto grande e tela baixa são estimativas calculadas a partir do CSS, não reprodução.

## O que está certo

- Título (`z-index: 3`) e dias (`z-index: 1`) ficam acima dos blocos. As marcas com `z-index: 20` ficam contidas pelo `isolation: isolate` de `.slot`.
- A captura mostra título e dias visíveis ao rolar, com a barra e o botão sem sobreposição aos dias.
- As folhas e o tutorial usam `showModal()` (camada do topo): o título fixo não os cobre.
- A rolagem automática do arraste passou a descontar o título fixo.
- O ajuste em `adjust.spec.ts` só centraliza o alvo antes da mesma verificação, com o motivo em comentário. Não enfraquece o teste.

## Graves

### G1. Título fixo sem limite de altura toma a tela com texto grande

`.top` virou `position: sticky` em todas as telas, sem teto de altura e sem exceção para tela baixa (a exceção de `max-height: 480px` vale só para `.week-build`). Antes, o título saía da tela ao rolar; agora permanece sobre o conteúdo.

- Pior caso, Subrotina (`.sub-top`): o `h1` divide a linha com "Voltar", a cor do tipo e "Editar", com `overflow-wrap: anywhere`, e o nome do tipo tem até 30 caracteres. Com texto a 200%, estimo cerca de 370 px de título a 360 px de largura. Deitado (640x360), estimo mais de 250 px, que somados à barra inferior deixam quase nada de conteúdo visível.
- Termos (aceite): título em 2 ou 3 linhas mais `.terms-actions` fixo embaixo. Deitado, a 200%, estimo cerca de 50 px para ler os termos que a pessoa precisa aceitar.

Reprodução: criar um tipo com nome de 30 caracteres, com alguns passos; texto a 200% (ou fonte raiz de 32 px); abrir a Subrotina em 360x640 e em 640x360; rolar. Repetir no aceite dos termos (sem a chave `rf-` do aceite).

Sugestão: não fixar o título em tela baixa (incluindo `.sub-top`), com a media query em `em`, e limitar o `h1` da Subrotina a uma ou duas linhas quando fixo. Ajustar junto o `top` de `.week-day` e o `scroll-padding-top` no caso em que o título não é fixo. Cobrir com teste de texto grande.

## Menores

### M1. `scroll-padding-top` supõe alturas fixas

`--header-height` supõe o `h1` em uma linha, a linha dos dias é contada como 48 px e a Subrotina como 68 px. Quebram a conta: "Termos de uso e privacidade" e "Apagar todos os meus dados" a 320 px (devem ocupar 2 linhas), nome longo de tipo, e `.week-day` acima de cerca de 140% de texto. O foco por teclado pode ficar parcialmente coberto. Sugestão: medir o cabeçalho (`ResizeObserver`) ou usar unidades que acompanhem o texto.

### M2. "Voltar" passa a abrir sempre no topo

O `scrollTo(0, 0)` roda em toda troca de rota, inclusive no `history.back()`, e desfaz a posição que o navegador restaura. Exemplo: Tipos rolado, editar um tipo, voltar do Android. A restauração anterior já era parcial (o conteúdo carrega do banco depois), por isso não considero grave. Não há teste de volta. Sugestão: rolar ao topo só na navegação para frente, ou registrar a escolha como aceita.

### M3. Aceitar os termos não abre no topo

O efeito depende só de `route`. Quem rola os termos até o fim e aceita vê o Início com a rolagem herdada (limitada à altura da tela). Sugestão: incluir `accepted` nas dependências.

### M4. Lacunas do teste `scroll.spec.ts`

- Sem texto grande e sem 320 px.
- `SCREENS` não inclui `subrotina`, `adicionar`, `novo`, `editar`, `novo-tipo`, `editar-tipo`, `nao-coube` e `apagar`, nem o aceite dos termos.
- Sem caso de "voltar", de diálogo aberto com a página rolada ou de arraste junto ao título fixo.

### M5. Critérios de aceite sem registro no diff

O backlog pede a lista das telas afetadas e a reprodução por teste antes da correção. Não encontrei nenhum dos dois registrado. A confirmação no aparelho real continua pendente (já declarada no CHANGELOG).

## Resolução

| Item | Gravidade | Situação | Resolução |
|---|---|---|---|
| G1 | Grave | Resolvido | Reproduzido por teste e corrigido: `useFixedTop` mede título e linha dos dias e só os fixa se ocuparem até 30% da altura; acima disso rolam junto. Deitado e baixo (`max-height: 30em`), os botões do aceite dos termos também vão para o fim. |
| M1 | Menor | Resolvido | `scroll-padding-top` passa a usar a altura medida (`--fixed-top`), sem valores supostos; vale zero quando nada fica fixo. |
| M2 | Menor | Resolvido | Só a navegação para frente (entrada de histórico nova) abre no topo, em `routes.ts`. |
| M3 | Menor | Resolvido | A rolagem ao topo também depende de `accepted`. |
| M4 | Menor | Resolvido | `scroll.spec.ts` ampliado: texto 200%, 320 px, 640x360, nome de 30 caracteres, aceite dos termos, formulários, Subrotina, "Não coube", Apagar, voltar, folha aberta com a página rolada e arraste. |
| M5 | Menor | Resolvido | Telas afetadas e reprodução registradas abaixo. A confirmação no aparelho real continua pendente. |

## Registro da correção (engenharia)

### Telas afetadas

- Título que sumia ao rolar: todas as telas com conteúdo maior que a tela; a mais afetada é a Semana (título e linha dos dias).
- Rolagem herdada da tela anterior: toda troca de tela.
- G1 (título fixo grande demais): Subrotina (nome longo), Semana e aceite dos termos, com texto grande ou tela deitada.

### Reprodução por teste

Chromium do Playwright (canal msedge), não o aparelho real. Texto 200% simulado com fonte raiz de 32 px.

- Defeito original: registrado depois da correção inicial, não antes. `scroll.spec.ts` rodado contra o `src` de `main` teve 7 falhas em 28 (Semana a 640 e 560 px de altura, deitado, todas as telas, troca de tela, voltar, formulários).
- G1: antes de corrigir, falharam Subrotina a 360x640, 320x640 e 640x360 com texto 200% (163, 51 e -5 px livres), Semana a 640x360 (90 px, valor confirmado depois com a medida só do que está fixo) e aceite dos termos a 640x360 (98 px).
- M3: falhou 4 de 4 vezes no código revisado (rolagem 685 em vez de 0).
- M2: no código revisado a falha é intermitente (falhou uma vez, com rolagem 0 em vez de 434, e passou 4 de 4 em outra rodada): depende de o navegador restaurar a posição antes ou depois do desenho da tela. Com a correção, passou 10 de 10.

### Verificação final

`typecheck`, `test:unit` (1789), `check:static`, `check:ux`, `build` e E2E `chromium` (248 de 248) passaram. O E2E `webkit` não foi executado.

### Limite conhecido

Com texto a 200% e deitado (640x360), a barra inferior ocupa cerca de 120 px dos 360. Ela não foi alterada.

## Reavaliação (commit `24aa443`)

Também estática: não executei a suíte nem o Playwright. Os números de execução do registro acima são da engenharia e não foram reproduzidos por mim. As seções "Graves" e "Menores" descrevem o estado de `f0cc427`.

| Item | Conferência no código |
|---|---|
| G1 | Confirmado. `useFixedTop` mede o título e a linha dos dias e, acima de 30% da altura, `data-loose-top` os deixa `static`. A troca não altera a altura do leiaute, então não há oscilação. Os botões dos termos ficam `static` deitado e baixo. |
| M1 | Confirmado. `--fixed-top` vem da altura medida e vale zero quando nada fica fixo. |
| M2 | Confirmado. Só entrada de histórico sem marca rola ao topo; o `replaceState` de `import-notice.ts` não passa por esse caminho. |
| M3 | Confirmado. Efeito próprio dependente de `accepted`. |
| M4 | Confirmado que os casos existem em `scroll.spec.ts`. |
| M5 | Confirmado o registro. A reprodução do defeito original foi feita depois da correção, contra o `src` de `main`, como está declarado. |

Nenhum achado novo que bloqueie. Observações, sem ação exigida:

- Com texto grande ou tela deitada, o título e os dias voltam a rolar. É a troca esperada e está no CHANGELOG.
- Os testes de 200% da Semana medem o espaço até a barra, sem contar o botão fixo com "Desfazer". Esse botão já era fixo em `main`.
- Continuam pendentes a confirmação no aparelho real (inclusive o texto grande do Android, que o teste só simula pela fonte raiz) e o E2E `webkit`.

Veredito: aprovado
