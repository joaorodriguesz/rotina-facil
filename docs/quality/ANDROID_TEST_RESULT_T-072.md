# Resultado do teste no Android (T-072), 2026-12-25

Roteiro: [ANDROID_TEST_SCRIPT.md](ANDROID_TEST_SCRIPT.md).

**Relato de João no chat, nas palavras dele:** "Esta testadontudo certo" (está testado, tudo certo).

O relato é geral: não diz quais itens foram feitos, o aparelho nem a versão do Chrome. A Factory não observou o teste.
Depois, perguntado "Instalar, usar sem internet, exportar, importar e os avisos funcionaram?", respondeu: "Sim, todos funcionaram" (2026-12-27). Só esses itens (1 a 3 e 7 a 9) constam como "funciona"; os demais seguem não verificados. O aceite de D-57 (aparelho e versão registrados) **não foi atendido**.

| Item | Registro |
|---|---|
| 1. Instalar | Funciona (relato de João) |
| 2. Abrir sem internet | Funciona (relato de João) |
| 3. Salvar sem internet | Funciona (relato de João) |
| 4. Atualizar por toque | Não verificado item a item |
| 5. Atualizar com algo sem salvar (duas janelas, V8) | Não verificado item a item |
| 6. Proteção dos dados, `persist()` (V7) | Não verificado item a item |
| 7. Exportar | Funciona (relato de João) |
| 8. Importar | Funciona (relato de João) |
| 9. Avisos com o app aberto ou em segundo plano (V5) | Funciona (relato de João) |
| 10. Texto na tela de bloqueio (V5) | Não verificado item a item |
| 11. App fechado (V5) | Não verificado item a item |
| 12. Número no ícone (V6) | Não verificado item a item |
| 13. Rolagem | Não verificado item a item |
| 14. Arrastar itens | Não verificado item a item |

De V5, só o aviso com o app aberto ou em segundo plano foi relatado. V6, V7 e V8 e o restante de V5 seguem sem verificação individual. Os textos do app continuam não prometendo aviso com o app fechado (RN-82). iPhone segue "não verificado". Defeito que aparecer no uso vira tarefa nova.
