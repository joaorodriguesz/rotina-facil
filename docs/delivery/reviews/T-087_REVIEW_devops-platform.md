# Revisão T-087 (roteiro TalkBack em Android), devops-platform, 2026-12-27

**Escopo revisado:** `docs/quality/TALKBACK_RESULT_T-087.md` e a linha T-087 de `docs/planning/TASK_BACKLOG.md` (critério de aceite).
**Não executado:** testes, build e commit (fora do escopo desta revisão).

## Critério de aceite (T-087)
> Roteiro manual cobre as jornadas principais (WCAG 2.2 AA, D-32) no Android com Chrome da pessoa (D-57); resultado por tela registrado; sem execução fica "não verificado" e a limitação é declarada.

O documento cai no ramo "sem execução": a situação está declarada como **não verificado**, a pessoa decidiu encerrar sem o teste (fato registrado pelo próprio documento) e não há nenhuma afirmação de que o app funcione com TalkBack nem de conformidade WCAG 2.2 AA com leitor de tela (D-32). O roteiro de execução futura está descrito (adicionar compromisso, ver semana e dia, marcar item de subrotina, configurar lembrete, exportar dados).

## Graves
Nenhum.

## Menores
- **M1.** O critério pede "resultado por tela registrado". Sem execução, o documento registra um único estado geral ("não verificado"), não um estado por tela. O documento deixa isso implícito e não lista as telas do roteiro com a marcação "não verificado".
- **M2.** O documento não registra o dispositivo, a versão do Android nem a versão do Chrome, que o critério cita (D-57, Chrome da pessoa). Como não houve execução, o efeito é nulo hoje, mas a lacuna precisa ser fechada se o teste for feito depois.
- **M3.** A linha T-087 do backlog continua como "Em andamento", enquanto o documento declara "não verificado". As duas coisas não batem. Pelas regras da Factory (ABSOLUTE_RULES 5 e a regra de que tarefa só vira Concluída por script com evidência), o status final fica a cargo da pessoa e dos scripts. Esta revisão não altera o backlog.

## Tabela de resolução
| Item | Tipo | Resolução proposta | Status |
|---|---|---|---|
| M1 | Menor | Listar as telas do roteiro com marcação "não verificado" no mesmo documento | Aceito (não bloqueia) |
| M2 | Menor | Registrar dispositivo, Android e Chrome quando o teste for feito | Aceito (não bloqueia) |
| M3 | Menor | Decidir o status final de T-087 (ex.: encerrada com limitação declarada) e atualizar o backlog pelo fluxo oficial | Aceito, depende de decisão da pessoa |

## Observação de risco
Encerrar T-087 com "não verificado" é aceitável pelo critério, mas a limitação precisa acompanhar o projeto: não pode aparecer como "acessibilidade verificada" em nenhum relatório. O axe-core (T-085) não substitui o teste com leitor de tela.

Veredito: aprovado
