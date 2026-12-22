Veredito: aprovado

Revisor: qa-testing (não é o dono). Data: 2026-12-22. Branch `task/t-093-adicionar-abre-direto-o-formulario-sem-t` (commit e778dac), `git diff main...HEAD` contra a linha T-093 e D-81/D-82.

## Verificado
- Execuções: `npm run build` ok; `test:unit` 1450/1450 (45 arquivos); `check:static` ok (35 RN confirmadas ainda sem teste, aviso já existente); `test:e2e` com `PW_CHANNEL=chrome` 88/88.
- Navegador a 360x640 com toque emulado e pt-BR (spec temporário, removido): semana e dia vazios, fixo e atividade pelo formulário até montar a semana (3 sessões), edição, voltar do navegador, recarregar no editar.
- Critérios de aceite: "+ Adicionar" abre o formulário com as duas opções e o texto de ajuda; nenhum link aponta para `#/texto`; estados vazios e textos das telas anunciadas não pedem para escrever (os textos `add.*` e `ask.*` só aparecem em `#/texto`, digitando a rota); item salvo aparece em Meus itens com "Salvo."; 09:07 bloqueia Salvar; fim 00:00 vale 24:00, com texto, também ao reeditar; 22:00 a 06:00 avisa "dia seguinte"; 16:00 a 06:00 e 22:00 a 13:00 são recusados.
- Segurança e dados pessoais: nenhuma dependência, rede ou dado novo; o E2E confirma ausência de requisições depois de carregar.
- Não verificado: seletor de hora nativo em aparelho Android/iPhone real. O relógio do Android costuma ignorar `step=900` e oferecer qualquer minuto; a recusa com mensagem cobre a RN-02, mas vale conferir no ensaio em aparelho (T-089).

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: vindo de "+", a barra inferior some e o único voltar visível é "Meus itens", que não é de onde a pessoa veio (o voltar do Android/navegador leva corretamente à tela anterior). Passos: Dia, "+", tocar em "Meus itens". Recomendação: em `#/adicionar`, trocar por "Cancelar" que volta à tela anterior (`history.back`, com `#/semana` de reserva); manter "Meus itens" em `#/novo` | — |
| M2 | menor: digitando os minutos "15", o primeiro dígito gera 09:01 e o alerta "Use minutos de 15 em 15" (`role=alert`) aparece e some; leitor de tela pode anunciá-lo. Recomendação: mostrar o erro de grade no `blur` ou ao salvar | — |
| M3 | menor: hora preenchida pela metade (`09:--`) e Salvar mostra "Escolha o início.", que soa estranho com a hora visível. Sugestão: "Preencha hora e minutos." | — |
| M4 | menor: depois de Salvar, voltar do navegador reabre um formulário em branco (parece que nada foi salvo; repetir o cadastro é barrado pelo aviso de repetido nos fixos). Sugestão: trocar a entrada do histórico ao sair (`location.replace`) | — |
| M5 | menor: depois de salvar, Meus itens não indica o próximo passo; para montar é preciso tocar em "Semana" e "Montar semana". Sugestão: link "Ver semana" junto de "Salvo." (ou deixar para o Início, T-095, e o tutorial, T-096) | — |
| M6 | menor: início 00:00 e fim 00:00 grava o dia inteiro (00:00 a 24:00); coerente com a regra e com o texto na tela, só registrado. Digitar "2400" no teclado físico vira 23:00 pelo próprio controle do Chrome | — |
| M7 | menor (anterior à tarefa): trocar de "Compromisso fixo" para "Atividade" e voltar apaga dias e horários; sair do formulário descarta o rascunho sem aviso | — |
