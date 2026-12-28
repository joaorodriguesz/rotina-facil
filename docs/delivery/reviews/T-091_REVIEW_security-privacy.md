# T-091: revisão de segurança e privacidade (2026-12-27)

> Revisor: `security-privacy`. Commit `122b5ad`: `DEPLOY_CHECKLIST_T-091.md`, `pages-app.yml`,
> `deploy.json`, contra o aceite da linha T-091. Nada foi alterado, enviado ou publicado.

## O que foi conferido

- **Refeito aqui:** `check:static` (0 violações), `npm ls --omit=dev` (só `preact@11.3.0`), CSP no HTML
  publicado, cabeçalhos do Pages, scripts externos nas páginas iniciais de `calculus`, `safe-deck` e
  `stack-learn` (conferem com a tabela), `test:unit-node` (35 de 35).
- **GitHub (somente leitura):** proteção da `main` sem check obrigatório e com `enforce_admins`;
  secret scanning e push protection ligados, sem alertas; Dependabot desligado; ambiente
  `github-pages` só `main`; `origin/main` em `9589dca`, sem diferença de código para `5ff510a`.
- **Amostra de "Atendido":** SEC-01, 02, 03, 04, 05, 12, 19, 31, 33 e 35. Os testes e trechos citados
  existem. Ressalva só em SEC-35 (M4). Os "Não atendido" amostrados também conferem.
- **Não refeito:** suíte Vitest, E2E, varredura do histórico, `npm audit`.

## Workflow

Pela leitura, deve funcionar:

- os scripts `typecheck`, `test:unit`, `test:unit-node`, `check:static`, `build`, `check:bundle` e
  `test:e2e` existem;
- `PW_CHANNEL=chrome` é lido por `playwright.config.ts` (projeto `chromium`, herdado por
  `tests/e2e/pwa.ts`);
- os passos são os do `ci.yml`, que passou no GitHub em `9589dca`, em cerca de 6 a 7 minutos; o limite
  de 20 minutos é suficiente;
- o E2E não escreve em `dist/` (o harness grava em `dist-harness/`);
- permissões, SHAs, gatilho manual e restrição à `main` não mudaram.

Não houve validação por parser de YAML nem execução no GitHub. `deploy.json` segue
`configured: false`, coerente com o aceite.

## Graves

**G1. O risco de SEC-06 está descrito abaixo do real.** O documento fala em ler, alterar ou apagar a
agenda, e o rascunho do "sim" reduz para "ler ou apagar". Faltam dois efeitos:

- **Troca do código do próprio app.** O Cache Storage é da origem inteira. `src/pwa/sw.ts` confere o
  hash só na instalação e depois serve o que estiver no cache `rf-...`. Um script de outro site pode
  substituir o `index.html` ou o JavaScript em cache (e com isso a CSP, que é uma `<meta>` nesse HTML).
  O código trocado roda dentro do RotinaFácil nas aberturas seguintes, inclusive sobre dados digitados
  depois, até uma versão nova, um reparo que funcione ou a limpeza dos dados do site. `recover.js` sai
  do mesmo cache e também pode ser trocado.
- **Envio dos dados para fora.** "Ler" feito por código externo significa poder copiar a agenda para um
  servidor de terceiro.

Base: leitura do código e do funcionamento do navegador; nenhum ataque foi executado, e não há indício
de que algum desses sites ou CDNs seja hoje malicioso.

Correção: acrescentar os dois efeitos na seção "SEC-06", no item 1 de "O que falta" e no risco (1) do
rascunho do "sim". João aceitou em 2026-12-22 a versão curta, então convém que veja a completa antes de
decidir. `SECURITY_REQUIREMENTS.md` (T2) e o runbook têm a mesma omissão; registrar como pendência.

## Menores

**M1. Faltam saídas simples para SEC-06.**

- O próprio requisito permite manter os três sites se forem estáticos próprios, sem JavaScript de
  terceiros e revisados: copiar as bibliotecas para cada repositório (Bootstrap, `math.js`,
  `regression`, `mqtt`, fontes) ou remover o que não for usado. É preciso olhar todas as páginas, não só
  a inicial.
- Publicar o RotinaFácil em uma organização gratuita do GitHub dá outro endereço
  (`<organização>.github.io`) sem custo
  ([tipos de site e planos](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages),
  consultado em 2026-12-27). Muda o endereço (exportar antes) e é ação restrita. A tabela só oferece
  domínio próprio, com custo, para mudar de endereço.

**M2. Falta o passo depois de resolver SEC-06.** Desativar ou limpar os outros sites não desfaz o que já
estiver no aparelho. Antes de dados reais: limpar os dados do site no navegador (exportando antes o que
quiser manter, se for o caso) e reinstalar o app.

**M3. SEC-22 e o workflow divergem no texto.** O requisito fala em `pages.yml` com publicação a cada
merge (`push`); o workflow é manual, o que é mais restritivo e adequado. O checklist não diz que o texto
do requisito ficou desatualizado.

**M4. SEC-35 "Atendido" com verificação incompleta.** O requisito pede teste do nome e do `.gitignore`
com arquivo de exemplo; o nome é testado em `migration.spec.ts`, mas o `.gitignore` foi conferido à mão
(não há teste). O mesmo vale em menor grau para SEC-18 (`npm ls` fora do CI, já declarado).

**M5. Efeito dos testes na reversão.** O tempo não é desconhecido por completo: o CI com os mesmos
passos leva de 6 a 7 minutos. Um E2E instável passa a poder barrar uma reversão urgente, e o relatório do
Playwright não é guardado como artefato para diagnóstico. Registrar no rollback.

## Resolução

Reavaliação em 2026-12-27, no commit `79a06a7`, por leitura do diff; sem testes. Os achados acima
descrevem o commit `122b5ad`.

**M6 (novo).** SEC-35 passou a "Não verificado" e é tipo B, mas não entrou em "O que falta
(bloqueantes)" nem na tabela do pedido de "sim". Incluir antes de enviar o pedido.

| Achado | Gravidade | Situação | Quando |
|---|---|---|---|
| G1 | Grave | Resolvido | — |
| M1 | Menor | Resolvido | — |
| M2 | Menor | Resolvido | — |
| M3 | Menor | Resolvido | — |
| M4 | Menor | Resolvido | — |
| M5 | Menor | Resolvido | — |
| M6 | Menor | Resolvido | Antes de enviar o pedido de "sim" |

Os requisitos declarados como não atendidos ou não verificados continuam bloqueando o primeiro deploy
valendo (seção 7 dos requisitos); isso não conta como falha desta revisão.

Veredito: aprovado
