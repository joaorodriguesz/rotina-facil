# Ensaio de volta de versão (T-071), 2026-12-25

Executado no app publicado, com o "sim" de João no chat ("Sim, pode testar").
Método: reverter por Pull Request a última publicação (PR 29) e depois desfazer a reversão.

## Tempos medidos (UTC)

| Etapa | Volta à versão anterior (PR 30) | Republicação da atual (PR 31) |
|---|---|---|
| Início | 14:25:30 | ~14:38 (PR aberto 14:38:25) |
| Testes do CI | 7 min 16 s | 6 min 47 s |
| Mesclagem | 14:35:26 | 14:46:06 |
| Publicação (workflow) | 34 s | 37 s |
| No ar | 14:36:02 | 14:46:45 |
| **Total** | **cerca de 10 min 30 s** | **cerca de 9 min** |

O total inclui a espera entre o fim dos testes e a mesclagem, feita à mão. O que domina é o CI (cerca de 7 min).

## Conferências
- Código: depois do PR 30, o `main` ficou idêntico ao de depois do PR 28; depois do PR 31, idêntico ao de depois do PR 29.
- O nome do cache muda a cada publicação mesmo com código igual, porque a versão leva o commit (`scripts/app-version.mjs`).
- Usuário de teste (perfil persistente do Chrome no computador, dados fictícios): antes da volta tinha 1 atividade e 5 tipos; depois de cada troca apareceu "Atualizar", o toque trocou a versão e os dados continuaram iguais (banco v1).
- Depois de cada publicação: service worker ativo e app abrindo sem internet. Um erro 404 no console, já conhecido e atribuído ao favicon (hipótese).
- `Cache-Control` do `sw.js` no Pages: `max-age=600`.

## Não executado
- **Volta depois de migração de banco:** não há migração publicada (só existe o esquema v1). Limitação registrada: versão antiga não abre banco mais novo (mensagem de banco mais novo, coberta por E2E `D-63` em `tests/e2e/migration.spec.ts`). Nesse caso, exportar antes e corrigir para a frente.
- Republicar um commit antigo direto pelo workflow, sem reverter.
- Aparelho Android real (T-072) e iPhone.
- Consumo de minutos do GitHub Actions além da duração das execuções.

## Conclusão
A volta por reversão funciona em cerca de 10 minutos para mudanças sem migração de banco. Se o CI falhar por teste instável, o tempo aumenta.
