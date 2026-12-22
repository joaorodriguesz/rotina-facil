# Revisão T-010 — varredura de segredos e de dados pessoais

Revisor: devops-platform (não é o dono). Data: 2026-12-22. Somente leitura: sem push, merge, reescrita, remoção ou commit.
Ponta revisada: `924aa89`. Base: `origin/main` = `3e50869` (igual ao `git ls-remote`, que mostra só a `main`).

Veredito: aprovado

## O que foi verificado (buscas próprias)
- **Intervalo a enviar** (`origin/main..HEAD`, 349 commits): `git log -p -m`, com mensagens, autores e committers; 382 caminhos tocados.
- **Arquivos rastreados**: 525, linha a linha.
- **Padrões**: tokens (GitHub, `sk-`, AWS, Google, Slack, JWT, Bearer), `-----BEGIN`, URL com credencial, atribuição de senha/token/chave, e-mail, CPF (com e sem pontuação), telefone, caminhos de usuário (Windows e Unix), AppData, ids de sessão `local_`, UUID.
- **Resultado**: nenhum segredo, chave, CPF, telefone real, caminho com usuário da máquina, AppData, id de sessão ou UUID. As ocorrências de `secret` e de `@` em `tests/unit/` são marcadores de teste; o e-mail e o telefone em `.claude/agents/ux-ui-design.md` são exemplos fictícios. O único e-mail pessoal está nos metadados dos commits (M1).
- **Arquivos sensíveis**: não há `.env` (só `.env.example`, sem valores), `.pem`, `.key`, `local/` nem exportação `rotinafacil-*.json` rastreados ou nos caminhos do intervalo; o `.gitignore` cobre todos (conferido com `git check-ignore`).
- **Binários e imagens**: os únicos binários rastreados são 25 PNG de mockups. Abri os 25 e também as 12 versões antigas que existem só no histórico (37 objetos): dados fictícios, sem nome real, e-mail, telefone, caminho ou outra janela do computador. Os blocos PNG são só `IHDR`, `IDAT` e `IEND` (sem metadados).
- **Critério de aceite da T-010**: varredura feita, e-mail e nome conferidos, resultado em `docs/security/SECRET_SCAN_T-010.md` sem imprimir segredo nem dado completo. As conclusões do relatório conferem com as minhas.

## Achados
Nenhum achado grave.

| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: o e-mail pessoal está como autor e committer dos commits (A1 do relatório). Já é público nos 10 commits do remoto, e o push o repete em todos os novos. Não é segredo, mas a pessoa precisa decidir **antes do push** entre aceitar ou reescrever com o endereço `noreply` | Pendente de decisão da pessoa |
| M2 | menor: o relatório diz "mais 347" commits; em `356065a` eram 348, e com o commit do relatório são 349 | — |
| M3 | menor: o relatório registra só 3 imagens abertas | Coberto por esta revisão (37 de 37) |

## Limites
- Busca por padrão não acha segredo sem formato conhecido, codificado ou fragmentado, nem garante que um texto comum não descreva a rotina real; isso só a pessoa confirma.
- Gitleaks e Trivy não foram usados. Secret scanning e proteção da `main` são da T-011.
- Este arquivo e os commits posteriores a `924aa89` (inclusive a mesclagem) precisam de varredura do intervalo novo antes do push.
