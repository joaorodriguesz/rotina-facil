# Paleta de tipos de rotina: contraste calculado (T-004)

Razão de contraste WCAG 2.2 calculada por `scripts/lib/contrast.mjs` e conferida por `tests/unit/type-palette.test.mjs` (`npm run test:unit-node`). Limiares: 4,5:1 para texto; 3:1 para elementos gráficos (ícones, bordas). D-34: a cor só identifica o tipo; todo tipo também tem ícone e nome.

| colorId | Tipo inicial (iconId) | Forte / claro / texto na sessão | Branco sobre forte (texto) | Texto sobre claro | Forte sobre branco | Forte sobre `#f8fafc` | Forte sobre claro (borda tracejada) |
|---|---|---|---|---|---|---|---|
| blue | Trabalho (briefcase) | `#1d4ed8` / `#dbeafe` / `#1e3a8a` | 6,70 | 8,49 | 6,70 | 6,41 | 5,49 |
| purple | Estudos (book-open) | `#6d28d9` / `#ede9fe` / `#4c1d95` | 7,10 | 9,23 | 7,10 | 6,79 | 5,98 |
| green | Treino (dumbbell) | `#15803d` / `#dcfce7` / `#14532d` | 5,02 | 8,30 | 5,02 | 4,79 | 4,57 |
| orange | Pessoal (user) | `#b45309` / `#ffedd5` / `#7c2d12` | 5,02 | 8,18 | 5,02 | 4,80 | 4,38 |
| slate | Outros (shapes) | `#475569` / `#e2e8f0` / `#1e293b` | 7,58 | 11,87 | 7,58 | 7,24 | 6,15 |

Também calculados: marca `#0f766e` com texto branco = 5,47; borda de campo `#64748b` sobre branco = 4,76. Todos acima do mínimo (a estimativa da especificação, "≈ 5,5" e "≈ 4,8", confere).

Limites: o contraste do texto de estado dos avisos (cinza, âmbar, vermelho, verde) e das demais cores do design system não faz parte desta tarefa. Combinações de cor com ícone: o ícone não altera o contraste; qualquer `colorId` pode ser combinado com qualquer `iconId` do catálogo, e todos os pares de cor acima passam.
