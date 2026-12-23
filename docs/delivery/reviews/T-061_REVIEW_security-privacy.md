# T-061: revisão de segurança e privacidade

- Data: 2026-12-23
- Revisor: security-privacy
- Escopo: `git diff main...HEAD`, branch `task/t-061-apagar-todos-os-meus-dados-24-com-blocke` (commit `8b1efdc`)
- Aceite: linha T-061 de `docs/planning/TASK_BACKLOG.md`; SEC-05, SEC-11, SEC-28 e SEC-29
- Limite: IA não substitui parecer jurídico.

## Verificações executadas

| Verificação | Resultado |
|---|---|
| `vitest run tests/unit/erase.test.ts tests/unit/storage-keys.test.ts` | 11 de 11 passaram |
| `playwright test tests/e2e/erase.spec.ts` (Chromium e WebKit, sobre o `dist` já existente, sem novo build) | 8 de 8 passaram |
| Leitura do diff e do código ligado (abertura do banco, escritor único, canal, cópia, migração, recuperação) | ver abaixo |

Não executado: suíte E2E inteira, aparelho real, navegador sem Web Locks, aba congelada.

## Apagar sem querer

- O apagar começa só pelo botão "Apagar tudo", que exige a palavra digitada e uma aba escritora, ou pela retomada de um pedido já confirmado (marca `rf-erase-pending`). O foco inicial fica em "Cancelar" e não há formulário que o Enter no campo envie. Mensagens do canal não disparam apagamento.
- Retomada automática: não encontrei caminho em que uma marca antiga apague dados criados depois dela. Com a marca presente, `appDb()` não abre o banco, então importar e criar itens ficam bloqueados. A marca só sai depois da verificação dos dois bancos. Importar depois de apagar funciona (E-06).
- Uma página da mesma origem (`github.io`, R13) poderia gravar a marca e provocar o apagamento na próxima abertura. Ela já pode apagar o IndexedDB diretamente, portanto não há capacidade nova.

## Sobra de dados

Cópia e banco principal são removidos e conferidos; as chaves `rf-*` são limpas; a recarga descarta a memória; o cache do service worker só tem arquivos do app. Os limites (arquivos baixados, nuvem, área de transferência, permissões, registros do GitHub) estão declarados na confirmação.

## Abas

A outra aba recebe `close-connection` e deixa de mostrar os dados; uma aba aberta durante o pedido lê a marca e não abre o banco; uma conexão que não se fecha gera falha parcial honesta. Ressalva em M3.

## Divergência SEC-28(b)

Relato do autor confirmado: a aba somente leitura não assume o papel de escritora. Ela pede para fechar a janela principal e recarregar (`EraseConfirm.tsx`, `EraseScreen.tsx`).

Avaliação: **aceitável, mais conservadora que o requisito**. Com Web Locks, assumir exigiria tomar o lock à força (`steal`), e a aba antiga poderia continuar gravando e recriar dados. Fechar a outra janela libera o lock, e "Limpar dados do site" aparece como última saída. Custo: quem não conseguir fechar a janela travada não apaga pelo app. Sem Web Locks, a aba nova assume após 500 ms sem resposta, sem exibir a mensagem prevista. Classificada como menor (M1), condicionada a atualizar o texto do requisito.

## Achados graves

Nenhum.

## Achados menores

**M1. SEC-28(b) diz uma coisa e o código faz outra.** Atualizar o texto do requisito e a sua coluna de verificação (o E2E de "terceira aba que não responde" não existe como descrito), registrando a decisão e quem a aceitou. Se a pessoa preferir manter o texto, a tarefa não o atende neste ponto.

**M2. Sem a marca, a falha parcial reabre o app.** `markPending` ignora erro de `localStorage.setItem` (armazenamento bloqueado ou cheio). Se o apagamento falhar no meio e a pessoa recarregar, o app volta a abrir o banco principal, ao contrário de SEC-28(a) e do texto "O app só volta a abrir depois que o apagar terminar". Não apaga nada indevido. Sugestão: nesse caso, não mostrar essa frase.

**M3. Aba somente leitura só ouve o canal depois de saber o seu papel.** `listenForChanges` é ligado após a resposta do lock (cerca de 500 ms ou mais). Uma aba carregando nesse intervalo, ou um navegador sem `BroadcastChannel`, continua com os dados antigos na tela até recarregar. Achado por leitura, não reproduzido.

**M4. A confirmação na recuperação não sugere guardar os dados.** O aceite pede sugestão de exportar. Em `EraseConfirm` com `recovery`, o botão "Baixar meus dados" sai da tela e nada o menciona; só "Cancelar" volta a ele. Sugestão: uma frase mandando baixar antes.

**M5. SEC-29 é testado por inteiro só na tela 24.** O requisito pede as frases obrigatórias também na recuperação; o E2E confere lá apenas "Limpar dados do site". O componente é o mesmo, então o risco é só de regressão.

## Tabela de resolução

| Achado | Severidade | Situação | Quando |
|---|---|---|---|
| M1 | Menor | Aberto | Antes de concluir a tarefa: atualizar SEC-28(b) com o "sim" da pessoa |
| M2 | Menor | Aberto | Quando houver conveniência |
| M3 | Menor | Aberto | Quando houver conveniência |
| M4 | Menor | Aberto | Nesta tarefa, se couber; senão antes do release |
| M5 | Menor | Aberto | Quando houver conveniência |

Veredito: aprovado
