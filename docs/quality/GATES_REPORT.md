# Portões G1 a G10 (T-088, marco M3)

> Dono: `qa-testing`. Execução de 2026-12-24 nesta máquina (Windows 10, Node v26.13.0, AMD Ryzen 7 5700U), na branch da T-088.
> Não é parecer de release. O CI do GitHub **não** foi executado. Nada foi verificado em aparelho real.

## Resultado

| # | Portão | Tipo | Resultado | Evidência (comando: saída) |
|---|---|---|---|---|
| G1 | Tipos | Bloqueia | verde | `npm run typecheck`: sem erros. Lint fora do plano (D-42) |
| G2 | Vitest (N1-N4, N6) | Bloqueia | verde | `npm run test:unit`: 71 arquivos, 1838 testes, todos passando |
| G3 | Corpus do interpretador | Bloqueia | verde | `tests/unit/interpreter-corpus.test.ts`, dentro de `test:unit`. A entrada por texto está fora da interface (D-81) |
| G4 | Camadas, sinks, ícones, CSP, dependências | Bloqueia | verde | `check:static` (layers 189, sinks 189, icons 194, i18n 188 arquivos, 0 violações); `check:static:selftest` 111 verificações; `test:unit-node` 35 de 35; `check:ux` 24 frases; `build` com CSP injetada e `check:bundle` 0 achados; `npm audit --omit=dev --audit-level=high` 0 vulnerabilidades; `npm ls --omit=dev` só `preact@11.3.0` |
| G5 | E2E, N5 e N8 | Bloqueia | verde | `npm run test:e2e` (Chromium, Microsoft Edge instalado): 261 de 261, nenhum pulado |
| G6 | Rastreabilidade RN | Bloqueia | verde | `npm run check:trace`: 61 RN, 49 confirmadas, 49 com teste, 0 pendentes. Limites abaixo |
| G7 | Cobertura do núcleo | Alvo 80% | 98,89% das linhas | `npm run test:coverage` (domain, interpreter, persistence): linhas 3046/3080; instruções 94,53%; ramos 87,84%; funções 98,36%. Não mede UI nem `app` |
| G8 | axe, telas entregues | Bloqueia | verde | Dentro de G5, sem `serious` nem `critical`; telas e limites em `ACCESSIBILITY.md` |
| G9 | Tamanho e tempos | Informativo | dentro do orçamento | Abaixo |
| G10 | WebKit | Informativo | **falhou** (165 de 239) | Abaixo |

## G9: tamanho e tempos
- `npm run check:size`: 12 arquivos, 465035 B brutos (454,14 KB), 156101 B comprimidos (152,44 KB). Orçamento de referência de 500 KB comprimidos.
- NFR-02 (propor a semana, `npm run measure:proposal`, cenário de 30 sessões): mediana de 1,39 ms no Node e 1,00 ms no Edge sem limitação de CPU.
- No máximo de RN-73 (60 fixos, 40 atividades), "Não coube" **com sugestões** passa de 1 s com a CPU limitada: medianas de 1,8 a 5,2 s (4x) e de 2,9 a 8,5 s (6x). Ver `PROPOSAL_PERFORMANCE.md`.
- NFR-01 (interpretar) e NFR-03 (resposta da interface): **não medidos**.
- Os tempos são desta máquina. O aparelho de referência é desconhecido (R-13).

## G10: WebKit
- `npm run test:webkit`: 165 passaram, 59 falharam, 15 pulados (specs que exigem Chromium), saída 1. Informativo: não bloqueia.
- 47 das 59 falhas registram violação de `style-src-elem`, a limitação da captura de tela no WebKit já descrita em `TEST_STRATEGY.md` (seção 8). Não foi conferido, uma a uma, se é a única causa.
- As outras 12 (em `block-steps`, `accessibility`, `my-use`, `settings`, `shell`, `scroll`, `undo-scroll`, `tutorial` e `subroutine`) **não têm causa analisada**: podem ser defeito do app ou limitação do ambiente.
O WebKit do Playwright não substitui o Safari do iPhone (R-03).

## G6: o que a rastreabilidade não prova
O portão confere que o ID aparece no título de um teste, não que cada cláusula da regra esteja coberta. Os testes que fecharam as 17 pendências estão em `tests/unit/business-rules-closure.test.ts`, além dos testes de alínea (sufixo `a`) já existentes.

**Adiado por D-81** (entrada por texto e voz fora da interface; o código do interpretador segue no repositório, alcançável só pela rota não anunciada `#/texto`):
- RN-14, RN-30, RN-31 e RN-32: testadas no código, sem uso pela interface entregue.
- RN-12: a janela "depois do trabalho" **não está implementada** (o interpretador responde "Não entendi"). O restante da regra é testado.
- RN-40: o tipo por palavra-chave ou "Outros" só é atribuído pelo interpretador e pela revisão, fora da interface.
- Cláusulas de interpretador de RN-02 (arredondamento com aviso), RN-10 (abaixo de 15 min sobe com aviso) e RN-11 (total semanal): sem uso pela interface entregue.
- RN-30 (texto vindo de voz) e a exceção de voz da RN-70: **não implementadas**, porque não há voz.

**Outras diferenças em relação ao texto da regra** (para `business-product` decidir; nada foi alterado):
- RN-24: os motivos são janela atendida, fora da preferência, sem janela e ajuste manual. O exemplo "único espaço do dia" não existe.
- RN-77: no limite de 30 itens o app oferece apagar, sem mencionar exportar.

## RF Must e tarefas
RF-01 e RF-03 a RF-05 foram implementados no código e adiados na interface por D-81. Os demais RF Must (06 a 10, 12 a 16, 18 a 20, 24, 25, 27 e 29) têm tarefa concluída no `TASK_BACKLOG.md`. Dos Should, RF-02 e RF-26 saíram por D-81.

## Defeito encontrado e corrigido nesta tarefa
`pwa-flows.spec.ts` falhava de forma intermitente ao remover um fixo. A pergunta "Remover" punha o foco em "Cancelar" um quadro depois de aparecer (`useEffect`) e podia tirar o foco de "Remover": o Enter cancelava. Era do app. O foco passou a ser posto no mesmo quadro (`useLayoutEffect`) nas confirmações de remover e apagar. Teste de regressão em `edit-remove.spec.ts` (falhava antes da correção); o fluxo passou 48 de 48 repetições depois dela.

## O que continua não verificado
Aparelhos reais (V1 a V9; iPhone em `TEST_STRATEGY.md` 9.1), TalkBack (T-087), CI no GitHub, deploy e rollback (T-069 a T-072, T-089 a T-092).
