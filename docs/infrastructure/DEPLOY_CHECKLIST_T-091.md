# T-091: checklist do primeiro deploy (2026-12-27)

> Dono: `devops-platform`. Alvo: `https://joaorodriguesz.github.io/rotina-facil/` (já publicado, com o
> "sim" de João). Nada foi publicado, enviado ou configurado nesta tarefa. Requisitos:
> [SECURITY_REQUIREMENTS.md](../security/SECURITY_REQUIREMENTS.md) (B bloqueia; R é recomendado).

## Resumo

| Situação | Total | B | R |
|---|---|---|---|
| Atendido | 27 | 24 | 3 |
| Não atendido | 6 | 6 | 0 |
| Não verificado | 2 | 2 | 0 |

**O app está no ar, mas ainda não cumpre o que o projeto exige para "valer" com dados reais.**
Pela seção 7 dos requisitos, um B não atendido bloqueia o primeiro deploy valendo.

## O que falta (bloqueantes), em linguagem simples

1. **Seus outros sites podem mexer nos dados do app (SEC-06).** `calculus`, `safe-deck` e `stack-learn`
   estão no mesmo endereço base. Um código deles, ou de um serviço externo que eles carregam, pode ler,
   alterar ou apagar a agenda no aparelho que abrir um desses sites. Pode também **enviar a agenda para fora** e **trocar o código do próprio app**: o `sw.js` confere o pacote só na instalação e depois serve o que está no cache, que qualquer script do mesmo endereço pode sobrescrever, inclusive o HTML com a política de segurança (conclusão por leitura de `src/pwa/sw.ts`; nenhum ataque foi executado). O aceite de 2026-12-22 vale **só
   para dados fictícios**.
2. **O GitHub não impede mesclar com teste quebrado (SEC-22).** A proteção da `main` não exige o check
   `build`. O workflow de publicação passou a rodar os testes nesta branch, mas isso só vale depois de a
   mudança chegar à `main` do GitHub.
3. **Aviso automático de dependência vulnerável desligado (SEC-20).** Os alertas do Dependabot estão
   desligados no repositório. O `npm audit` do CI continua bloqueando.
4. **Falta a conferência automática dos workflows (SEC-21).** Os arquivos estão corretos, mas nada faz o
   CI falhar se alguém puser uma ação sem SHA ou `pull_request_target`.
5. **Falta a pergunta "há frase ou dado real?" no modelo de Pull Request (SEC-27).**
6. **Apagar dados com a outra janela travada difere do requisito (SEC-28 b).** O app pede para fechar a
   outra janela em vez de assumir o controle. A revisão da T-061 achou o código mais conservador, mas o
   texto do requisito não foi atualizado e não há "sim" registrado.
7. **Verificação em duas etapas da conta GitHub (SEC-26): não verificada.** Só você consegue conferir.
8. **Teste de que arquivos exportados não entram no Git (SEC-35): não verificado.** Falta o teste que o requisito pede, e o `.txt` compartilhado não é coberto pelo `.gitignore`.

## Como foi verificado

Nesta máquina (Windows 10, commit `5ff510a`, `node_modules` já instalado). `git diff origin/main HEAD`
em `src`, `public`, `scripts`, `.github`, `package*.json`, `index.html` e `vite.config.ts` saiu vazio
antes da mudança no `pages-app.yml`: o código testado é o do `main` do GitHub (`9589dca`).

| Comando | Resultado |
|---|---|
| `npm run typecheck`, `check:static`, `check:static:selftest`, `check:ux` | sem falhas |
| `npm run test:unit-node` | 35 de 35 |
| `npm run test:unit` | 71 arquivos, 1838 testes |
| `npm run build`, `check:bundle`, `check:size` | CSP injetada, 0 achados, 152,44 KB comprimidos |
| `npm run test:e2e` (Edge instalado) | 261 de 261 |
| `npm audit --omit=dev --audit-level=high` e `npm audit --audit-level=high` | 0 vulnerabilidades |
| `npm ls --omit=dev` | só `preact@11.3.0` |
| `gh api` (somente GET), `gh run list`, `curl` (GET) | citados em cada linha |

## SEC-01 a SEC-35

| ID | Tipo | Situação | Evidência ou motivo |
|---|---|---|---|
| SEC-01 | B | Atendido | `check:static` (sinks) 0 violações; E2E `entry.spec.ts` "SEC-01: marcação digitada aparece como texto" (rota `#/texto`) |
| SEC-02 | B | Atendido | `scripts/lib/csp.mjs`, `tests/unit/build-csp.test.mjs`; o HTML publicado traz a CSP como primeiro filho do `<head>` e `referrer no-referrer` |
| SEC-03 | B | Atendido | `accessibility.spec.ts` (E-10) percorre as telas entregues escutando `securitypolicyviolation`; passou |
| SEC-04 | B | Atendido | E-10 falha com requisição de outra origem; `check:bundle` 0 achados; passou |
| SEC-05 | R | Atendido | `shell.spec.ts`: iframe de mesma e de outra origem não monta; `erase.spec.ts`: "Cancelar" em foco; `src/pwa/recover.ts` também não monta em moldura |
| SEC-06 | B | **Não atendido** | Há três outros sites na origem (seção abaixo) |
| SEC-07 | B | Atendido | `db.test.ts` (`INCONSISTENT_RECORD`, registro mantido), `channel.test.ts` (lista fechada, sem ação destrutiva), `hostile.test.ts` |
| SEC-08 | B | Atendido | `hostile.test.ts` + `tests/fixtures/hostile/`; `validate.ts` (profundidade 8, nós, chaves proibidas); `exchange-usecases.test.ts`: arquivo grande nem é lido e o estado não muda |
| SEC-09 | B | Atendido | `decoders/common.ts` monta campo a campo (busca por `Object.assign`/`structuredClone` sem uso em importação e decodificadores); `import-validate.test.ts`: `UNKNOWN_KEY` e `MISSING_KEY` |
| SEC-10 | B | Atendido | `domain/text.ts` (controle e direção); `decoders.test.ts` (`2026-02-30`, U+202E, cor hostil); `grid.test.ts` (fora da grade); fixtures hostis |
| SEC-11 | B | Atendido | `backup.test.ts` e `exchange-usecases.test.ts` (falha na cópia, na substituição e na conferência; encerramento entre fases); E2E de arquivo inválido em `exchange.spec.ts` |
| SEC-12 | B | Atendido | `src/pwa/sw.ts`; `install.spec.ts` (cache só com o pacote); `pwa-update.spec.ts` (só `SKIP_WAITING`); `register.ts` com `updateViaCache: 'none'` |
| SEC-13 | B | Atendido | `pwa-update.spec.ts`, `pwa-recover.spec.ts`; `recover.ts` sem `import`; reversão ensaiada ([ROLLBACK_REHEARSAL_T-071.md](ROLLBACK_REHEARSAL_T-071.md)) |
| SEC-14 | R | Atendido | `hostile.test.ts`: mensagens curtas, sem o valor, caminho cortado em 80; fixture de 10 MB |
| SEC-15 | B | Atendido | Por ausência: não há voz (D-81). Busca em `src` por `SpeechRecognition`, `MediaRecorder`, `processLocally`: 0. Se a voz voltar, refazer |
| SEC-16 | B | Atendido | Por ausência, como SEC-15; `about.spec.ts` confere que o texto não cita voz nem microfone |
| SEC-17 | B | Atendido | `terms.test.ts` (permissão só em `platform/notices.ts`); `settings.spec.ts` (só no toque, texto genérico); E-10 sem pedidos na abertura. Tela de bloqueio em aparelho não conferida (T-072) |
| SEC-18 | B | Atendido | `npm ls --omit=dev`: só `preact`; `package-lock.json` versionado. O CI não roda `npm ls` (pendência menor) |
| SEC-19 | B | Atendido | `.npmrc` com `ignore-scripts=true`; `ci.yml` e `pages-app.yml` com `npm ci --ignore-scripts`; CI do `main` verde em 2026-12-25 |
| SEC-20 | B | **Não atendido** | `npm audit` bloqueia no CI (ok). `gh api .../dependabot/alerts`: desligados; `dependabot_security_updates`: `disabled`. `dependabot.yml` está no `main`, sem nenhum PR do robô até hoje (funcionamento não confirmado) |
| SEC-21 | B | **Não atendido** | Workflows conferidos: `contents: read`, escrita só no `deploy`, ações por SHA, sem `pull_request_target`. Falta o script que faz o CI falhar (nenhum em `scripts/` ou `tests/unit/`) |
| SEC-22 | B | **Não atendido** | `gh api .../branches/main/protection`: PR obrigatório, `enforce_admins`, sem force-push nem exclusão, **sem check obrigatório**. Ambiente `github-pages` só aceita `main`. Secret scanning e push protection ligados. Testes antes do deploy: corrigido só nesta branch |
| SEC-23 | B | Atendido | `tests/unit/check-icons.test.mjs` (SVG com script, `on*`, `href` falha) roda em `test:unit-node` no CI; `@playwright/test` fixo em `1.66.1` |
| SEC-24 | B | Atendido | Busca por formatos de token e chave em `git log --all -p` (834 commits): 0; `gh api .../secret-scanning/alerts`: `[]`. Logs de CI e prints não foram lidos |
| SEC-25 | B | Atendido | Varredura antes do primeiro push ([SECRET_SCAN_T-010.md](../security/SECRET_SCAN_T-010.md)); secret scanning e push protection ligados |
| SEC-26 | B | **Não verificado** | `.gitignore` conferido com `git check-ignore` (ok). O 2FA da conta não aparece para o token usado: confira em Settings > Password and authentication |
| SEC-27 | B | **Não atendido** | Nenhum `rotinafacil-*.json` versionado (`git ls-files`). Falta a pergunta sobre frase ou dado real em `.github/pull_request_template.md` |
| SEC-28 | B | **Não atendido** | `erase.test.ts`, `erase.spec.ts` e `pwa-recover.spec.ts` cobrem (a), (c) e (d). O item (b) difere (revisão T-061, achado M1, "Aberto") |
| SEC-29 | B | Atendido | `erase.spec.ts` (frases na tela 24), `pwa-recover.spec.ts` (recuperação) |
| SEC-30 | B | Atendido | E-10: sem outra origem e sem cookies; dependência única `preact` |
| SEC-31 | B | Atendido | Sem gravação de voz (não existe); limpeza de 90 dias em `src/app/tasks.ts` (RN-53), coberta pelos testes unitários; SEC-34 |
| SEC-32 | B | Atendido | E-10 (nenhum pedido na abertura), `terms.test.ts`, `settings.spec.ts`, `storage.spec.ts` |
| SEC-33 | R | Atendido | `about.spec.ts` confere o texto de privacidade em Mais > Sobre (D-52 confirmada) |
| SEC-34 | B | Atendido | `backup.test.ts`, `exchange-usecases.test.ts`, `migration.spec.ts` ("Descartar cópia", falhas e retomada) |
| SEC-35 | B | **Não verificado** (falta o teste de `.gitignore` que o requisito pede) | `exchange.spec.ts` (nada sem toque, aviso antes dos botões, sem chave nova), `migration.spec.ts` (nome `rotinafacil-raw-*.json`), `git check-ignore`. O arquivo compartilhado sai como `.txt`, que o `.gitignore` não cobre (pendência menor) |

## SEC-06: o que há na origem (somente leitura)

`gh api users/joaorodriguesz/repos`, `repos/<repo>/pages` e GET nas páginas, em 2026-12-27. Não há
repositório `joaorodriguesz.github.io`; a raiz responde 404. Publicam Pages:

| Site | Publicação | Código externo na página inicial | Resposta |
|---|---|---|---|
| `/calculus/` | ramo `main` | jsDelivr (Bootstrap com integridade; `regression` sem), cdnjs (`math.js` sem integridade) | 200 |
| `/safe-deck/` | ramo `main` | unpkg (`mqtt`, sem versão fixa nem integridade), fonte de `cdnfonts.com`; há `test-broker.html` no repositório | 200 |
| `/stack-learn/` | ramo `main` | jsDelivr, cdnjs e maxcdn (Bootstrap, parte sem integridade) | 200 |
| `/rotina-facil/` | GitHub Actions | nenhum | 200 |

Limites: só foram lidas as páginas iniciais. Outras páginas desses sites, o que os códigos externos fazem
e os repositórios privados sem Pages não foram analisados.

**Risco que João já aceitou** (2026-12-22, `F0V_PAGES_RUNBOOK.md`): scripts desses três sites, ou dos
serviços que eles carregam, podem ler, alterar ou apagar os dados do app. **Condição: somente dados
fictícios**, escolhendo outra opção antes de qualquer dado real. D-46 e D-61 aceitam o risco residual
**com a regra de não haver outro conteúdo na origem**, regra hoje descumprida. O convite do piloto
(D-86) foi publicado depois e não registra decisão sobre este ponto.

## Workflow de publicação (`pages-app.yml`)

Atende como workflow definitivo **depois da mudança desta branch**, quando chegar à `main` do GitHub:

| Critério | Antes | Agora |
|---|---|---|
| Testes antes do deploy | não rodava (dependia de conferir o CI à mão) | tipos, unitários, estáticos, auditoria, build, pacote e E2E no `build`; `deploy` depende dele |
| Permissões mínimas | ok | igual |
| Ações por SHA com versão | ok | igual (nenhuma ação nova) |
| Só manual e só da `main` | ok | igual |

A mudança **não foi executada no GitHub**. O YAML não passou por validador (não há um disponível aqui).
O nome ficou `pages-app.yml`; o `pages.yml` citado em documentos anteriores é este arquivo.

## Outras pendências (não são requisitos SEC)

- `pages-f0v.yml` continua no repositório. Disparado, **substitui o app** pela página de teste no mesmo
  endereço. O roteiro manda removê-lo (com `f0v/`, `build:f0v` e o teste); T-013 foi dispensada (D-88).
- D-57: aparelho e versão do Chrome não registrados; vários itens do Android sem verificação
  ([ANDROID_TEST_RESULT_T-072.md](../quality/ANDROID_TEST_RESULT_T-072.md)). iPhone não verificado.
- WebKit (informativo) falhava em 2026-12-24 ([GATES_REPORT.md](../quality/GATES_REPORT.md)); não rodado hoje.
- `check:static:selftest` e `check:ux` não rodam no CI (rodaram aqui, sem falhas).
- `deploy.json` continua com `configured: false`.
- O e-mail pessoal nos metadados dos commits é público (achado A1 da T-010).

## Rascunho do pedido de "sim" (NÃO enviado; não vale como aprovação)

Antes de pedir, escolher o que fazer com cada bloqueante. Cada alteração abaixo é ação restrita própria:

| Bloqueante | Para resolver | Alternativa |
|---|---|---|
| SEC-06 | Uma destas: tirar o JavaScript de terceiros dos três sites e revisá-los (o requisito permite); desativar o Pages deles (custo zero; saem do ar; reativável); publicar o app sob uma organização gratuita do GitHub (outro endereço, sem custo); ou domínio próprio (custo). Mudar de endereço exige exportar os dados antes. Depois de resolver, limpar os dados do site no aparelho e importar a cópia | Manter só dados fictícios; **não** declarar o app valendo |
| SEC-22 | Exigir o check `build` na proteção da `main` | Aceite escrito |
| SEC-20 | Ligar os alertas do Dependabot | Aceite escrito |
| SEC-21, SEC-27 | Pequena tarefa: script no CI e linha no modelo de PR | Aceite escrito |
| SEC-28 | "Sim" para atualizar o texto do item (b) | Mudar o código |
| SEC-26 | Você confere o 2FA | nenhuma |
| SEC-35 | Pequena tarefa: teste do `.gitignore` e cobrir o `.txt` | Aceite escrito |

"Aceite escrito" segue a seção 7 dos requisitos: justificativa, responsável, prazo e plano.

> **Ação:** declarar o primeiro deploy "valendo" do RotinaFácil: levar esta branch à `main` por Pull
> Request, disparar `pages-app.yml` e marcar `deploy.json` com `configured: true`.
>
> **Alvo:** `https://joaorodriguesz.github.io/rotina-facil/`, repositório público `joaorodriguesz/rotina-facil`.
>
> **Riscos:** (1) enquanto SEC-06 não for resolvida, os outros sites da conta podem ler, apagar ou enviar para
> fora sua agenda e trocar o código do app; (2) os dados ficam só no aparelho e sem cifra: sem exportar, podem ser perdidos; (3) o GitHub
> Pages não permite cabeçalhos próprios de segurança; (4) iPhone e parte do Android não verificados;
> (5) primeira execução do workflow com testes: pode falhar e, nesse caso, nada é publicado;
> (6) sem revisão de advogado (D-86).
>
> **Rollback:** reverter o commit ruim por Pull Request e disparar o mesmo workflow (ensaiado em cerca de
> 10 minutos; com os testes no `build` somam 6 a 7 minutos, e um E2E instável pode barrar a volta). Não vale para versão que muda o esquema do
> banco (exportar antes e corrigir para a frente, D-63). Tirar do ar: desativar o Pages; o app já
> instalado continua abrindo a versão guardada no aparelho (`F0V_PAGES_RUNBOOK.md`).
>
> **Diferença do requisito:** SEC-22 pede publicar a cada `push`; o workflow é manual.
>
> **Depois:** cada nova publicação continua manual e pede "sim".
>
> Você aprova? Responda com o que decidiu para cada bloqueante.
