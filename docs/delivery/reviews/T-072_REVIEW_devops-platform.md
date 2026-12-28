# T-072: revisão de DevOps e Plataforma

- Data: 2026-12-25
- Revisor: devops-platform
- Escopo: `docs/quality/ANDROID_TEST_RESULT_T-072.md`, contra `docs/quality/ANDROID_TEST_SCRIPT.md` e o aceite da linha T-072 de `docs/planning/TASK_BACKLOG.md`.
- Base: o único relato da pessoa no chat foi "Esta testadontudo certo", sem mais detalhes.
- Método: leitura dos documentos e busca no código dos textos sobre avisos. Nenhum teste foi executado.

## Conferido sem ressalva

- O relato está citado literalmente e descrito como geral, sem resposta item a item.
- A falta do modelo do aparelho e da versão do Chrome está declarada.
- O documento diz que a Factory não observou o teste.
- Os itens 5 e 11 constam como não verificados e o iPhone segue "não verificado".
- Os textos consultados em `src/ui/i18n/pt-BR.ts` falam de lembretes "com o app aberto", coerente com RN-82.

## Graves

- **G1. O item 4 consta como certo sem base.** "Atualizar por toque" só pode ser testado quando aparece uma versão nova, a mesma condição que o documento usa para marcar o item 5 como não verificado. Nada informa que houve versão nova. A atualização (V8) fica afirmada pela metade sem evidência. O item 4 deve ficar "não verificado".
- **G2. O item 6 consta como certo e, na linha seguinte, sem resposta.** O item pergunta qual das três mensagens apareceu (concedida, negada ou sem resposta), e "tudo certo" não responde. A tabela inclui "proteção" entre os itens certos. O `persist()` (V7) deve ficar "não verificado".
- **G3. A tabela distribui um relato geral por 12 itens, com um status fora do aceite.** O aceite pede "funciona", "não funciona" ou "não verificado" por item. "Relatado como certo, no geral" não é nenhum dos três e é lido como confirmação de cada item, inclusive dos que exigem ação específica (modo avião, importar, tela de bloqueio). Usar uma linha por item, de 1 a 14, com "não verificado" (sem resposta individual), e manter o relato geral "tudo certo" acima da tabela, sem convertê-lo em resultado por item.

## Menores

- **M1. "No próprio aparelho, no app publicado" não vem do relato.** Escrever que o roteiro pedia isso e que o relato não informa onde nem como o teste foi feito.
- **M2. A lista entre parênteses não corresponde aos números.** "Salvar sem internet" (item 3) não aparece, e "proteção" é ambíguo. A correção de G3 resolve.
- **M3. Faltam V5 a V8 nomeados.** O aceite cita essas verificações; registrar o estado de cada uma (pelo relato atual, nenhuma confirmada individualmente).
- **M4. Dizer que o aceite ficou incompleto.** O documento declara a falta de aparelho e versão, mas não diz que o aceite (D-57) pedia esse registro e que ele não foi atendido. Quem concluir a tarefa precisa aceitar essa limitação conscientemente.

## Resolução

| Achado | Gravidade | Ação esperada | Situação |
|---|---|---|---|
| G1 | Grave | Marcar o item 4 como "não verificado" | Resolvido em 235f11f |
| G2 | Grave | Marcar o item 6 e V7 como "não verificado" | Resolvido em 235f11f |
| G3 | Grave | Uma linha por item com o vocabulário do aceite; relato geral à parte | Resolvido em 235f11f |
| M1 | Menor | Remover a afirmação sobre aparelho e app publicado | Resolvido em 235f11f |
| M2 | Menor | Corrigir a lista (resolvido junto com G3) | Resolvido em 235f11f |
| M3 | Menor | Registrar o estado de V5 a V8 | Resolvido em 235f11f |
| M4 | Menor | Declarar o aceite não atendido em aparelho e versão | Resolvido em 235f11f |

| M5 | Menor | Dizer no resultado que a pessoa optou por não informar modelo e versão | Aberto, não impede |

## Reavaliação (2026-12-27, HEAD 235f11f)

A pessoa foi perguntada "Instalar, usar sem internet, exportar, importar e os avisos funcionaram?" e respondeu "Sim, todos funcionaram". O documento marca como "funciona" só os itens 1 a 3 e 7 a 9; os demais ficam não verificados. G1 a G3 e M1 a M4 estão resolvidos. Modelo e versão não informados (opção da pessoa, segundo o coordenador): limitação declarada, D-57 não atendido.

Veredito: aprovado
