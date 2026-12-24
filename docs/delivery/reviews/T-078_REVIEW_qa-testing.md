# T-078 — Revisão de qa-testing

Veredito: aprovado

Reavaliação do commit b689751. A primeira avaliação (ba59f50) foi "reprovado" por G1.

## Verificado na reavaliação
- `git diff ba59f50..b689751`.
- `vitest run` de `reminder-driver`, `reminders`, `storage-keys` e `export`: 63 de 63.
- `tsc --noEmit`, `check:layers` e `check:trace`: sem erro (`check:trace` mantém o aviso de 18 RN pendentes, a cargo da T-088).
- `decodeDevice` voltou a ser o de `main` (nenhuma linha removida ou chave nova em `decoders/settings.ts` nessa função).
- Por leitura: o código de `main` lê o `kv` por chave nominal, então ignora `kv/reminders`; a cópia e o despejo copiam todas as chaves sem decodificar; "apagar tudo" apaga o banco inteiro.
- Não executado: suíte inteira e Playwright, inclusive o E2E novo de "Fechar" e a verificação de 320 px e axe. Devem passar antes da mesclagem.

## Compatibilidade depois da correção
| Cenário | Resultado |
|---|---|
| Aba antiga depois da troca, ou reversão da versão publicada | `kv/device` legível; `kv/reminders` ignorada |
| Importação no código antigo (após reversão) | Não apaga `kv/reminders`. Ao voltar à versão nova, uma marca antiga pode no máximo segurar um aviso até o intervalo ou o bloco acabar (por leitura; aceitável) |
| Importação no código novo | Apaga `kv/reminders` |
| `kv/reminders` ilegível | Faixa aparece; o registro não é sobrescrito |

## Achados graves
| ID | Achado | Resolução |
|---|---|---|
| G1 | `reminderState` em `kv/device` tornava o registro ilegível para a versão publicada | Resolvido: chave própria `kv/reminders` |

## Achados menores
| ID | Achado | Resolução |
|---|---|---|
| M1 | "Fechar" não tirava a faixa com edição marcada | Resolvido |
| M2 | Gravar as marcas na abertura podia disparar `persist()` | Resolvido: gravação `automatic`, sem `afterWrite` |
| M3 | A faixa podia surgir num campo focado durante a avaliação | Resolvido |
| M4 | Faltavam testes de M1 e G1 | Resolvido (o E2E de M1 não foi executado por mim) |

## Tabela de resolução
| Achado | Severidade | Situação | Commit / evidência |
|---|---|---|---|
| G1 | Grave | Resolvido | b689751; `decodeDevice` como em `main`; teste "G1" em `reminder-driver.test.ts` |
| M1 | Menor | Resolvido | b689751; `ReminderBanner` fecha na hora; E2E adicionado (não executado aqui) |
| M2 | Menor | Resolvido | b689751; teste "M2" em `reminder-driver.test.ts`; Firefox não testado |
| M3 | Menor | Resolvido | b689751; o ouvinte confere o foco ao publicar; sem teste próprio |
| M4 | Menor | Resolvido | b689751 |

## Observação sem bloqueio
Em `ARCHITECTURE.md`, a linha "Dados" da tabela de módulos ainda não lista `reminders` entre as chaves `kv`, e a frase "histórico de desfazer e o `kv/reminders` e todo o `kv/device`" ficou mal redigida.
