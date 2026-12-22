Veredito: aprovado

# T-030: revisão de qualidade (qa-testing), 2026-12-22

Revisado `git diff main...HEAD` em `26c634f` (branch `task/t-030-shell-da-interface-navegacao-inferior-i1`) contra a linha T-030 do backlog, a UX_UI_SPECIFICATION (D-33, D-37, D-40, acessibilidade), os mockups 07 e 20 e SEC-05. Nenhum achado grave.

## Comandos (no repositório, sem `npm ci`/`npm install`)
| Comando | Resultado |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run build` | exit 0, CSP injetada |
| `npm run test:unit` | exit 0, 34 arquivos, 1278 testes |
| `npm run test:unit-node` | exit 0, 19 testes |
| `npm run check:static` | exit 0 (76 arquivos; 38 RN ainda pendentes, anterior à tarefa) |
| `npm run check:ux` | exit 0, 24 frases |
| `npm run test:e2e` | exit 0, 13/13 (Edge instalado) |

`git status` ficou limpo depois das execuções. O `vite` da porta 5173 (PID 20212) não foi tocado. `check:static:selftest` e `test:coverage` não foram rodados.

## Mutações (numa cópia no scratchpad, fora do repositório)
Cada uma refez o build e rodou o E2E; a original foi restaurada em seguida. Todas reprovaram.

| Mutação | Resultado |
|---|---|
| Sem a guarda em `main.tsx` | 2 E2E SEC-05 falham |
| `isFramed` devolve `false` | 2 E2E SEC-05 falham |
| Marca `data-framed` e monta mesmo assim | 2 E2E SEC-05 falham |
| `--muted` claro (axe `serious color-contrast`) | 5 telas falham |
| Link "Dia" sem texto (axe `serious link-name`) | 5 telas falham |
| Botão sem nome (axe `critical button-name`) | 5 telas falham |
| `outline: none` | teste de teclado falha |
| Links com 30 px de altura | 5 telas falham |
| `main` com 500 px de largura mínima | 5 telas falham |

## Ataques à anti-moldura (servidor próprio na cópia, com `Access-Control-Allow-Origin: *`)
| Cenário | Resultado |
|---|---|
| iframe de mesma origem e de outra origem (E2E da tarefa) | não monta |
| `sandbox=""` | script bloqueado, nada montado |
| `sandbox="allow-scripts"` (origem opaca) | `data-framed`, nada montado |
| `sandbox="allow-scripts allow-same-origin"` | `data-framed`, nada montado |
| aninhado (avô, pai, app) e A-B-A | `data-framed`, nada montado |
| outro site (`localhost` sobre `127.0.0.1`) | `data-framed`, nada montado |
| janela própria (controle) | monta |

Continua sendo mitigação parcial (sem `frame-ancestors`), como o código e o README dizem.

## Demais verificações
- **360 e 320 px:** sem rolagem horizontal. Alvos medidos: cada link 72 x 58,8 px; círculo "Adicionar" 44 x 44 px, e o toque no topo dele (acima da barra) leva a `#/adicionar`.
- **Foco e teclado:** contorno de 3 px visível nos cinco destinos (print conferido no "Adicionar"), ordem igual à visual.
- **Tema:** só claro; com `prefers-color-scheme: dark` o fundo segue branco.
- **CSP:** sem `securitypolicyviolation` nas cinco telas; o axe é injetado pelo protocolo do navegador e não afrouxa a CSP.
- **D-33 e mockups:** ordem, rótulos, ícones e botão central conferem com os prints de `test-results/shots/`. Diferenças: círculo um pouco mais alto (-22 px contra -14 px) e sublinhado no destino atual (bom, não depende só de cor). Telas vazias são esperadas nesta tarefa.
- **i18n:** todos os textos visíveis vêm de `pt-BR.ts`; a exceção é o nome do app (M1).
- **axe-core:** 4.14.1 exata, `dev: true`, MPL-2.0 no lockfile e no `LICENSE` do pacote; uso sem modificação, só nos testes. `dist/` não contém `axe-core`, `Deque` nem `Mozilla Public` (0 ocorrências). Autorização: D-42.
- **Font Awesome:** crédito no rodapé de Mais, igual ao texto de D-40; `ATTRIBUTION` e `check:icons` ok.
- **Dados pessoais e rede:** a tarefa não lê nem grava dados; só requisições de mesma origem na fumaça.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: `App.tsx` monta o título com `RotinaFácil` fixo, contra "todo texto em `i18n/pt-BR.ts`" (o README registra a exceção). Sugestão: chave `app.name` em `pt-BR.ts`. A varredura de T-031 olha texto em JSX e pode não pegar esse template; o `<title>` de `index.html` é estático e aceitável | — |
| M2 | menor: com a fonte raiz a 200% os rótulos da barra se sobrepõem e "Semana" sai cortado à esquerda (de -7 px a 360 e -11 px a 320); "Adicionar" mede 104 px numa coluna de 72 ou 64 px. A especificação pede texto até 200% sem perda de função; os links seguem tocáveis e `scrollWidth` não acusa. A 150% não há sobreposição. Ajustar antes de T-085 (por exemplo, limitar o tamanho do rótulo ou permitir quebra) e testar | — |
| M3 | menor: nenhum teste exige o crédito "Ícones: Font Awesome Free, CC BY 4.0" (não está no `shell.spec.ts` nem em `frases-obrigatorias.json`); removê-lo passaria nos gates, apesar de ser obrigação de licença. Incluir uma asserção | — |
| M4 | menor (T-084): a CC BY 4.0 pede o link ou URI da licença quando for razoável; o texto de D-40 só cita o nome. O mockup 20 também traz a versão no rodapé, que a linha de T-084 não cita | — |
| M5 | menor: ao trocar de tela o foco não vai para o título nem há anúncio para leitor de tela (só `document.title` muda). Decidir em T-085, com o teste manual no TalkBack | — |
| M6 | menor: o E2E de "outra origem" difere só na porta (mesmo site). O caso entre sites foi conferido nesta revisão e passa; trocar o pai para `localhost` deixaria isso coberto | — |
| M7 | menor, para T-065 e seguintes: dentro da moldura a página fica em branco, e qualquer efeito novo em `main.tsx` (service worker, abertura do banco) precisa ficar dentro da guarda, com teste | — |

## Não verificado
Leitor de tela real, Safari/WebKit, aparelho físico, contraste por ferramenta externa além do axe (T-085).
