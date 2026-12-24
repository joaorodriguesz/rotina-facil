# T-097: revisão UX/UI do tutorial de 12 passos

Revisor: ux-ui-design. Data: 2026-12-24.

Base: código da branch (`Tutorial.tsx`, `TutorialPreview.tsx`, textos, CSS), telas reais citadas pelo tutorial, `tests/e2e/tutorial.spec.ts` (lido) e 12 capturas a 320 x 640. Não rodei testes, servidor nem leitor de tela. Contraste e leitura por TalkBack/VoiceOver não foram medidos nesta revisão.

## O que está certo

- Os nomes e caminhos citados existem: os cinco botões da barra, Mais > Tipos de rotina > tipo, "Novo item", "Desfazer" (10 s), "Desmarcar todos" em Editar, "Compromisso fixo", "Atividade a encaixar", os campos do formulário, "Salvar" levando à Semana no primeiro cadastro e "Montar semana".
- Não promete notificação nem lembrete de Subrotina.
- "Pular" aparece nos 12 passos. O botão principal fica visível. Esc fecha e marca como visto. Ninguém fica preso.
- As mini telas estão com `aria-hidden` e não têm elemento focável. O foco começa em "Próximo" e não se perde ao voltar ao passo 1.

## Graves

**G1. No iPhone, o tutorial manda cadastrar antes de instalar.**
O app diz o contrário: "No iPhone, instale antes de cadastrar a rotina" (`install.invite.ios`, `install.ios.first`, RN-76), e o Início mostra esse aviso acima de "Adicionar". O botão final, "Cadastrar minha primeira rotina", abre `#/adicionar` direto e pula o aviso; o formulário não o repete. O passo 9 diz só "exporte uma cópia ou instale o app", sem a ordem. Quem seguir o tutorial no Safari e instalar depois pode abrir o app instalado vazio.
Correção sugerida: em iPhone ou iPad com o app não instalado (`isIos()` e `useInstall`), mostrar `install.invite.ios` no passo 9 e no 12, e levar o botão principal do último passo a `#/instalar`, com o cadastro como ação secundária. Incluir E2E com user agent de iPhone.

## Menores

- **M1. Passo 3.** O texto diz "botão redondo, no meio da barra", mas a mini barra mostra um retângulo arredondado. No app real é um círculo elevado (`.nav-add-circle`). Desenhar o círculo.
- **M2. Passo 5.** A mini tela não tem "Meu uso" e usa duas colunas; a tela real é uma lista de uma coluna. Incluir o item (vale alinhar com a T-100, que põe ícones nesse menu).
- **M3. Passo 7.** O texto não diz para tocar na caixa para marcar. A mini tela junta "Editar" e "Desmarcar todos", que no app não aparecem juntos ("Desmarcar todos" só surge depois de tocar em "Editar"). Sugestão de primeira linha: "Toque na caixa para marcar."
- **M4. Passo 8.** A mini tela põe o lembrete de exportar sob o título "Lembretes"; no app ele é uma faixa no topo, com o botão "Depois", que falta no desenho.
- **M5. Passo 6.** "Toque em +": o nome lido pelo leitor de tela é "Adicionar item". Sugestão: "toque no botão + (Adicionar item)".
- **M6. Botões de mentira parecem tocáveis.** "Exportar agora", "Salvar" e "Montar semana", alguns com contorno de "toque aqui", convidam o leigo a tocar e nada acontece. Pôr um rótulo visível "Exemplo" na moldura.
- **M7. Último passo, toque repetido.** "Voltar" passa a ocupar o lugar onde estava "Próximo" (`column-reverse`). Um toque a mais volta ao passo 11. A ordem de foco (Voltar, depois o principal) também fica invertida em relação à visual. Deixar "Voltar" em cima e o principal embaixo, também na ordem do DOM.
- **M8. Leitor de tela.** "Passo x de 12" fica fora da região `aria-live` e não é anunciado ao avançar. A área rolável tem `tabIndex={0}` sem papel nem nome. Incluir o progresso no anúncio e dar `role="region"` com rótulo.
- **M9. Rever com itens já cadastrados.** O botão continua "Cadastrar minha primeira rotina" e o passo 11 fala em "primeira vez". Trocar o rótulo para "Adicionar item à rotina" quando já houver itens.
- **M10. Tamanho.** Doze passos, com cerca de 25 frases, é longo para leigo no celular. Não considero grave porque "Pular" está sempre visível e o tutorial pode ser revisto. Além disso, as instruções dos passos 10 a 12 somem quando o formulário abre. Para uma próxima rodada: juntar 1 a 4 em um ou dois passos sobre a barra e unir 10 e 11, chegando a 8 ou 9; validar com uma ou duas pessoas no piloto. É hipótese, não há medição.

## Resolução

| Item | Severidade | Situação | Como foi resolvido |
|---|---|---|---|
| G1 | Grave | Resolvido | No iPhone sem app instalado, `install.invite.ios` nos passos "Lembretes e dados" e final; principal leva a `#/instalar`, cadastro secundário; E2E com user agent de iPhone |
| M1 | Menor | Resolvido | "Adicionar" desenhado em círculo na mini barra |
| M2 | Menor | Resolvido | Lista de uma coluna, com "Meu uso", na ordem da tela "Mais" |
| M3 | Menor | Resolvido | Linha "Toque na caixa para marcar."; mini tela mostra "Editar" e depois "Desmarcar todos" |
| M4 | Menor | Resolvido | Faixa de exportar no topo, com "Depois" |
| M5 | Menor | Resolvido | Texto "toque no botão + (Adicionar item)" |
| M6 | Menor | Resolvido | Rótulo visível "Exemplo" em todas as molduras |
| M7 | Menor | Resolvido | Último passo em coluna, na ordem do DOM: "Voltar" em cima, principal embaixo |
| M8 | Menor | Resolvido | Progresso dentro da região `aria-live`; área rolável com `role="region"` e rótulo. Leitor de tela real não testado |
| M9 | Menor | Resolvido | Com itens cadastrados, o botão é "Adicionar item à rotina" |
| M10 | Menor | Resolvido | 10 passos: "Lembretes" com "Seus dados" e os dois de cadastro em um. Barra mantida passo a passo, pois a pessoa pediu para mostrar cada botão; validar no piloto |

## Reavaliação (2026-12-24, commit c4d9530)

As seções "O que está certo", "Graves" e "Menores" acima descrevem a primeira versão, de 12 passos. Conferi as correções no código, nos textos, no CSS, na especificação, no E2E (lido) e em capturas de `test-results/shots/`, entre elas a do último passo no iPhone simulado. Não rodei testes nem servidores. G1 e M1 a M10 estão resolvidos como descreve a tabela. Não há grave novo.

Observações que não impedem a aprovação, para validar no piloto:

- **O1.** A 320 x 640, os passos "Lembretes e dados" e "Primeiro cadastro" passam da altura visível e não há sinal de que o meio rola. Os botões continuam à vista.
- **O2.** No último passo, um toque repetido no lugar de "Próximo" aciona o botão principal e fecha o tutorial. Nada é criado e dá para rever em Mais.
- **O3.** Fora de teste em aparelho real: aviso e detecção de app instalado no iPhone, TalkBack e VoiceOver.

Veredito: aprovado
