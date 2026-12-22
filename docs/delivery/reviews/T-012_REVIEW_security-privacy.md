# T-012: revisão de security-privacy

Veredito: aprovado

Data: 2026-12-22. Branch `task/t-012-pagina-minima-sem-dados-e-roteiro-do-tes` (`git diff main...HEAD`), dono `devops-platform`. Sem commit, push, instalação nem alteração no GitHub (só leitura).

## Verificado
- **Critérios de aceite (linha T-012):** página mínima construída por `scripts/build.mjs --f0v`; busca no pacote por `<script src` de outra origem e URL externa sem achados; roteiro com passos, riscos, rollback e retirada; checklist de `/saas-deploy check` preenchido (a saída do script não foi reexecutada nesta revisão); campo SEC-06 presente. Atendidos.
- **Workflow:** só `workflow_dispatch`; `contents: read`, com `pages: write` e `id-token: write` apenas em `deploy`; `build` restrito à `main`; as 4 ações fixadas por SHA, conferidos contra as tags pela API (checkout v7.0.1, setup-node v7.2.0, upload-pages-artifact v5.0.1, deploy-pages v5.0.1); sem secrets, sem `npm ci`, sem entradas nem `${{ }}` em `run:` (sem caminho de injeção). Publica só `dist-f0v/`, cópia de `f0v/`; o app não entra.
- **Dados pessoais:** `f0v.js` não grava nem envia nada; mostra protocolo, contexto seguro, suporte a service worker e caminho. CSP injetada e `noindex`.
- **SEC-06 (leitura em 2026-12-22):** confirmado Pages ativo em `calculus`, `safe-deck` e `stack-learn` (mesma origem, fonte `main` `/`). Nas páginas iniciais há scripts de jsDelivr, cdnjs, unpkg (`mqtt` sem versão nem integridade) e maxcdn. SEC-06 não está atendida; não bloqueia T-012 nem a página sem dados, mas bloqueia publicar o app real.
- **Roteiro:** 359 commits na `main` local fora do remoto (conferido); habilitar por Actions, retirar por `DELETE .../pages` e a ressalva de que o push não se desfaz estão coerentes (leitura, não ensaiado). `github-pages` ainda não existe (0 ambientes); `GITHUB_TOKEN` padrão é leitura.
- **Comandos:** `typecheck`, `build` (check:bundle OK, 3 arquivos), `check:static` (saída 0; 35 RN ainda sem teste, aviso preexistente), `test:unit-node` (25/25), build `--f0v` (OK). O workflow e o `ci.yml` nunca rodaram no GitHub.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: `check-bundle` é contornável. Passaram na sonda: `//host` em `srcset` (segunda URL), `//localhost` e `//[::1]`, `\/\/host` sem esquema, `https:host`, esquema por entidade HTML, `>` em atributo antes de `src`, escapes em CSS/JS e URL montada em partes. É rede contra descuido, não contra código hostil; o bloqueio em execução é a CSP. Vale dizer isso no cabeçalho do script e, se barato, cobrir `srcset` | — |
| M2 | menor: o roteiro (SEC-06) só diz "ler ou apagar". Script na mesma origem também pode alterar os dados, envenenar o Cache Storage quando houver service worker (comprometimento persistente), abrir o app em iframe (CSP por `<meta>` não tem `frame-ancestors`) e usar permissões já concedidas à origem | — |
| M3 | menor: faltam opções sem custo em SEC-06: (a) publicar o RotinaFácil, ou mover os três sites, em uma organização gratuita do GitHub, que tem origem própria (muda D-24 ou os endereços; conferir a documentação antes); (b) tirar os scripts de CDN dos três sites. A opção (b) reduz o risco, mas não atende SEC-06 ao pé da letra sem revisão do código copiado | — |
| M4 | menor: `build.mjs --f0v --outDir <pasta>` apaga a pasta informada sem limite (`--outDir .` apagaria o repositório). Recusar a raiz e seus ancestrais | — |
| M5 | menor: o critério de T-013 pede "nenhum outro conteúdo na origem"; com o "SIM" atual, registrar em T-013 a exceção aceita por João para a página sem dados, sem marcar SEC-06 como atendida | — |
