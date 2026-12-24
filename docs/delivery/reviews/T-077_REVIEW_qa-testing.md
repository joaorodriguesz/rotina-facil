# T-077 — Revisão de qa-testing

Veredito: aprovado

## Verificado
- Branch `task/t-077-politica-pura-de-lembretes-domain-remind`, `git diff main...HEAD`, contra a linha T-077 do backlog e RN-80 a RN-82.
- `npx vitest run tests/unit/reminders.test.ts`: 29 de 29 passaram. `check:trace`, `check:layers` e `tsc --noEmit` sem erro.
- Sonda temporária fora do repositório para intervalo trocado, bloco editado e relógio voltando (base de M1 a M4).
- Aceite atendido: 09:00, 09:30, 10:00; parar ao marcar tudo, sair do bloco ou desligar; sem bloco nada dispara; sem acúmulo; recarregar no mesmo intervalo não repete (marcas passam por JSON no teste); meia-noite e virada de ano.
- Segurança e dados pessoais: função pura, sem I/O, sem registro de texto, sem dependência nova. A marca guarda só IDs, horários e intervalo.
- Não executado: demais suítes unitárias e E2E, inclusive `tests/e2e/first-run.spec.ts`, alterado no commit c84cf5c (espera fixa de 600 ms pela guarda de toque duplo). A correção dessa falha intermitente não foi verificada aqui.

## Decisões do desenvolvedor
Só a primeira foi nomeada no pedido de revisão; as outras três foram deduzidas do código, dos testes e do commit.

| Decisão | Parecer |
|---|---|
| Uma marca por tipo (e não por bloco, como na ARCHITECTURE) | Aceita. Recarregar não repete. Ajustar o texto (M5); efeito de borda em M3 |
| Blocos sobrepostos viram um só; encostados são separados, salvo o par noturno | Aceita. Segue RN-80 ("dispara ao entrar no bloco"); em blocos encostados dois avisos podem ficar a menos de um intervalo (09:30 e 09:45) |
| Hora de parede voltando: repete só após um intervalo real, ou se o tempo absoluto também voltou | Aceita. Bordas em M3 e M4 |
| Intervalo trocado: vale o tempo real desde o último aviso | Aceita, com M1 |

## Achados
Nenhum grave.

| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: depois de trocar o intervalo, a contagem volta à grade do início do bloco e dois avisos podem ficar mais próximos que o intervalo novo. Reprodução: bloco 09:00-18:00, 30 min; às 09:50 trocar para 45; avisa 10:15 e de novo 10:30. Sem teste desse caso | — |
| M2 | menor: a marca identifica o bloco pelo início do trecho. Mudar o início repete o aviso na hora: avisado 09:00, editar o início para 08:45 às 09:01 avisa de novo; remover o primeiro de dois blocos sobrepostos (avisado 09:30, removido 09:35) também | — |
| M3 | menor: com marca única por tipo, trocar de bloco ignora o aviso recente. Com a hora voltando entre blocos encostados (00:00-01:30 e 01:30-03:00), avisa em 01:35 e de novo 5 min reais depois. Só em fim de horário de verão ou relógio acertado | — |
| M4 | menor: app fechado durante a hora repetida (avisado 01:30, reaberto no segundo 01:30, 60 min reais depois): `due` fica falso porque o intervalo é o mesmo. O lembrete continua na lista, então a faixa aparece | — |
| M5 | menor: `ARCHITECTURE.md` (seção "Lembretes", itens 1 e 2) descreve `dueReminders(estado, agora, últimoÍndicePorBloco)` e `blockKey` = data + id + tipo; `DATA_MODEL.md` (`kv/device.reminderState`) diz "último índice por bloco". Atualizar para uma marca por tipo, com início do trecho, índice, hora do aviso, intervalo e fim | — |
| M6 | menor (para T-078): o contrato depende de quem chama. Passar blocos de ontem e de hoje, também na virada de domingo para segunda (semana anterior), sem os fixos suprimidos, e marcar `continued` na 2ª metade do par. Cobrir com teste no driver | — |
