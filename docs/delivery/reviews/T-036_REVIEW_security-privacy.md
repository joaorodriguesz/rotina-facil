# T-036 — revisão de `security-privacy`

Data: 2026-12-22. Branch `task/t-036-tela-tipos-14-cor-icone-janelas-criar-re`, `git diff main...HEAD` (até `fae0563`); reavaliação da correção em `3c36e0a..8051cb8` (abaixo).

Veredito: aprovado

## Verificado (primeira passada, `fae0563`)
- **Comandos:** `npm run typecheck`, `npm run build`, `npm run test:unit` (39 arquivos, 1353 testes), `npm run check:static` (camadas, sinks, ícones, i18n e trace; 38 RN pendentes) e `npm run test:e2e` (33 de 33) passaram.
- **Ataque no app construído** (Edge a 360 px, script descartável fora do repositório):
  - 11º tipo por URL direta: "Salvar" desabilitado, ficam 10; o domínio também recusa (`LIMIT_REACHED`).
  - Nome: repetido com maiúsculas, espaço comum ou rígido nas pontas é recusado; só caracteres invisíveis é recusado; 30 pontos de código passam e 31 não. Ver M1 para parecidos.
  - Nome longo sem espaços não cria rolagem horizontal na lista nem na confirmação.
  - HTML no nome aparece como texto (E2E e `check:sinks`).
  - Duplo clique síncrono em "Salvar" e em "Sim, remover": um tipo criado, um removido.
  - Sair durante a gravação: grava uma vez (ver M2).
- **Remoção:** "Outros" não é removido (tela, domínio e teste `RN-42a`). Sem uso, só confirma. Em uso, exige destino e reatribui numa transação fixos, atividades, tarefas e cópias das semanas, inclusive passadas, sem mudar horários nem carimbos da semana (D-49; testes de T-029 e `D-49a`). Referência em subrotina recusa a remoção (T-050).
- **Janelas:** vazia, fim antes ou igual ao início e sobreposição apontadas por linha; no máximo 4; o domínio valida de novo.
- **D-34:** cor sempre com ícone e nome; catálogo fechado.
- **Dados e privacidade:** nenhum dado pessoal novo, nenhuma rede (E2E com a rede cortada), nenhum nome de tipo na URL, nenhuma dependência nova.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: **revisão em andamento fica presa depois de remover um tipo que ela usa** (hipótese 6, reproduzida com e sem tipos já gravados). Passos: "academia 1h 3 vezes por semana" até a revisão; Mais, Tipos, remover "Treino" (não pede destino, pois o rascunho não está gravado); voltar a "Adicionar" e confirmar. O cartão ainda mostra "Treino", nada é gravado (`DANGLING_REF`, atômico, sem corrupção) e aparece "Não consegui salvar. Nada foi gravado. Tente de novo.", que falha sempre. A saída é "Voltar ao texto" e entender de novo, o que descarta as edições da revisão, e a tela não diz isso. Causa: `entry.review.context.types` é uma foto que não é relida (T-033); esta tarefa é a primeira que permite remover tipo. Pela leitura de `confirmDrafts` (não reproduzido), no primeiro uso (`context.stored` falso) o mapeamento por nome também troca o tipo em silêncio se a pessoa renomear "Estudos" e depois der o nome "Estudos" a outro tipo antes de confirmar. Correção sugerida: ao voltar para a revisão, reler os tipos; rascunho com tipo removido vai para "Outros" com o aviso de tipo deduzido, mantendo as outras edições; mapear por ID quando os tipos já existem; um teste E2E do caminho. | Resolvido: `3c36e0a` relê os tipos ao voltar e ao confirmar; reconferido (mesma aba e outra aba, com e sem tipos gravados) |
| M1 | menor: nomes visualmente iguais passam como diferentes: "Treino" com U+200B, U+00AD ou U+3164 no meio ou no fim é aceito ao lado de "Treino", e os dois aparecem iguais no seletor de destino. Só afeta a própria pessoa. Sugestão: remover `Default_Ignorable_Code_Point` na chave de comparação do nome, no domínio. | Resolvido: `a15963b`; resta só U+2800 (braille vazio), ainda aceito ao lado de "Treino" |
| M2 | menor: `save` e `remove` chamam `toList()` sem conferir `alive`: quem sai da tela durante a gravação é levado de volta a "Tipos" (reproduzido ao navegar no mesmo instante do toque). Sugestão: só redirecionar se a tela ainda estiver montada. | Resolvido: `949dab6`; reconferido com a gravação segurada (a pessoa fica onde foi) |
| M3 | menor (por leitura): se outra aba remove o tipo escolhido como destino, a tela relê a lista, mas o estado `destination` guarda o ID antigo e um novo "Sim, remover" falha até a pessoa escolher outro. Sugestão: limpar o destino que não está mais na lista. | Anotado no README como limitação (`8051cb8`) |
| M4 | menor (rastreabilidade): RN-41 já está fora de `trace-pending.json` desde T-019. RN-42 pode sair agora: reatribuição (fixos, atividades, tarefas, semanas) e "Outros" protegido têm teste; os itens de subrotina são RN-78. Para isso, um título precisa citar `RN-42` sem sufixo, a lista perde o ID (dono `qa-testing`) e o README passa de 38 para 37. RN-12, RN-40 e RN-43 ficam. | Resolvido: `8051cb8`; RN-42 saiu da lista, 37 pendentes |

## Reavaliação (`8051cb8`)
- `typecheck`, `test:unit` (39 arquivos, 1355 testes), `check:static` (37 RN pendentes), `build` e `test:e2e` (35 de 35) passaram.
- G1, mesma aba: o item aparece em "Outros" como deduzido, mantém a edição de 2 vezes por semana e grava com o tipo 5.
- G1, outra aba com a revisão na tela: o primeiro "Confirmar" não grava e avisa "Um tipo foi removido"; o segundo grava em "Outros".
- Primeiro uso, "Estudos" renomeado para "Foco" e "Treino" para "Estudos": o rascunho fica no tipo 2 ("Foco"), sem troca silenciosa.
- M1: U+200B, U+00AD, U+3164, U+2060, U+034F, U+FE0F e U+200D recusados.
- M2: com a gravação concluindo no mesmo instante do toque de navegação (antes de a tela desmontar), a volta a "Tipos" ainda acontece; com gravação lenta não. Janela de milissegundos, sem perda de dado.

## Não verificado
- As "7 dúvidas" do dono não vieram no pedido desta revisão nem estão no repositório (backlog, `.factory/tasks/T-036.json`, mensagens de commit); não há parecer sobre elas.
- Leitor de tela real, WebKit e aparelho físico.
