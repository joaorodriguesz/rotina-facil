# T-010: varredura de segredos e de dados pessoais

> Departamento: `security-privacy` · Data: 2026-12-22 · Somente leitura do histórico
> (sem push, merge, reescrita ou exclusão). Referências: SEC-06, SEC-24 a SEC-27, D-51.
> Este documento vai para o repositório público: nenhum valor sensível é reproduzido.

## Veredito

**APTO para publicar**, com **uma condição**: a pessoa aceitar que o e-mail pessoal usado
como autor dos commits fique público (achado A1). Não foi encontrado segredo, token, chave
nem credencial.

## Escopo

| Item | Valor |
|---|---|
| Branch de trabalho | `task/t-010-pessoa-varredura-de-segredos-e-de-dados-` |
| Último commit varrido | `356065a` |
| Commits alcançáveis por qualquer referência | 358 |
| `main` local | 357 commits, 347 à frente de `origin/main` |
| Já no remoto (`origin/main`, `3e50869`) | 10 commits |
| `origin/main..HEAD` | 348 commits (347 da `main` e 1 da T-010) |
| Objetos lidos (conteúdo de arquivos e commits, mais o índice) | 1.465, cerca de 17,7 MB |
| Referências no remoto (`git ls-remote`) | só `main` |
| Tags, stash, notas | nenhuma listada |

## Método

Ferramentas já instaladas (`git`, `grep`, `node`); nada foi instalado.

1. Script temporário em `node`, fora do repositório: `git rev-list --objects --all` mais o
   índice, leitura de cada objeto com `git cat-file --batch` e busca por padrões. Cobre o
   conteúdo de todas as versões de arquivo e as mensagens, autores e committers.
2. Padrões: tokens do GitHub, `sk-`, AWS, Google, Slack, JWT, blocos `-----BEGIN`, `Bearer`,
   URL com credencial, atribuição de senha/token/chave, e-mail, CPF, CNPJ, telefone, CEP,
   caminhos locais, IPs privados, ids de sessão e UUIDs.
3. Nomes de todos os caminhos do histórico (525): `.env*`, `.pem`, `.key`, `.p12`, `.pfx`,
   `rotinafacil-*.json`, `local/`, logs, resultados de teste, bancos, compactados, imagens.
4. Leitura de amostras: frases de teste e do corpus, nomes próprios, fatos sobre a pessoa,
   `.env.example`, `.claude/settings.json`, `.factory/product.json`, origem dos pacotes em
   `package-lock.json`.
5. Imagens: 37 objetos binários, todos capturas de mockup; sem blocos de metadados de texto
   ou EXIF. Abertas visualmente: índice e telas 07, 08 e 18.

## Achados

| ID | Severidade | Achado | Onde | Situação |
|---|---|---|---|---|
| A1 | Média (privacidade) | E-mail pessoal (`joa***@gmail.com`) como autor e committer dos 358 commits | Metadados do Git; não aparece no conteúdo dos arquivos nem no corpo das mensagens | Já público nos 10 commits do remoto; o push o repete em mais 347. Precisa de decisão da pessoa |
| A2 | Baixa (privacidade) | Primeiro nome, usuário do GitHub e contexto de uso: aprovações e decisões nomeadas, uso só pela própria pessoa, tipo de aparelho (Android, sem iPhone), rotina de exemplo dada no pedido (marcada como exemplo) | `.factory/product.json`, `docs/planning/`, `docs/readiness/`, `docs/discovery/`, `README.md`, `CHANGELOG.md` | Esperado para o projeto; a pessoa deve saber que fica público |
| A3 | Informativa | Um caminho local do repositório (`C:\dev\...`), sem nome de usuário; menções a "scratchpad" sem caminho | `docs/delivery/reviews/` (T-018, T-029 a T-032) | Sem ação necessária |
| A4 | Informativa | Arquivos de trabalho da Factory vão junto: `CLAUDE.md`, `.claude/agents/`, `.claude/settings.json`, `governance/`, `.factory/` | Raiz do repositório | Sem segredo; publicação é escolha da pessoa |

Falsos positivos conferidos:

- e-mail e telefone em `.claude/agents/ux-ui-design.md` são exemplos fictícios do guia de mockups;
- endereços em `tests/unit/decoders.test.ts` são chaves de teste com `@`, não e-mails;
- valores `secret` em `tests/unit/db.test.ts` e `decoders.test.ts` são marcadores de teste
  que verificam que dado pessoal não vaza;
- `nor***@anthropic.com` é a linha de coautoria dos commits.

Sem ocorrências: tokens e chaves nos formatos listados, URL com credencial, CPF, CNPJ, CEP,
IP privado, id de sessão, UUID, caminho com nome de usuário da máquina, `.env` (só
`.env.example`, sem valores), `.pem`, `.key`, `rotinafacil-*.json`, `local/`. Os 102 pacotes
com `resolved` no `package-lock.json` apontam para `registry.npmjs.org`. O `.gitignore` cobre
os itens de SEC-26.

### Opção para A1

Se a pessoa não quiser expor mais o e-mail: configurar o endereço `noreply` do GitHub e
reescrever os commits ainda não enviados **antes** do push. A reescrita muda os hashes,
inclusive os citados em revisões e evidências, e não remove o e-mail dos 10 commits já
publicados. É ação separada, que exige "sim" próprio. Não foi feita.

## Não coberto

- Busca por padrão não garante ausência: segredo sem formato conhecido, codificado ou
  fragmentado, e frase ou dado real escrito em texto comum podem passar (limite de SEC-27).
  A resposta a "há frase ou rotina real?" depende de a pessoa confirmar.
- Demais capturas de tela não foram abertas uma a uma (o texto dos HTML foi varrido).
- Objetos não alcançáveis por referência e reflog (não são enviados por um push).
- Gitleaks, Trivy e Semgrep não foram usados (D-51: varredura local e secret scanning).
- Vulnerabilidades em dependências e no código (SAST, SCA) não fazem parte da T-010.
- Secret scanning do GitHub e proteção da `main`: são da T-011 e não foram verificados.
- 2FA da conta (SEC-26) e outro conteúdo em `joaorodriguesz.github.io` (SEC-06): conferência
  manual da pessoa, ainda sem registro aqui. SEC-06 deve ser respondida antes de ativar o Pages.

## Observações para quem publicar

- Enviar só a `main`; não usar `git push --all` nem `--mirror`.
- Commits criados depois de `356065a` (inclusive o deste relatório e a mesclagem) precisam de
  nova varredura do intervalo novo antes do push (T-010 vale para todo push de código).
- O backlog ordena T-010, depois T-011 (proteção da `main`), depois T-013 (Pages), e D-57
  registra "merge no remoto só após proteção da main". Conferir essa ordem antes do push.
