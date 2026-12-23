Veredito: aprovado

Revisor: engineering (não é o dono). Data: 2026-12-23. Commit ef34437, `git diff main..HEAD` contra a linha T-008. Nenhum código alterado.

## Evidência
- `npm run test:e2e` (projeto `chromium`, Edge): 120 passando em 19 arquivos.
- `node --test tests/unit/run-webkit.test.mjs`: 2/2.
- `npm run test:webkit -- --list`: 116 testes listados em 18 arquivos, nenhum executado, e saída "WEBKIT: passou", código 0 (G1).
- WebKit: rodei os testes de `types` ("remover em uso") e de `home` com "vira" no nome (3), estes também com `--repeat-each=6 --workers=4`, e duas sondas temporárias fora do repositório, servindo o `dist` existente. Não refiz o build nem a execução completa do WebKit (os 76/40 da TEST_STRATEGY não foram reconferidos).
- Critérios de aceite: projeto `webkit` separado; suíte `webkit` com `required: false`; `e2e` roda só `chromium`; `ci.yml` usa `npm run test:e2e` com `PW_CHANNEL=chrome`, logo o CI Linux não precisa de WebKit; `install.spec.ts` continua recebendo o `channel` do projeto; sem navegador sai 2 "não executado"; documentos dizem que não substitui o Safari do iPhone (R-03). Sem dependência nova. CI não executado.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | menor: `scripts/run-webkit.mjs` repassa argumentos, e com `--list` (ou `--pass-with-no-tests` sem testes) imprime "passou" sem rodar nada. A suíte registrada em `test-commands.json` não passa argumentos, então o resultado gravado não é afetado. Sugestão: recusar essas opções ou não repassar argumentos | — |
| G2 | menor (só leitura do código): falha de ambiente depois da sondagem do navegador (porta 4173/4174 ocupada, `vite preview` não sobe) sai 1 "FALHOU", não 2 "não executado". Nunca fica verde | — |
| G3 | menor: a TEST_STRATEGY ainda lista `types` e `home` como possíveis defeitos sem causa; registrar as conclusões abaixo | — |
| G4 | menor, teste (fora do diff): `at()` em `home.spec.ts` dispara `visibilitychange` sem esperar o `useEffect` de `useNow` registrar o ouvinte. Intermitente no WebKit; pelo mesmo mecanismo pode ocorrer na suíte obrigatória (hipótese, não observado) | — |
| G5 | menor, app (fora do diff): no WebKit, tocar num botão não lhe dá foco; o foco cai no `body` e o Esc não chega ao `onKeyDown` de `TypeFormScreen.tsx:117`. `ItemsScreen.tsx:63` usa o mesmo padrão (não testado) | — |

## As 2 falhas WebKit

### `types`: diálogo de remover não fecha
Reproduzida. Comportamento real do app no WebKit, mas **um iPhone não sentiria no uso por toque**. Sonda: Esc logo ao abrir (foco em "Cancelar") fecha; depois de tocar "Sim, remover" sem destino, o foco vai para o `body` e o Esc não fecha; "Cancelar" fecha nos dois casos. Só afeta quem usa teclado físico (iPad, ou iPhone com teclado; Safari do Mac por hipótese). Severidade menor (G5), não é artefato puro do teste. O restante desse teste depois do Esc não rodou no WebKit: a remoção com destino não está verificada ali.

### `home`: virada da noite
**Artefato do teste, não defeito que o iPhone sentiria.** Em `home.spec.ts:123`, 3 de 6 repetições falharam mostrando a hora anterior (14:20 em vez de 23:00); passou na execução simples. Sonda com 20 voltas: evento perdido 1/20 disparando logo após tocar em "Início" e 0/20 esperando 300 ms. A causa (ouvinte ainda não registrado) é inferida dessa diferença e do código, com amostra pequena. No aparelho, `useNow` também relê a hora a cada 30 s (leitura do código; não observado), então o pior caso seria um atraso curto. Nos outros dois testes "vira", a única falha foi a violação de CSP já atribuída à captura de tela do Playwright.

Não verificado: iPhone ou Safari reais (R-03).
