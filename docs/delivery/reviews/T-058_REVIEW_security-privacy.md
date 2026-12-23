# T-058 — revisão de segurança e privacidade

- Data: 2026-12-23
- Revisor: security-privacy
- Escopo: `git diff main...HEAD` (até `1a33d7f`), contra a linha T-058 de `docs/planning/TASK_BACKLOG.md`, a tela 16 da spec de UX e do mockup, SEC-34 e SEC-35
- Verificado: leitura do código; `node scripts/check-sinks.mjs` (142 arquivos, 0 violações); `node --test tests/unit/check-sinks-blob.test.mjs` (2 de 2); `npx vitest run tests/unit/exchange-usecases.test.ts` (17 de 17); sondagem do `scanSource` com os casos do M1; capturas `test-results/shots/exportar-320.png` e `exportar-resumo-320.png`
- Não verificado: E2E (`tests/e2e/exchange.spec.ts` e `storage.spec.ts` não foram executados por mim), axe, demais suítes, compartilhar e copiar em aparelho real

## Resultado

Nenhum achado grave.

- **Exceção do `check-sinks`:** o valor está preso a `URL.createObjectURL(blob);`, que no navegador só produz URL `blob:`. Texto depois do `;` é outra instrução e continua verificado (`...(blob); location.href = evil;` reprova). Há folgas no verificador e no texto do ADR (M1), sem exploração no código atual.
- **Perda de dados:** a tela só substitui depois de prévia e toque em "Substituir tudo"; o foco inicial é "Cancelar"; o texto diz que os dados de agora serão apagados, sem volta, e manda exportar antes. Arquivo inválido não grava nada. Sair da tela descarta a prévia, o que também contorna na prática o M1 da T-057. O recarregamento após o sucesso e o aviso na aba de leitura resolvem o M5 da T-057.
- **Mensagens:** "Nada foi alterado" só aparece em caminhos anteriores à troca ou com a transação abortada. `IMPORT_NOT_VERIFIED` diz que os dados já foram substituídos e não oferece tentar de novo. A promessa de nova tentativa de apagar a cópia é verdadeira (`retryPendingDiscard` em `app/review.ts`).
- **Texto claro (SEC-35):** o aviso fica antes dos três botões; baixar, compartilhar e copiar só por toque; nada novo em `localStorage` nem em log. A marca pós-importação fica em `history.state` e não leva dado pessoal.
- **`exportData` sem tipos:** os tipos iniciais entram só em memória, com contador coerente; nada é gravado no aparelho.
- **320 px:** sem corte nas capturas; `main` tem `overflow-wrap: anywhere`, então nomes e caminhos longos quebram. A sobreposição da barra inferior em `exportar-320.png` é efeito da captura de página inteira com barra fixa.

## Graves

Nenhum.

## Menores

- **M1 — Exceção do `check-sinks` mais larga do que o ADR-0006 diz.** Passam no verificador: `window.location.href = URL.createObjectURL(blob);` e `outro.href = ...` (o ADR afirma que "outra variável" reprova); o mesmo trecho em `src/ui/platform/file-io.ts` ou `public/platform/file-io.ts` (casamento por sufixo); `blob` redeclarado como `text/html`; e `URL` sombreado por um objeto local. Sugestão: exigir `link.href = ...` no padrão, ancorar o caminho em `src/platform/file-io.ts`, acrescentar esses casos ao teste e ajustar o ADR (o tipo `application/json` e o `download` são garantidos pela revisão, não pelo verificador). O ADR segue "Proposto".
- **M2 — "Última exportação: hoje" sem prova de arquivo guardado.** Copiar o texto, ou um download bloqueado ou cancelado pelo navegador, também marcam `lastExportAt`. Com isso o lembrete da T-062 pode ser adiado sem existir cópia. Sugestão: decidir na T-062 se "copiar" conta.
- **M3 — Aba só para leitura pode exportar texto antigo.** O arquivo é preparado ao abrir a tela; depois de "Os dados mudaram na outra aba", os botões continuam entregando o conteúdo anterior. Sugestão: esconder os botões ou preparar de novo quando `stale`.
- **M4 — Cópia retida sem aviso nem descarte após `IMPORT_NOT_VERIFIED` ou falha na substituição** (vem do M4 da T-057). A mensagem não diz que uma cópia dos dados anteriores ficou no aparelho, e ainda não há "Descartar cópia" (SEC-34). Resolver na T-060 e antes de publicar.
- **M5 — E-06 diverge da letra do aceite.** O E2E importa num contexto novo com 2 abas, em vez de "apagar em 2 abas", porque a tela 24 é da T-061. Sugestão: registrar a ressalva no backlog e completar o cenário na T-061.
- **M6 — Falha ao abrir o banco na prévia aparece como "Não consegui ler o arquivo".** Nada é alterado, mas a causa informada não é a real.

## Resolução

| Achado | Situação | Destino sugerido |
|---|---|---|
| M1 | Aberto | T-058 (ajuste pequeno) ou tarefa de acompanhamento |
| M2 | Aberto | T-062 |
| M3 | Aberto | T-058 ou acompanhamento |
| M4 | Aberto | T-060, antes de publicar |
| M5 | Aberto | T-061 |
| M6 | Aberto | Aceitar ou acompanhamento |

Veredito: aprovado
