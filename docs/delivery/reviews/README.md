# Revisões de tarefas — RotinaFácil

> Criado em 2026-12-20. Uma revisão por tarefa e por revisor: `T-001_REVIEW_<agente>.md`.
> O revisor **não** pode ser o agente dono da tarefa. O `/saas-build` só entrega a tarefa quando a revisão cumpre as regras abaixo.

## Formato
```
Veredito: aprovado

## Achados
| ID | Achado | Resolução |
|---|---|---|
| G1 | grave: descrição do problema grave | Resolvido: o que mudou |
| M1 | menor: sugestão | — |
```
- A linha `Veredito: aprovado` é obrigatória (`reprovado` bloqueia a entrega).
- Todo **grave** (`G1`, `G2`…) precisa estar `Resolvido` ou `Aceito pelo usuário` na própria linha.
- Escreva o que foi verificado: critérios de aceite, testes, segurança, dados pessoais e regras de negócio da tarefa. Mínimo de 200 caracteres.
