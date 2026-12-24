# T-081: revisão de qualidade

- Data: 2026-12-24
- Revisor: qa-testing
- Escopo: `git diff main...HEAD`, branch `task/t-081-configuracoes-do-dia-e-da-semana-15-dia-` (commit `f8491f9`), aceite da T-081 em `docs/planning/TASK_BACKLOG.md` e D-87.
- Método: somente leitura do código e dos testes. A suíte e o Playwright **não** foram executados (testes em andamento). Os achados não foram reproduzidos em execução; os passos abaixo vêm do código.

## Graves

- **G1. Semana de transição montada fica "pendente" para sempre.** `contextOf` (`src/app/usecases/saved-week-use-cases.ts`) usa a meta proporcional, mas `compareWithPlan` (`src/app/week-build.ts`) compara com `activity.sessions` cheio. Quando a meta proporcional é atingida, o "Não coube" não traz a atividade e ela é contada em `pending`. Efeito: aviso de que falta montar, botão principal continua "Montar semana" (que não muda nada), "Aceitar" vai para "Opções" e o Início mostra o lembrete de pendência. Quando houver item em "Não coube", o "X de N" também usa o N cheio.
  - Reproduzir (hoje 21/12, segunda): atividade 3x por semana, montar; trocar o início para terça; avançar uma semana (só o dia 28 é dela); montar. Coloca 1 sessão (meta `ceil(3/7)`), e `pending` fica 1.
  - O E2E D-87 não pega: com domingo e 3x, `ceil(3*6/7) = 3`.
  - Teste que falta: após montar a transição, `pending === 0` e `notFit === 0`.
- **G2. Os textos dizem o contrário do D-87.** `settings.day.weekStartHint` (`src/ui/i18n/pt-BR.ts`) afirma que "alguns dias podem aparecer em duas semanas; se as duas forem montadas, nesses dias vale a que começa por último". O código e o D-87 fazem valer a semana **gravada há mais tempo**, e um dia nunca aparece em duas. A linha "Adicionado" do `CHANGELOG.md` repete "podem aparecer em duas semanas" e contradiz a linha "Correção" logo abaixo.
- **G3. O seletor do dia pode mostrar um valor que não foi gravado.** Em `DayAndWeek` (`SettingsScreen.tsx`), a segunda escolha inválida seguida chama `setWrongOrder(true)` com o estado já `true`. O Preact não renderiza de novo e o `select` fica com o valor recusado.
  - Reproduzir: padrão 06:00 a 22:00; escolher fim 05:00 (recusado, volta a 22:00); escolher fim 04:00. O campo continua em 04:00, mas o gravado é 22:00.
  - O E2E só tenta uma vez.

## Menores

- **M1. Corrida entre início e fim.** A gravação é consistente (`updateSettings` junta o campo na mesma transação e o decodificador recusa início >= fim). A validação da tela, porém, usa o `day` anterior à releitura: escolher o início logo após o fim pode recusar um par válido com "O início do dia precisa ser antes do fim" ou aceitar um inválido e mostrar "Não consegui salvar". O próprio E2E contorna com `reload`. Sugestão: validar contra o último valor enviado. O alerta de ordem também continua na tela depois de mudar intervalo ou início da semana.
- **M2. Toques rápidos nas setas podem pular uma semana na transição.** Antes de a tela reler, `neighborDate` soma 7 dias à última data pedida, e janelas com menos de 7 dias próprios ficam para trás. Exemplo: semana de 28/12 gravada (segunda), início em domingo: três toques seguidos saindo de 14/12 pulam a janela de 4 a 9/1.
- **M3. Janela não passada só com dias próprios já passados.** Com uma semana gravada cobrindo de hoje em diante, a janela anterior pode ter apenas dias passados e continuar editável, com "Montar semana" que não coloca nada e responde como montada.
- **M4. Sinal de "fora do dia ativo" sem legenda.** Usa o mesmo relógio de "fora da preferência", e a legenda só cita "Fora da preferência".
- **M5. `docs/data/DATA_MODEL.md`.** A frase sobre D-87 foi inserida na coluna da chave da linha "Semana"; deveria estar em "Regras".
- **M6. Dono do dia depende do relógio do aparelho.** Se o relógio for atrasado, uma semana nova pode receber `createdAt` menor e passar a ser dona de dias já planejados. Risco baixo; registrar no D-87.
- **M7. Cobertura.** Faltam testes de: transição com virada de ano; duas trocas seguidas do início; lembretes e Início na semana de transição; `freeStarts` e ajuste manual na transição; marca "fora do dia ativo" na tela Dia; semana passada sem a marca.

## Conferido sem achados (por leitura)

- **Sumiço e duplicidade:** `ownerOf` dá um único dono a cada data; uma semana nova nasce só em data descoberta, então não sobrescreve chave existente. Sessões, fixos, horas livres e lembretes respeitam os dias de outra semana.
- **Mês e ano:** as datas são somadas por `addDays` e comparadas como `AAAA-MM-DD`; não há conta por número do dia.
- **Dados antigos:** sem mudança de esquema nem do exportador. Sem janelas cruzadas, o dono é a mesma semana de antes.
- **Fora do dia ativo:** nada é movido; fixos não são sinalizados (RN-06); semana passada não é sinalizada; a proposta aceita sessões mantidas fora dos limites.
- **Intervalo:** a mudança vale para propostas e avisos de ajuste; sessões existentes que violem o novo intervalo não são sinalizadas (entendido como fora do aceite, que trata do dia ativo).

## Resolução

| ID | Gravidade | Situação | Como foi resolvido |
|---|---|---|---|
| G1 | Grave | Resolvido | "Não coube" e pendência comparam com a meta da proposta (proporcional na transição), não com a do cadastro; na transição não se sugere reduzir as vezes por semana. Testes em `week-transition.test.ts` (`pending` e `notFit` zerados; parcial com a meta proporcional). |
| G2 | Grave | Resolvido | Texto de "Semana começa na" reescrito conforme o D-87; `CHANGELOG.md` corrigido. O E2E D-87 confere o texto. |
| G3 | Grave | Resolvido | Valor recusado é devolvido ao campo no próprio evento. E2E com duas recusas seguidas. |
| M1 | Menor | Corrigido | A tela valida contra o último valor enviado; o alerta de ordem sai ao mudar qualquer campo aceito. E2E troca fim e início sem esperar a releitura (o `reload` de contorno saiu). |
| M2 | Menor | Aceito | Exige toques mais rápidos que a releitura, só na transição; não há perda de dado e a seta contrária alcança a janela pulada. Corrigir pede calcular a vizinha no banco a cada toque. |
| M3 | Menor | Corrigido | Janela cujos dias próprios já passaram todos não oferece montar nem adicionar. Teste unitário. |
| M4 | Menor | Corrigido | Legenda: "Fora da preferência ou do dia ativo". |
| M5 | Menor | Corrigido | Frase movida para a coluna de regras. |
| M6 | Menor | Aceito | Risco baixo; registrado no D-87. |
| M7 | Menor | Aceito em parte | Cobertos: virada de ano, duas trocas seguidas e meta proporcional. Lembretes, Início, `freeStarts`, marca na tela Dia e semana passada sem marca usam os mesmos `away`/`weekBlocks` já testados; ficam sem teste próprio. |
| M8 | Menor | Aberto | Novo na reavaliação (abaixo). |

## Reavaliação (commit `6b098b0`, 2026-12-24)

Somente leitura do diff. A suíte e o Playwright **não** foram executados por esta revisão, inclusive os testes novos: a aprovação vale com essa execução passando.

G1, G2 e G3 estão corrigidos no código, e a tabela acima confere com o diff. M2 aceito sem objeção. Um menor novo:

- **M8. Janela só com dias passados perde o "Desfazer" na Semana.** Com `canBuild` falso, `WeekScreen.tsx` não desenha a barra `week-build`, onde fica o `UndoNotice`. A janela, porém, não é "passada" e os blocos continuam editáveis. Reproduzir: semana de transição gravada com sessão; depois do último dia próprio, e antes do fim da janela, remover a sessão pela Semana. Não aparece "Desfazer". Caso raro.

Veredito: aprovado
