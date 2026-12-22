Veredito: aprovado

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: a barra tem 6 destinos. Cabe a 360 px (cerca de 60 px cada, rótulos inteiros nas capturas, alvos de 44 px cobertos pelo E2E), mas passa dos 3 a 5 recomendados e fica sem folga a 320 px ou com fonte ampliada. Recomendação: tirar "Tarefas" da barra até a T-046 (hoje é tela vazia) e usar Início, Semana, Adicionar (ao centro), Dia, Mais. Não fundir Início com Dia (resumo e linha do tempo são tarefas diferentes). "Mais" fica: tem Tipos e o crédito dos ícones. Muda o critério "sem remover os destinos atuais" da T-095 e a D-33, portanto precisa da aprovação da pessoa | — |
| M2 | menor: item que vira a noite aparece em "Agora" como "até 24:00", embora continue no dia seguinte (o cartão abaixo diz "continua até"). Usar `continues.until` no resumo | — |
| M3 | menor: "Nada mais hoje." está certo e pode ficar. Sugestão: quando não houver próximo, acrescentar "Amanhã: {título}, às {hora}" (exige ler a semana seguinte no domingo, se a semana começar na segunda) | — |
| M4 | menor: o vazio é de "hoje", mas a dica "Adicione um compromisso ou uma atividade." soa como primeiro uso para quem já cadastrou e tem o dia livre. Sugestão: "Dia livre. Se quiser, adicione algo." | — |
| M5 | menor: os cartões de "Hoje" parecem os do Dia, que são tocáveis, mas aqui não respondem ao toque; "encerrado" só se distingue pelo texto (`home-done` sem estilo) | — |
| M6 | menor: "Ver a semana" aparece no lembrete e no botão logo abaixo, na mesma tela; a data sai como "Terça, 22 dezembro" (texto herdado do Dia; o natural é "22 de dezembro") | — |

## O que foi verificado
- Código e textos: `HomeScreen.tsx`, `BottomNav.tsx`, `home-view.ts`, `useNow.ts`, `pt-BR.ts`, seção "Tela inicial" do `app.css`, `tests/e2e/home.spec.ts`; capturas `t095-vazio`, `t095-cheio` e `t095-lembrete` a 360 px. Não executei as suítes (sem shell): o resultado é o informado pelo orquestrador.
- Clareza: "Agora", "Próximo" (com quanto falta e horário), "Hoje" em ordem e "Lembretes" são entendidos de imediato; o estado aparece em texto, não só em cor. Carregando e erro com "Tentar de novo" existem.
- Notificação (D-83): nenhum texto promete aviso com o app fechado; "Os lembretes aparecem aqui, com o app aberto." é honesto. Não vi pedido de permissão nesses arquivos.
- Vazio: tem atalho para "Adicionar" (ver M4). Lembretes só aparecem quando há dado.
- Virada do dia: o relógio anda a cada 30 s e ao voltar à frente; a tela relê quando a data muda e mostra "Abrindo…" se a semana nova ainda não chegou. O E2E cobre virada do item, do dia e da semana (por `visibilitychange`, não pelo temporizador).
- Ícone: o `path` e o `viewBox` de `faHouse` conferem com o `svgs/solid/house.svg` oficial da versão 6.7.2 (consultado em 2026-12-22); cabeçalho de licença CC BY 4.0 preservado e registro em `approved-icons.json`.
- Não conferido: a T-095 não tem mockup nem atualização em `UX_UI_SPECIFICATION.md` (a especificação ainda descreve a barra sem "Início"; a revisão do documento está pendente pela CHANGE_REQUEST_D-81). Leitor de tela e aparelho real não foram testados.

## Referências (consultadas em 2026-12-22)
- Boa prática: 3 a 5 destinos na barra de navegação (Material 3): https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns
- Ícone oficial: https://raw.githubusercontent.com/FortAwesome/Font-Awesome/6.7.2/svgs/solid/house.svg
