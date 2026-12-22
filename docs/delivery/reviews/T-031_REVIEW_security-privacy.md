Veredito: aprovado

# T-031: revisão (security-privacy), 2026-12-22

Revisado `git diff main...HEAD` em `3148b05` (branch `task/t-031-varredura-de-i18n-texto-fixo-em-jsx-repr`) contra a linha T-031 do backlog e a ARCHITECTURE, seção 12. Critérios atendidos: `check-i18n` reprova texto fixo em JSX fora de `ui/i18n/`, há fixtures de violação e limpas, `lang="pt-BR"` é verificado e o script entra em `check:static`.

- Regras antigas intactas: `check-layers`, `check-sinks`, `check-icons` e `check-trace` sem mudança no diff. `check:static` só ganhou `check:i18n`; o selftest só ganhou a suíte nova.
- Segurança e dados pessoais: script local de desenvolvimento, só lê arquivos, sem rede e sem dependência nova (usa o `typescript` já presente). Em `src`, só o nome do app passou para o catálogo. Nenhum dado pessoal novo.

## Comandos (no repositório, sem `npm ci`/`npm install`)
| Comando | Resultado |
|---|---|
| `npm run typecheck` | sem erros |
| `npm run check:static` | OK (`check-i18n`: 76 arquivos, 0 violações; 38 RN pendentes, anterior à tarefa) |
| `npm run check:static:selftest` | OK, 111 verificações em 23 regras |
| `npm run test:unit` | 34 arquivos, 1278 testes aprovados |

## Mutações (arquivos novos em `ui/screens`, cópia no scratchpad, fora do repositório)
| Caso | Resultado |
|---|---|
| Nó de texto, `placeholder`, prop `hint` de componente, ternário, `value` de submit, `map` sobre constante de strings | reprovados |
| `lang="en"` no `index.html` da cópia | reprovado |
| `useState('Preencha o nome')` exibido em `{m}`; `setE('Informe o título')` exibido em `{e}` | passaram (M1) |
| `OPCOES.map((d) => <li>{d.label}</li>)` com objetos no mesmo arquivo; `for...of` com `push` | passaram (M2) |
| Componente que só faz `return 'Carregando'`; campo de objeto retornado por função local; `setCustomValidity('...')` | passaram (M2) |
| Formulário em elementos DOM (`class`, `type`, `name`, `autocomplete`, `inputmode`, `enterkeyhint`, `pattern`, `method`, `for`, `option value`) | sem falso positivo |
| `class` condicional, `data-state`, `aria-current`, `aria-live`, `toLocaleDateString` | sem falso positivo |
| Componente com `autocomplete`, `inputMode` ou `value="fixo"` | falso positivo (M3) |
| `DAYS.map(d => t(...d))` com chaves técnicas; `tp('sessions', n)`; `formatDate(d, 'short')`; variável homônima em outra função | falso positivo (M4) |

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor: texto em `useState` ou passado ao setter (padrão provável das mensagens de erro da T-032) não é detectado, e esse limite não está no README nem no cabeçalho do script | — |
| M2 | menor: também escapam, sem constar nos limites, propriedade de item em callback de `map`, `for...of` com `push`, retorno de componente, campo de objeto retornado por função e `setCustomValidity`. Acrescentar ao README, pois a frase "reprova texto fixo em JSX (... expressões ...)" promete mais que o entregue | — |
| M3 | menor: em componentes, `autocomplete`, `inputmode`, `enterkeyhint`, `pattern`, `method` e `value` técnico são reprovados. Ampliar `TECHNICAL_PROPS` (sem `value`, ou tratando-o caso a caso) quando surgir o primeiro componente de formulário | — |
| M4 | menor: argumentos técnicos de funções (`tp`, `formatDate`), constantes de chaves usadas em `map` e nomes repetidos sem escopo geram falso positivo, e não há supressão. Contornar movendo constantes para outro módulo cai no limite não coberto; ajustar a regra com fixture limpa quando ocorrer | — |

Nenhum achado grave. O verificador é uma heurística: não substitui a leitura de texto visível na revisão das próximas telas.
