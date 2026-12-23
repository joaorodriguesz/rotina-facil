# T-060: revisão de segurança e privacidade

- Data: 2026-12-23
- Revisor: security-privacy
- Escopo: `git diff main...HEAD`, branch `task/t-060-migracao-em-chromium-real-n5-blocked-fal` (commit `d8e1933`)
- Aceite: linha T-060 de `docs/planning/TASK_BACKLOG.md`
- Limite: IA não substitui parecer jurídico.

## Verificações executadas

| Verificação | Resultado |
|---|---|
| `npm run build` (inclui `check:bundle`) | OK |
| Busca por `rf-harness`, `HARNESS_MIG` e `fictíci` em todo o `dist/` | nenhuma ocorrência |
| `npx vitest run` | 58 arquivos, 1712 testes, todos passaram |
| `playwright test --project=chromium tests/e2e/migration.spec.ts` | 13 de 13 passaram |
| `npm run check:static` | o final da saída (`check:i18n`, `check:trace`) passou; `check:trace` avisa 21 RN ainda sem teste |

Não executados: a suíte E2E inteira (a pedido), WebKit, Firefox e aparelho real (iOS ou Android).

## O que foi conferido

- **A tela "Não foi possível iniciar o app" não aparece indevidamente.** No pacote publicado (banco v1), falha de migração e "não conferido" são inalcançáveis: não há versão menor que 1, e a verificação de cópia só roda com versão alvo maior que 1. Erro que não é de migração nem de versão segue como `ok` em `startupFailure`, e o aviso fica em cada tela. Na leitura do código, o único caminho no v1 é um banco com versão maior que 1 (`NEWER_SCHEMA`), que é o caso desejado (D-63).
- **Abertura normal preservada.** Banco inexistente nasce na v1 sem cópia; banco v1 reabre com os dados e sem cópia (testes 1 e 2).
- **"Descartar cópia".** Só aparece com cópia; exige dois toques ("Descartar cópia" e "Sim, descartar"), com guarda de toque duplo, "Cancelar" antes, aviso de que não há volta e de que a cópia pode conter dados já apagados. Aba somente leitura não apaga.
- **Cópia não é sobrescrita nem apagada sem verificação.** Os achados M1 a M3 da T-059 estão corrigidos e têm teste.
- **Arquivo `rotinafacil-raw`.** Leva: formato, versão do app, data da exportação, versão do banco, todos os stores crus (`types`, `fixed`, `activities`, `weeks`, `tasks`, `subroutine_items` e `kv`: configurações, contadores de uso, contadores de ID, estado do aparelho) e, se houver, o registro inteiro da cópia de segurança. Não leva `localStorage` nem rascunho em memória. É gerado só por toque, sem rede e sem log. O aviso de texto claro, sem cifra e não importável está na tela.
- **Harness fora do pacote.** Fica em `tests/e2e/harness/`, compila para `dist-harness/` (ignorado pelo Git), ouve só em `127.0.0.1` e não é entrada do build publicado. O workflow publica apenas `dist/`.
- Sem dependência nova. Nenhum secret no diff.

## Achados graves

Nenhum.

## Achados menores

**M1. Em "Meu uso", "baixe um arquivo antes" não tem como ser cumprido para a cópia.** `backup.confirmText` aparece nas telas 18 e de recuperação. Só a de recuperação tem "Baixar meus dados", que inclui a cópia. A exportação normal, acessível a partir do app aberto, leva os dados atuais, não a cópia. A pessoa pode exportar, achar que guardou o conteúdo da cópia e descartá-la. No v1, a cópia vista em "Meu uso" vem de importação que falhou (o banco principal fica intacto) ou de `IMPORT_NOT_VERIFIED` (caso raro em que a cópia é o único original). Sugestão: texto próprio em "Meu uso" ou oferecer o download ali.

**M2. A confirmação não muda quando a cópia é o único original.** Nas causas `not-verified` e `newer`, o texto é o genérico: não diz que a cópia é o único registro dos dados de antes da atualização. Em `newer`, o código antigo ainda oferece apagar uma cópia que pode ter sido criada pela versão nova. `not-verified` é inalcançável no v1. Resolver antes da primeira etapa real de migração.

**M3. O aviso do arquivo bruto não diz que ele inclui a cópia de segurança.** `recovery.dataWarning` diz "contém toda a sua agenda". Quando há cópia, o arquivo leva também itens já apagados. O aviso sobre dados apagados está no bloco da cópia, abaixo do botão, e não liga o fato ao arquivo (SEC-35, transparência).

**M4. Falha ao ler o banco principal impede salvar também a cópia.** `readRawData` retorna o erro antes de chamar `readRawBackup` se `openCurrent` ou `dump` falharem. Com o banco principal corrompido, justamente o caso de recuperação, a pessoa não consegue baixar a cópia íntegra e ainda vê "Descartar cópia".

**M5. Erro de leitura pode mostrar uma cópia que não existe.** `loadSafetyCopy` só trata `DB_UNAVAILABLE` como "sem cópia". Uma falha de `indexedDB.open` no banco de cópia vira `TRANSACTION_FAILED` (tempo esgotado ou navegador que recusa o IndexedDB), e a tela afirma "O app guardou neste aparelho uma cópia". Não apaga nada por si; é informação falsa. Achado por leitura de código, não reproduzido.

**M6. Só há download na recuperação, e o sucesso não é confirmável.** "Arquivo {name} baixado" aparece assim que o clique é disparado. Em PWA instalado no iOS o download pode não se concretizar (hipótese, não testada), e não há "compartilhar" nem "copiar texto" como alternativa (ARCHITECTURE seção 8). Testar em aparelho real antes da primeira etapa real de migração.

## Tabela de resolução

| Achado | Severidade | Situação | Quando |
|---|---|---|---|
| M1 | Menor | Corrigido (textos) | T-061: em "Meu uso" e na tela 24 o texto diz que Exportar não leva a cópia; na recuperação, manda usar "Baixar meus dados" |
| M2 | Menor | Aberto | Antes da primeira etapa real de migração |
| M3 | Menor | Corrigido | T-061: o aviso do arquivo bruto diz que ele traz também itens já apagados, se houver cópia |
| M4 | Menor | Aberto | Antes da primeira etapa real de migração |
| M5 | Menor | Aberto | Quando houver conveniência |
| M6 | Menor | Aberto | Antes da primeira etapa real de migração |

Veredito: aprovado
