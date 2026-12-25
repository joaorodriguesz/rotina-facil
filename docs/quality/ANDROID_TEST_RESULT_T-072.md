# Resultado do teste no Android (T-072), 2026-12-25

**Quem:** João, no próprio aparelho, no app publicado. Roteiro: [ANDROID_TEST_SCRIPT.md](ANDROID_TEST_SCRIPT.md).
**Relato, nas palavras dele:** "Esta testadontudo certo" (está testado, tudo certo), no chat.

## Como ler este registro
O relato é **geral**. Não houve resposta item a item, nem foram informados modelo do aparelho e versão do Chrome (pedidos por D-57). A Factory não observou o teste.

| Item do roteiro | Registro |
|---|---|
| 1 a 4, 6 a 10, 12 a 14 (instalar, sem internet, atualizar, proteção, exportar, importar, avisos, tela de bloqueio, ícone, rolagem, arrastar) | Relatado como certo, no geral |
| 5. Atualizar com algo sem salvar | **Não verificado**: só dá para testar quando há versão nova, e isso não foi informado |
| 11. App fechado | **Não verificado** em detalhe: não se sabe se algum aviso chegou |
| Resposta de `persist()` (item 6) | Qual das três mensagens apareceu não foi informado |

## O que não muda
- Os textos do app continuam **não prometendo** aviso com o app fechado (RN-82).
- iPhone segue "não verificado".
- Se aparecer defeito no uso, vira tarefa nova.
