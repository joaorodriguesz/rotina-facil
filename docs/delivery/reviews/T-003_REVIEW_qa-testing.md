# Revisão T-003 — qa-testing

Veredito: aprovado

Revisor: `qa-testing` (não é o dono; dono: `ux-ui-design`). Branch `task/t-003-alinhar-textos-e-mockups-de-ux-pendentes`, `git diff main...HEAD` (10 arquivos: 5 mockups/spec, `frases-obrigatorias.json`, `check-ux-phrases.mjs`, `package.json`, `test-commands.json`, backlog).

## O que foi verificado
- Critério de aceite de T-003 contra os HTML lidos (diff e grep):
  - Tela 02: "Instale antes de cadastrar a rotina" e link "exporte antes de instalar" presentes (já existiam; só a frase foi fixada).
  - Tela 24: "não revoga permissões dadas ao navegador", "não apaga arquivos que você já baixou", "cópias na nuvem do aparelho", "copiado para a área de transferência", "Limpar dados do site" e "Descartar cópia" com o aviso de D-50. Presentes na tela e na anotação.
  - Tela 16: aviso de texto claro sem cifra, Compartilhar e "Copiar texto do JSON", e "não há como voltar ao estado anterior dentro do app" (SEC-34, SEC-35). Presentes.
  - Tela 18: bloco "Descartar cópia" e variação de recuperação com "Seus dados continuam como estavam", `rotinafacil-raw`, texto claro e "o app não consegue apagar depois". Presentes.
  - Tela 04: aviso prévio por toque e rótulo cauteloso (SEC-16). Presentes (ver M1).
  - Tela 15: opção "Mostrar o nome do tipo no aviso" e texto genérico "RotinaFácil: você tem itens pendentes" (D-47). Presentes.
- Só mockups, spec e script de verificação; nenhum código de produto alterado (T-003 pede "sem código"; o script e o `check:ux` são o meio de verificação que a própria tarefa pede).
- Estilo: nas 6 telas não há emoji (busca por faixas Unicode), nem recurso externo (`http(s)`, `<link>`, `<script>`, `@import`, `url()`); ícones por SVG embutido (`<use href="#...">`). Estilo minimalista mantido; os blocos novos reutilizam as classes existentes (`bn`, `nt`, `btn`).
- Teste do script com cópia em pasta temporária (fora do repositório, removida depois):
  - trocar "Descartar cópia" na tela 24: falha, exit 1, aponta arquivo, frase e origem;
  - remover `02-instalar.html`: falha com "arquivo não encontrado";
  - lista `[]`: passa com "0 frases" (ver M2).
- Execuções neste branch: `npm run check:ux` ok (22 frases); `npm run check:static` ok (0 violações); `npm run typecheck` ok; `npm run build` ok. `git status` limpo antes da revisão; nada alterado além deste arquivo.
- Suficiência das 22 frases contra SEC-16, SEC-29, SEC-34, SEC-35, D-47 e D-50: cobertas, com a exceção do G1.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: SEC-29 exige que a tela 24 declare também que o app não apaga "o que o GitHub registrou de acesso". Esse texto não existe em `24-apagar-dados.html` (0 ocorrências de "GitHub" na tela 24 e na 18), nem na spec da tela 24, e portanto não está na lista de frases. O critério de T-003 manda a lista cobrir SEC-29; ela cobre quatro dos cinco "não faz" e deixa passar o quinto. Sem a frase, T-058, T-061 e o E2E de SEC-29 herdam a lacuna. | Resolvido: frase de SEC-29 sobre o GitHub adicionada às telas 24 e 18, à spec e à lista (agora 24 frases); reconferido por mim, `check:ux` ok e falha se a frase da tela 24 for removida (cópia temporária) |
| M1 | menor: o rótulo cauteloso aparece com duas redações. A tela usa "Tentando reconhecer no aparelho; pode usar o serviço do navegador" (a frase fixada), a anotação do mockup diz "Tentando no aparelho; pode usar o serviço do navegador" (texto literal de SEC-16). Escolher uma redação e usar nas três. | Resolvido: a tela 04 usa a mesma redação nos dois lugares (reconferido) |
| M2 | menor: `check-ux-phrases.mjs` passa com lista vazia ("0 frases") e procura no arquivo inteiro, então uma frase que só sobra na anotação do mockup (fora da tela) também passa. Sugerido: falhar com lista vazia e, quando possível, restringir a busca ao conteúdo da tela. | Parcial: lista vazia agora falha (exit 1, testado em cópia temporária); a busca continua no arquivo inteiro, aceito como menor |
| M3 | menor: SEC-16 também exige "revogar o aceite" em Configurações; isso só consta na anotação da tela 04, e a tela 15 não tem a linha nem frase fixa. Pode ser coberto em T-075 ou T-080, mas vale registrar. | — |
| M4 | menor: não há frase fixa para o texto de recuperação como tela própria ("Não foi possível iniciar o app"). O título da variação só aparece como anotação na tela 18. Aceitável nesta fase, mas T-067 deve ter a sua própria verificação. | — |

## Tabela de resolução
| ID | Tipo | Situação | Quem resolve |
|---|---|---|---|
| G1 | grave | Resolvido | `ux-ui-design` |
| M1 | menor | Resolvido | `ux-ui-design` |
| M2 | menor | Parcial | `ux-ui-design` / `qa-testing` |
| M3 | menor | Aberto | T-075 ou T-080 |
| M4 | menor | Aberto | T-067 |

Reavaliação (commit 8ec0c4f): G1 resolvido; `npm run check:ux` (24 frases), `check:static`, `typecheck` e `build` passam; M3 e M4 seguem para T-075/T-080 e T-067. Veredito: aprovado.
