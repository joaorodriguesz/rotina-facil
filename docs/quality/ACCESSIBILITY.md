# Acessibilidade automática (T-085; G8, D-56, E-10, R-22)

Verificação automática. **Não afirma conformidade WCAG 2.2 AA**: falta o roteiro manual com TalkBack (T-087).

## Como reproduzir
- `npm run build` e `npm run test:e2e` (percurso em `tests/e2e/accessibility.spec.ts`; iframe de SEC-05 em `tests/e2e/shell.spec.ts`).
- `npm run test:unit-node` (contraste; `node --test tests/unit/ui-contrast.test.mjs` imprime as razões).

## Resultado em 2026-12-24 (Chromium, 360x640 salvo indicação)
- axe-core 4.14.1: zero violações `serious` ou `critical` nos percursos.
- Sem `securitypolicyviolation`, sem requisição de outra origem, sem cookie (SEC-04, SEC-30).
- Nenhuma permissão pedida na abertura; no percurso, só `storage.persist()` depois de gravar (SEC-32).
- O axe não achou violação. A medição de contraste achou uma: a borda tracejada da lacuna livre (`#94a3b8` sobre branco, 2,56:1; a especificação pede bordas >= 3:1). Trocada por `#64748b` (4,76:1), também na miniatura do tutorial.

## Telas
| # | Tela | Situação | Onde o axe roda (`tests/e2e/`) |
|---|---|---|---|
| 01 | Boas-vindas | coberta (substituída por termos e tutorial, D-81) | `accessibility`, `tutorial`, `terms` |
| 02 | Instalar no celular | coberta | `accessibility`, `first-run` |
| 03 | Adicionar por texto ou voz | fora por D-81 | rota escondida, ainda verificada em `entry` |
| 04 | Falar (voz) | fora por D-81 | não existe no app |
| 05 | Falta um detalhe | fora por D-81 | código guardado |
| 06 | Revisar o que entendi | fora por D-81 | código guardado |
| 07 | Semana | coberta | `accessibility`, `week`, `e03` |
| 08 | Dia | coberta | `accessibility`, `day` |
| 09 | Não coube | coberta | `accessibility`, `e03` |
| 10 | Ajustar sessão | coberta | `accessibility`, `adjust` |
| 11 | Remover item | coberta | `accessibility`, `edit-remove` |
| 12 | Cadastro manual | coberta | `accessibility`, `items`, `add` |
| 13 | Tarefas do dia | coberta | `accessibility`, `tasks` |
| 14 | Tipos de rotina | coberta | `accessibility`, `types` |
| 15 | Configurações | coberta | `accessibility`, `settings` |
| 16 | Exportar e importar | coberta | `accessibility`, `exchange` |
| 17 | Lembrete de exportar | coberta | `accessibility`, `export-reminder` |
| 18 | Meu uso | coberta | `accessibility`, `my-use`; recuperação em `migration` |
| 19 | Estados do sistema | coberta (vazio, segunda aba, sem espaço, versão nova) | `accessibility`, `storage`, `pwa-update` |
| 20 | Mais | coberta | `accessibility`, `shell` |
| 21 | Subrotina | coberta | `accessibility`, `subroutine` |
| 22 | Criar itens da subrotina | fora por D-81 | não existe no app |
| 23 | Lembrete da subrotina | coberta | `accessibility`, `reminders` |
| 24 | Apagar todos os meus dados | coberta | `accessibility`, `erase` |

Nenhuma tela ficou como "Should não entregue". Também percorridas: Início, tutorial, termos, Sobre, Compartilhar o app, Meus itens, Novo tipo e Editar item.

## Contraste medido
Ferramenta: `scripts/lib/contrast.mjs` (fórmula WCAG 2.2). Paleta dos cinco tipos em `docs/ux/TYPE_PALETTE_CONTRAST.md`, todas acima do mínimo.

| Uso | Cores (frente / fundo) | Razão | Mínimo |
|---|---|---|---|
| texto sobre branco | `#0f172a` / `#ffffff` | 17,85 | 4,5 |
| texto sobre o fundo da página | `#0f172a` / `#f8fafc` | 17,06 | 4,5 |
| texto auxiliar sobre branco | `#475569` / `#ffffff` | 7,58 | 4,5 |
| texto auxiliar sobre o fundo da página | `#475569` / `#f8fafc` | 7,24 | 4,5 |
| texto auxiliar na coluna de hoje | `#475569` / `#f0fdfa` | 7,27 | 4,5 |
| botão desabilitado (isento, medido) | `#475569` / `#e2e8f0` | 6,15 | 4,5 |
| texto sobre resumo e selo | `#0f172a` / `#f1f5f9` | 16,30 | 4,5 |
| texto marcado | `#0f172a` / `#fde68a` | 14,33 | 4,5 |
| marca como texto sobre branco | `#0f766e` / `#ffffff` | 5,47 | 4,5 |
| destino atual na barra | `#0f766e` / `#e0f2f0` | 4,72 | 4,5 |
| branco sobre a marca | `#ffffff` / `#0f766e` | 5,47 | 4,5 |
| erro e "agora" sobre branco | `#b91c1c` / `#ffffff` | 6,47 | 4,5 |
| contador de pendentes | `#ffffff` / `#b91c1c` | 6,47 | 4,5 |
| aviso sobre branco | `#78350f` / `#ffffff` | 9,07 | 4,5 |
| aviso âmbar | `#78350f` / `#fef3c7` | 8,15 | 4,5 |
| aviso de arquivo sem cifra | `#78350f` / `#fffbeb` | 8,75 | 4,5 |
| aviso de sem espaço | `#7f1d1d` / `#fee2e2` | 8,20 | 4,5 |
| faixa do lembrete e chip marcado | `#ffffff` / `#0f172a` | 17,85 | 4,5 |
| ajuda na faixa do lembrete | `#e2e8f0` / `#0f172a` | 14,48 | 4,5 |
| borda de campo e de chip | `#64748b` / `#ffffff` | 4,76 | 3 |
| borda da lacuna livre | `#64748b` / `#ffffff` | 4,76 | 3 |
| foco sobre branco | `#0f766e` / `#ffffff` | 5,47 | 3 |
| foco sobre o fundo da página | `#0f766e` / `#f8fafc` | 5,23 | 3 |
| foco na faixa do lembrete | `#ffffff` / `#0f172a` | 17,85 | 3 |
| "toque aqui" do tutorial | `#b45309` / `#f8fafc` | 4,80 | 3 |

Fora da medição, por serem decorativos: separadores e trilhos em `#e2e8f0` (o controle ou o estado é identificado por texto, ícone ou forma), sombras e o escurecimento atrás da folha.

## Limites
- Só Chromium de computador; sem aparelho real, leitor de tela ou zoom de texto a 200% neste percurso.
- O axe cobre parte dos critérios; o roteiro manual segue pendente (T-087).

## Limites desta medição (revisão da T-085)

- A regra `target-size` (WCAG 2.5.8) vem desligada no axe: o tamanho dos alvos é conferido só onde há teste próprio.
- O percurso E-10 roda com o service worker bloqueado.
- A guarda de contraste só falha com cor nova em `app.css`; combinações novas de cores já medidas não são detectadas.
- A rota oculta `#/texto` (D-81) continua alcançável, mesmo sem link.
- Foco e anúncio na troca de tela, barra inferior com texto a 200% e leitor de tela não foram verificados (T-087).
