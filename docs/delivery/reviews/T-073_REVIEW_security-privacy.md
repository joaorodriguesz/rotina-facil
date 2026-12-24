# Revisão da T-073 — Security & Privacy

- Branch: `task/t-073-declarar-v1-v2-e-v3-iphone-como-nao-veri`, `git diff main...HEAD` (commit `33abdf6`). Data: 2026-12-24.
- Critério: linha T-073 do `TASK_BACKLOG.md`. Foco: nada afirma comportamento do Safari/iPhone como fato.
- Método: leitura do diff e dos textos ao redor. Testes não executados; nenhum resultado é atestado aqui. Nenhum código alterado.

## Graves

### G1. A tela de instalação no iPhone ainda afirma que o app funciona sem internet

`src/ui/screens/InstallScreen.tsx` mostra `install.offline` para Android e iPhone: "Depois de instalado, o app abre e funciona sem internet." Nunca foi testado em iPhone. O aceite pede que nada afirme o comportamento do Safari, e o próprio diff passou a ressalvar a mesma afirmação em `about.install`. A nota `install.ios.untested`, logo acima, fala em passos e "o que acontece depois de instalar", mas a frase seguinte volta a afirmar sem ressalva. Contradiz também a seção 9.1 de `TEST_STRATEGY.md` (uso sem internet "não verificado") e a linha do CHANGELOG.

Correção sugerida: no iPhone, usar "pode" ou "ainda não testado" nessa frase (chave própria ou mostrar a nota depois dela), e conferir no E2E.

## Menores

### M1. "No iPhone o risco é maior" é afirmado sem ressalva
`myUse.iphone` (tela "Meu uso"): o restante da frase usa "pode", a comparação de abertura não. Sugestão: "No iPhone o risco pode ser maior".

### M2. "você importa o arquivo" pressupõe que importar funciona no iPhone
`install.ios.export`: exportar e importar no iPhone são a V2, não verificada (R-03: podem falhar no app instalado). A nota ao fim dos passos cobre "o que acontece depois de instalar", mas fica longe desta frase, que orienta uma ação da qual dependem os dados da pessoa. Sugestão: "você tenta importar o arquivo (ainda não testado no iPhone); guarde-o".

## Conferido sem defeito

- `TEST_STRATEGY.md` 9.1: V1, V2 e V3 como "não verificado", com D-57, R-02 e R-03; WebKit e user agent simulado declarados como não substitutos; empréstimo registrado com a espera de 7 dias. O README diz o mesmo sobre o WebKit.
- `about.install`, `subReminder.ios`, `settings.notices.ios`: ressalvados. `install.ios.risk`, `reminder.iphone` e `terms.9`: usam "pode". Os passos 682 a 684 são instruções e têm a nota de não testado.
- Manifesto: "funciona sem internet" é genérico, sem citar iPhone; fora do aceite desta tarefa.
- Sem mudança em permissões, rede, armazenamento ou dados pessoais. Os termos não mudaram.

## Resolução

| Achado | Gravidade | Situação | Evidência |
|---|---|---|---|
| G1 | Grave | Resolvido | Chave `install.ios.offline` ressalvada no iPhone (InstallScreen.tsx); asserção em tests/e2e/first-run.spec.ts; E2E chromium 260 aprovados |
| M1 | Menor | Resolvido | `myUse.iphone`: "o risco pode ser maior" |
| M2 | Menor | Resolvido | `install.ios.export`: "tenta importar o arquivo (ainda não testado no iPhone); guarde-o" |

Reavaliação de `df4bd3a` por leitura do diff: G1, M1 e M2 conferidos, sem achado novo. As seções acima descrevem o estado em `33abdf6`. O resultado de E2E citado na tabela é de quem corrigiu; este revisor não executou testes.

Veredito: aprovado
