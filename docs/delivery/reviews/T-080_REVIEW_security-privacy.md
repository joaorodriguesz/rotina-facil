# T-080: revisão de segurança e privacidade

- Data: 2026-12-24. Escopo: `git diff main...HEAD` (commit e821376).
- Método: leitura do código, dos testes e dos textos. A suíte e o Playwright **não** foram executados (testes em andamento), então nenhum resultado de teste é afirmado aqui. Nada foi verificado em aparelho (V5 e V6 seguem na T-089). Não é parecer jurídico.

## Conferido

| Item | Resultado |
|---|---|
| Permissão só por gesto (SEC-32, D-41) | Atendido. `requestPermission` existe só em `src/platform/notices.ts`; o único chamador é o `onClick` de "Ativar avisos do sistema", e a chamada à API ocorre antes de qualquer `await`. O driver e a faixa só leem o estado. |
| Tela de bloqueio (D-47) | Atendido. O padrão é `generic`; nenhum texto de item vai no aviso. O nome do tipo (e a contagem) só com a opção ligada, e a tela avisa que o aviso pode aparecer na tela bloqueada. |
| Aviso repetido ou indevido | Sem repetição no intervalo: só sai com `due`, na aba escritora, fora da vista e depois de gravada a marca. Tipo desligado ou sem pendentes não avisa. Ver M1 e M2. |
| Textos e termos | "Os lembretes só aparecem com o app aberto" (`terms.3` e `TERMS_DRAFT.md`) continua verdadeiro; não há push nem agendamento. A tela diz que o aviso não chega com o app fechado ou pausado e que não é alarme. Ver M3 e M4. |
| Dado gravado e versão anterior | Sem chave nova nem mudança no banco: `noticeText` e `reminders[]` já eram do esquema da T-018 e da exportação. A rota `config` não é gravada. |
| Exceção em `terms.test.ts` | Proporcional: push e agendamento seguem proibidos em todo o `src`, e `.showNotification(` e `.requestPermission(` ficam restritos a um arquivo. Ver M5. |

## Graves

Nenhum.

## Menores

- **M1. Aviso antigo fica na bandeja.** Marcar os itens, desligar o tipo, desligar "Mostrar o nome do tipo" ou "Apagar todos os meus dados" não fecha avisos já exibidos, que podem manter o nome do tipo na tela de bloqueio. Sugestão: fechar com `registration.getNotifications()` ao apagar tudo e ao desligar a opção.
- **M2. Aviso com o app à vista em outra aba.** A aba escritora oculta avisa mesmo se uma aba somente leitura estiver visível, porque `pageHidden` olha só a própria aba.
- **M3. Intervalo fixo no tutorial.** `tutorial.reminders.1` ainda diz "a cada 30 minutos"; agora a pessoa escolhe 15, 30, 45 ou 60. Sugestão: "a cada 30 minutos (dá para mudar em Configurações)".
- **M4. Expectativa no celular.** "Pausado pelo aparelho" é verdadeiro, mas não diz que no celular a pausa é comum logo que o app sai da tela, sobretudo no iPhone (hipótese, não verificada). Sugestão: acrescentar "no celular o aviso pode atrasar ou não chegar". Na mesma linha, `subReminder.ios` sugere que com os avisos o número no ícone aparece, o que depende da T-089.
- **M5. Trava do teste um pouco mais fraca.** A expressão não pega `?.(`, `['requestPermission']` nem desestruturação, e nada fixa que `requestNoticePermission` só é chamada pela tela 15. Sugestão: procurar também `requestNoticePermission\(` e permitir apenas `platform/notices.ts` e `SettingsScreen.tsx`.
- **M6. Sem desligar dentro do app.** Com a permissão concedida, só os ajustes do navegador ou desligar cada tipo (o que também tira a faixa) param os avisos. O texto é honesto e nenhum critério exige o interruptor; um interruptor próprio seria dado novo e pede análise de compatibilidade.
- **M7. Tocar no aviso não abre o app.** Não há `notificationclick` no service worker. Sem risco de segurança; registrar para a T-089.

## Resolução

| Item | Severidade | Situação | Destino |
|---|---|---|---|
| M1 | Menor | Corrigido | Fecha os avisos já exibidos ao marcar os itens, desligar o tipo, sair do bloco (na avaliação seguinte, com o app aberto) ou desligar o nome do tipo; "Apagar todos os meus dados" já fechava (`src/app/erase.ts`). Com o app fechado ou pausado o aviso fica. Aparelho real: T-089 |
| M2 | Menor | Aceito | O aviso repete o que a outra aba já mostra, sem expor dado novo; coordenar visibilidade entre abas não se justifica |
| M3 | Menor | Corrigido | `tutorial.reminders.1` diz que o intervalo muda em Configurações |
| M4 | Menor | Corrigido | `settings.notices.limit` avisa do atraso no celular e `subReminder.ios` não promete o número no ícone. Comportamento em aparelho: T-089 |
| M5 | Menor | Aceito | A trava cobre as formas usadas no código e há um único chamador; formas indiretas ficam para a revisão de código |
| M6 | Menor | Aceito | Nenhum critério exige o interruptor e o texto diz como desativar; seria dado novo, a decidir por business-product |
| M7 | Menor | Aceito | Sem risco de segurança; tocar no aviso fica para a T-089 |

Veredito: aprovado
