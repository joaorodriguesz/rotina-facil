# T-067: revisão de segurança e privacidade

Data: 2026-12-23. Uma rodada. Escopo: `git diff main...HEAD` (até `dde5759`) contra a linha T-067 do `docs/planning/TASK_BACKLOG.md`, E-08 e SEC-13 (mais SEC-28, SEC-34 e SEC-35, citados no aceite). Nenhum código foi alterado.

## Verificações executadas

| Verificação | Resultado |
|---|---|
| `tests/e2e/pwa-recover.spec.ts` (usando o `dist/` já existente, sem novo build) | 6 de 6 passaram |
| `tests/unit/repair.test.ts` | 4 de 4 passaram |
| `tests/unit/check-sinks-blob.test.mjs` | 2 de 2 passaram |
| `scripts/check-sinks.mjs` | 162 arquivos, 0 violações |

A suíte inteira não foi repetida. Nada foi testado em aparelho real nem em rede lenta real: os pontos sobre rede instável (M1, M2) vêm da leitura do código.

## Foco pedido

- **Falso positivo em celular lento:** a tela sai quando o app inicia (há E2E) e nada é apagado sem confirmação. Restam o texto e o botão "Tentar atualizar" (M2).
- **Reparar deixar a pessoa sem app:** com o servidor sem resposta ou outra janela aberta, nada é mexido. Resta a queda da rede logo após a conferência (M1). Os dados não são tocados.
- **Perda de dados:** "Descartar cópia" pede confirmação, com "Cancelar" antes. "Apagar" exige a palavra digitada. Os dois só rodam com o papel de escritor. "Reparar" pede confirmação e não toca o IndexedDB. O download só sai no toque e não grava nada.
- **Exceção no `check-sinks`:** aceitável. Vale só para a instrução exata `link.href = URL.createObjectURL(blob);` e só nos dois arquivos; a URL é `blob:` da própria origem. Falta o teste (M5).
- **Duplicação com o app:** justificada por SEC-13 (sem `import`). Ordem do apagar (marca, cópia, principal, chaves `rf-*`) e formato do despejo conferem com o app. Diferenças em M4 e M6.

## Graves

Nenhum.

## Menores

- **M1. "Reparar" apaga antes de saber se o pacote baixa.** Só `sw.js` é conferido (`src/platform/repair.ts` e `src/pwa/recover.ts`). Se a rede cair em seguida, o app fica sem service worker e sem cache, e só volta com internet. Sugestão: exigir também `index.html` com resposta ok (idealmente o script principal) antes de desregistrar.
- **M2. Primeiro acesso lento (acima de 8 s).** O título afirma que o app não iniciou e a tela oferece "Apagar". Sem service worker, "Tentar atualizar" faz `location.reload()` e pode reiniciar o download a cada toque. O aviso `recovery.slow` atenua. Sugestão: nesse caso, não recarregar (ou pedir para esperar) enquanto o documento ainda carrega.
- **M3. "Tentar atualizar" não olha as outras janelas.** Envia `SKIP_WAITING` sem consultar o lock `rf-unsaved`; uma janela saudável com texto não salvo passaria a só leitura (cenário raro: falso positivo em uma janela e edição em outra). Além disso, `current.update()` falha sem rede mesmo havendo versão já em espera; vale tentar `waiting` primeiro.
- **M4. "Apagar" da recuperação diz menos que o do app.** Em falha parcial, `recovery.eraseBlocked` não informa o que já foi apagado e o que falta (SEC-28 a), e falta a frase `erase.otherWindows`. A retomada pela marca `rf-erase-pending` continua valendo.
- **M5. A exceção nova não tem teste.** `check-sinks-blob.test.mjs` só cobre `file-io.ts`. Acrescentar o caso aceito em `pwa/recover.ts` e o recusado em outro arquivo de `pwa/`. O ADR-0006 segue "Proposto": o adendo está revisado aqui e é aceitável; atualizar o status fica com o dono do ADR.
- **M6. Cópias sem teste de paridade.** Despejo, apagar e reparar existem duas vezes; o E2E confere só parte do formato. Um teste comparando o `rotinafacil-raw` das duas telas (chaves de topo e de stores) evitaria divergência.
- **M7. Contagem de janelas na transição.** Janelas abertas com o pacote anterior a esta tarefa não seguram `rf-open`, então "Reparar" pode não vê-las. Só afeta a primeira atualização.

## Tabela de resolução

| Item | Gravidade | Situação | Bloqueia |
|---|---|---|---|
| M1 | menor | Aberto | Não |
| M2 | menor | Aberto; conferir no ensaio em celular (T-069/T-070) | Não |
| M3 | menor | Aberto | Não |
| M4 | menor | Aberto | Não |
| M5 | menor | Aberto | Não |
| M6 | menor | Aberto | Não |
| M7 | menor | Limitação da transição | Não |

Veredito: aprovado
