Veredito: aprovado

Revisor: qa-testing (não é o dono). Data: 2026-12-24. Branch `task/t-100-icones-nas-opcoes-do-menu-mais`, `git diff main...HEAD` contra a linha T-100.

## Evidência
- Só leitura do diff, do código relacionado e da captura `t100-mais.png` (360 px). Não rodei suíte, build nem servidores.
- Ícones: 7 opções, todas com texto mantido, da família já embutida (`fa-solid`), alinhados em coluna.
- Leitor de tela: `Icon` desenha o SVG com `aria-hidden="true"` e `focusable="false"`; o E2E novo confere o nome acessível exato das 7 opções.
- Alvos: `.btn` mantém `min-height` e `min-width` de 48 px; `.btn.menu` só muda alinhamento e espaço. O E2E mede 360 e 320 px, rolagem horizontal e acessibilidade (conferido por leitura, não executado; a captura é só de 360 px).
- Tutorial: tela e mini tela "Mais" usam o mesmo mapa `MENU_ICONS`, na mesma ordem e com os mesmos textos; o texto do passo continua válido.

## Graves
Nenhum.

## Menores
- M1: seta para cima em "Exportar e importar" representa só a exportação; um ícone de duas direções seria mais claro.
- M2: as setas para cima e para baixo, uma sobre a outra, são os mesmos desenhos de reordenar em Tarefas e Subrotina; um leigo pode ler "subir/descer". O texto ao lado resolve.
- M3: o relógio em "Meus itens" sugere horário ou histórico, e o app já o usa para "fora do horário" na Semana.

## Resolução
| ID | Gravidade | Resolução |
|---|---|---|
| M1 | menor | Pendente (não bloqueia) |
| M2 | menor | Pendente (não bloqueia) |
| M3 | menor | Pendente (não bloqueia) |

## Não verificado
Execução do E2E, captura a 320 px, mini tela do tutorial renderizada, leitor de tela real e aparelho real.
