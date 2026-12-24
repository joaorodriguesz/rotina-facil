# T-083 — revisão (qa-testing)

Data: 2026-12-24. Commit: 9f6f45e (`git diff main...HEAD`). Base: T-083, RF-17, RN-64, SEC-29, D-81.
Método: somente leitura do código e do diff. A suíte e o Playwright não foram executados nesta revisão.

## Verificado por leitura, sem achado
- Asserções: as alteradas nos testes acompanham o texto novo, com o mesmo tipo de comparação. Em `undo.spec.ts`, `toHaveCount(0)` de "Tipo salvo." confere a mensagem da tela (`types.saved`) depois do desfazer; não ficou vazia.
- Não achei em `tests/` asserção ainda presa aos textos antigos.
- `erase.limits` sem "microfone": não há reconhecimento de voz em `src` (D-81); o pedido de permissão de notificação existe (`platform/notices.ts`), então o exemplo é verdadeiro. Nenhum texto dos termos mudou no diff.
- "Há horário livre, mas não no período escolhido." corresponde à condição de `strict_window` (`propose.ts`: atividade restrita com vaga só fora do período).
- "gravar" passou a "salvar" nos textos de `pt-BR.ts`, sem sentido alterado.

## Graves

### G1. "Dá para desfazer em Mais até fechar o app" é falso
Chaves: `items.confirmFixed`, `items.confirmActivity`, `items.scopeOneFixed`, `items.scopeOneSession`, `items.scopeAllFixed`, `items.scopeAllActivity`, `items.editAllFixed`.
O histórico guarda só 20 passos (`HISTORY_MAX = 20`, `src/app/history.ts`; o mais antigo sai) e um desfazer recusado esvazia a pilha inteira.
- Reprodução: remover um item (ler a promessa na confirmação); sem fechar o app, marcar 20 itens de uma subrotina; abrir Mais e desfazer até acabar. A remoção não volta.
- Risco: a pessoa confirma uma remoção contando com um desfazer que pode não existir.
- É a regressão do M1 de T-082, resolvido com "(últimos 20 passos)".
- Sugestão: restaurar "Dá para desfazer em Mais (últimos 20 passos).", ou "Dá para desfazer em Mais: valem as últimas 20 ações, até fechar o app.". Ajustar as asserções de `edit-remove.spec.ts`.

## Menores

- M1. `docs/ux/UX_UI_SPECIFICATION.md` (linha do tutorial) ainda lista "Subrotina: passos"; o app diz "Subrotina: sua lista".
- M2. "janela" virou "período" no motivo de "Não coube", mas a sugestão na mesma tela segue "Ampliar a janela para o dia todo" (`explain.ts`), assim como "Janela atendida…", "Fora da preferência: sem espaço na janela.", "Sem janela definida…" e `week.reasonWindow`. O formulário chama de "Período". "Janelas preferidas" dos tipos é outro conceito e pode ficar.
- M3. SEC-29, `ARCHITECTURE.md` (seção do que o app não faz) e o mockup `24-apagar-dados.html` ainda citam permissão de microfone. Sincronizar (D-81). A frase obrigatória de `frases-obrigatorias.json` continua atendida.
- M4. `tests/e2e/undo.spec.ts`: falta o espaço em `"Tipo salvo"',async`. O comentário de `TypesScreen.tsx` ainda cita "Tipo gravado".
- M5. "Só esta ocorrência" de um fixo grava o passo `itemRemoved`, que agora diz "Remoção do item salva.", mas o item continua cadastrado (a imprecisão já existia em "Item retirado."). Sugestão: "Remoção salva.".

## Resolução

| ID | Situação | Observação |
|---|---|---|
| G1 | Resolvido | textos voltaram a "Dá para desfazer em Mais (últimos 20 passos)" |
| G2 | Resolvido | escapes repostos nas linhas 161 e 237, conferido no commit 634d431 |
| M1 | Resolvido | título do tutorial atualizado na especificação |
| M2 | Aceito | "janela" segue nos tipos (janela preferida); "período" só no motivo, sem ambiguidade para quem usa |
| M3 | Aceito | documentos anteriores ao corte da voz; a tela está correta |
| M4 | Aceito | só comentário e nome de teste, sem efeito no app |
| M5 | Aceito | a remoção de uma ocorrência é remoção do item naquele dia |

## Reavaliação (commit 6b5d667)

Somente leitura do diff; a suíte e o Playwright não foram executados nesta revisão.

- G1 e M1: correções conferidas. M2 a M5: aceitações registradas.

### G2 (grave, novo). Duas asserções com parênteses sem escape
`tests/e2e/edit-remove.spec.ts`, linhas 161 e 237: a expressão regular traz `Mais (últimos 20 passos)\.` em vez de `Mais \(últimos 20 passos\)\.`. Os parênteses viram grupo, a expressão procura "Mais últimos 20 passos." e não casa com o texto do app: os dois testes falham. Correção: repor o escape, como em `main`.

G2 conferido no commit 634d431 (somente leitura).

Veredito: aprovado
