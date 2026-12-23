# T-062 — Revisão de QA e Testes

> Branch `task/t-062-lembrete-de-exportar-a-cada-2-semanas-17`, commit `8b83043`, `git diff main...HEAD`.
> Aceite: linha T-062 do `TASK_BACKLOG.md` (RF-24, RN-72). Data: 2026-12-23. Nenhum código alterado.

## Evidência executada
- `npx vitest run tests/unit/export-reminder.test.ts`: 8/8 passaram.
- `npx playwright test tests/e2e/export-reminder.spec.ts`: 8/8 passaram (4 em Chromium, 4 em WebKit).
- `npx tsc --noEmit -p .`: sem erros.
- Captura `test-results/shots/lembrete-320.png` conferida: faixa no fluxo da página, sem cobrir botões nem a barra inferior.
- **Não verificado:** suíte E2E inteira; iPhone ou iPad real (o teste só troca o user agent); captura da Semana em 320 px e da faixa com o texto do iPhone (o E2E confere só a ausência de rolagem horizontal no Início).

## Aceite
| Item | Resultado |
|---|---|
| Aviso discreto 14 dias após a última exportação | Atendido (unidade e E2E, 13 dias não e 14 sim) |
| Alterável e adiável | Atendido (7/14/30/90; "Depois" por 3 dias; sem desligar) |
| Importar marca a última exportação (D-45) | Atendido (teste de unidade) |
| Texto do iPhone sem afirmar além das hipóteses | Atendido, com a ressalva M3 |
| Teste com relógio simulado de 14 dias | Atendido |

Apagar tudo remove o banco, então o campo novo `exportSnoozedAt` sai junto. Importar preserva o campo, mas grava `lastExportAt` = agora, então no intervalo padrão não tem efeito. O campo fica fora da exportação.

## Graves
Nenhum.

## Menores
- **M1 — Confirmação de adiamento fica presa.** Em `src/ui/components/ExportReminder.tsx`, `step` nunca volta a `'ask'`. Passos: no Início, tocar "Depois"; deixar o app aberto em segundo plano na mesma tela; voltar 3 ou mais dias depois. O `visibilitychange` relê o lembrete, mas aparece "Certo. Lembro de novo em 3 dias." no lugar da faixa, até trocar de tela ou recarregar. Sugestão: voltar `step` a `'ask'` ao reler.
- **M2 — "Nunca exportou" conta a partir do item mais antigo que ainda existe.** Apagar esse item (ou a limpeza de tarefas concluídas, RN-53) empurra o primeiro lembrete para frente. Quem troca os itens com frequência pode demorar bem mais que 14 dias para ser avisado. Tipos criados pela pessoa e semanas também não contam como dado.
- **M3 — Texto do iPhone.** "sem o app na Tela de Início" dá a entender que instalado está seguro, o que não foi verificado (V1 a V3, T-073). No iPad o texto diz "No iPhone". Aparece também no app já instalado. Não há o "Como instalar" do mockup 17. E só surge junto da faixa, no 14º dia, depois da janela de cerca de 7 dias; a recomendação de instalar no primeiro uso (RN-76 a) não faz parte desta tarefa e não a conferi.
- **M4 — Relógio adiantado na hora de exportar.** Se `lastExportAt` (ou o `createdAt` mais antigo) ficar no futuro, a diferença é negativa e o lembrete some até a data alcançar. O código trata isso só para o adiamento.
- **M5 — Documento de UX desatualizado.** `UX_UI_SPECIFICATION.md` (linha da tela 17) e o mockup `17-lembrete.html` descrevem uma folha; foi entregue uma faixa no Início e na Semana, com o intervalo em Exportar e importar (a spec cita a tela 15).
- **M6 — Lacunas de teste.** O relógio falso tem deslocamento 0, então a virada de dia em fuso local (-180) não é testada em unidade. Faltam casos para aba somente leitura (faixa oculta), app que volta à frente (M1) e data no futuro (M4).
- **M7 — Espaço em 320 x 640.** A faixa ocupa cerca de 260 px (mais com o texto do iPhone) e os botões ficam empilhados. Não cobre nada, mas empurra o conteúdo, e entra depois do primeiro desenho (salto de layout).

## Tabela de resolução
| Achado | Situação | Destino |
|---|---|---|
| M1 | Aberto | T-062 (correção pequena) ou T-063 |
| M2 | Aberto | Decisão de produto |
| M3 | Aberto | T-062 (texto) e T-073 |
| M4 | Aberto | Registrar; corrigir se for barato |
| M5 | Aberto | Atualizar a documentação em T-062 |
| M6 | Aberto | T-062 ou T-065 |
| M7 | Aberto | Aceitável; rever no roteiro de aparelho |

Veredito: aprovado
