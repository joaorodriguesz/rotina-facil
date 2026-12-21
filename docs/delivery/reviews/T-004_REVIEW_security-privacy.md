Veredito: aprovado

Revisão de T-004 (ícones Font Awesome Free embutidos, `check-icons`, catálogo `colorId`/`iconId`) por security-privacy, em 2026-12-21. Branch `task/t-004-icones-svg-font-awesome-free-embutidos-a`, comparada com `main` (`git diff main...HEAD`). Dono: engineering. Nenhum arquivo foi alterado além deste.

## O que foi verificado
- **Critério de aceite de T-004** (TASK_BACKLOG): `check-icons` falha com ícone fora da lista, sem licença e com origem externa/CDN (fixtures `tests/fixtures/static/icons/icon-*` e `tests/unit/check-icons.test.mjs`); catálogo fechado em `src/domain/model/type-catalog.ts`; contrastes registrados em `docs/ux/TYPE_PALETTE_CONTRAST.md`; teste cobre válido e inválido. Atendido para o formato de ícone do projeto (ver M1).
- **D-40 e SEC-19/SEC-23:** Font Awesome Free 6.7.2 solid, só caminho e viewBox em `fa-solid.ts` (sem HTML, sem URL, sem CDN); cabeçalho `/*! Font Awesome Free 6.7.2 ... CC BY 4.0 ... Copyright 2024 Fonticons, Inc. */` preservado acima de cada ícone; `ATTRIBUTION` com versão, licença, fonte e copyright; `approved-icons.json` com origem e licença por ícone. A exibição do crédito no app é de T-084 (declarado em `ATTRIBUTION`).
- **24 ícones vs a tabela da spec** (UX_UI_SPECIFICATION, seção Ícones): a lista da spec tem 24 nomes distintos; `approved-icons.json` e `fa-solid.ts` têm os mesmos 24, sem sobra nem falta (arrow-down, arrow-left, arrow-up, bars, book-open, briefcase, calendar-day, calendar-week, check, chevron-right, circle-check, circle-info, circle-xmark, clock, dumbbell, list-check, lock, microphone, plus, shapes, stop, trash-can, triangle-exclamation, user).
- **Catálogo e paleta:** `COLOR_IDS` (5) e `TYPE_ICON_IDS` (5) em `src/domain`; `src/ui/styles/type-palette.ts` usa só `import type` do domain (ARCHITECTURE seção 4; `check:layers` verde); hex e cores de texto idênticos à tabela da spec; `INITIAL_TYPE_PRESETS` coerente com D-34 (maleta, livro, haltere, pessoa, formas; "Outros" cinza); `isColorId`/`isIconId` rejeitam valor livre. Todo `iconId` tem ícone embutido e aprovado (teste).
- **Contraste, recálculo próprio** (fórmula WCAG 2.x, limiar 0,03928, independente de `contrast.mjs`): laranja forte `#b45309` sobre claro `#ffedd5` = 4,38 (doc: 4,38); verde forte `#15803d` sobre `#f8fafc` = 4,79 (doc: 4,79); azul `#1d4ed8` e marca `#0f766e` com branco conferidos como 6,70 e 5,47 pela suíte (meu recálculo desses dois deu NaN por erro de hex curto no meu script, então valem só pela suíte). Os dois valores recalculados batem com o documento e passam de 3:1 (gráfico) e 4,5:1 (texto).
- **Dependências e segredos:** `package.json` só ganhou scripts (`check:icons`, `test:unit-node`); sem dependência nova, `package-lock.json` não mudou; `npm ci --ignore-scripts` informou 0 vulnerabilidades; nenhum segredo nos arquivos do diff.

## Saída dos comandos (reais)
- `npm ci --ignore-scripts`: ok, "found 0 vulnerabilities".
- `npm run typecheck`: sem erros.
- `npm run build`: ok (7 módulos, `dist/assets/index-DJ_SGqps.js` 11,55 kB).
- `npm run check:static`: check-layers OK (12 arquivos, 0 violações); check-sinks OK (12, 0); check-icons OK (13 arquivos, 0 violações).
- `npm run check:static:selftest`: OK (72 verificações em 15 regras).
- `npm run check:ux`: ok, 24 frases encontradas.
- `npm run test:unit-node`: 14 testes, 14 passaram, 0 falharam.

## Tentativas de contornar `check-icons` (sandbox fora do repositório)
| Tentativa | Resultado |
|---|---|
| URL externa em string dentro de arquivo de ícone | Bloqueada (`icon-external-source`) |
| SVG com `<image href>` e URL na pasta de ícones | Bloqueada (`icon-unsafe-content` e `icon-external-source`) |
| Ícone sem cabeçalho de licença, fora da lista, sem ATTRIBUTION, entrada sem licença | Bloqueadas (testes e fixtures) |
| Ícone `skull` declarado com aspas duplas (`name: "skull"`, `path: "..."`) | **Passa sem violação** (objeto ignorado como "de apoio") |
| Ícone declarado sem `export const` (`const x = {...}; export default x`) | **Passa sem violação** |
| `<svg><script>` dentro de string `.ts` fora da pasta de ícones | **Passa** (SEC-23 só vale para arquivos `.svg` e para `path` de módulos de ícone) |
| `<link href="https://esm.sh/...">` em `index.html` | **Passa** (a lista de hosts cobre fontawesome, cdnjs, jsdelivr, unpkg, googleapis, gstatic, bootstrapcdn e `cdn.`, mas não esm.sh, skypack etc.) |
| Arquivo `.js` na pasta de ícones | Inconclusivo: não é verificado como ícone (só `.ts` e `.svg`); o teste do sandbox falhou por "nenhum arquivo verificado" |

O limite de "desenho igual ao original" já está declarado no cabeçalho do script.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: `check-icons` só reconhece ícones escritos como `name: '...'`/`path: '...'` com aspas simples e `export const`; formas alternativas (aspas duplas, sem `export`) são tratadas como "objeto de apoio" e ignoradas, então um ícone fora da lista passa. O formato do projeto é coberto, o que atende ao critério de T-004, mas o portão tem ponto cego. Sugestão: falhar quando um arquivo `.ts` da pasta de ícones tiver `viewBox`/`path` fora do padrão reconhecido, ou aceitar os dois tipos de aspas, e adicionar fixtures. | — |
| M2 | menor: a lista de hosts proibidos é fixa e não cobre CDNs de módulos (esm.sh, skypack, esm.run) nem `<link>`/`<script src>`/`@import` para qualquer origem externa. Sugestão: em `index.html` e `public/`, falhar em qualquer `src`/`href` absoluto para outro host (convém tratar junto da CSP de T-005/T-007). | — |
| M3 | menor: SVG inline em string de `.ts/.tsx` (script, `on*`, `foreignObject`) não é verificado por `check-icons`; o risco real fica nos sinks (`check-sinks` cobre `innerHTML`, 12 arquivos hoje). Registrar que a renderização futura deve usar só `path`/`viewBox` do módulo. | — |
| M4 | menor: pasta de ícones só verifica `.ts` e `.svg`; um `.js`/`.mjs` ali não é lido como ícone. | — |
| M5 | menor: recomendado reconfirmar na fonte oficial (página da licença) o texto de atribuição na tarefa T-084, pois a spec registra que a página não carregou na sessão de pesquisa; a versão 6.7.2 e a licença CC BY 4.0 estão consistentes entre `ATTRIBUTION`, `approved-icons.json` e os cabeçalhos. | — |

## Resolução
Nenhum achado grave. Os menores M1..M5 não bloqueiam a entrega: o critério de aceite de T-004 é cumprido para o formato definido, os 24 ícones e a paleta batem com a spec, os contrastes recalculados conferem, não há dependência nem segredo novos e todos os comandos pedidos passaram. M1 e M2 deveriam virar tarefa pequena de endurecimento antes de T-009 (CI), onde `check:static` passa a ser verificação obrigatória.
