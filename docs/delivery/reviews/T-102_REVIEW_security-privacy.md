# T-102: revisão de segurança e privacidade

- Data: 2026-12-24
- Escopo: `git diff main...HEAD` (commits `1ddec4f` e `cace281`), branch `task/t-102-aceite-dos-termos-de-uso-e-privacidade-n`.
- Método: leitura do código, dos testes e dos documentos. A suíte **não** foi executada nesta revisão, nem houve teste em aparelho. Não é parecer jurídico.

## Graves

Nenhum.

## O que foi conferido no código

- **Aceite que falha em gravar ou armazenamento bloqueado:** `acceptTerms` captura o erro e `App` libera a sessão em memória. Os termos voltam na próxima carga, sem prender ninguém.
- **Aba antiga:** a aba nova fica somente leitura, mas o aceite (localStorage) e a exportação (só leitura) funcionam. O aceite em outra aba libera esta.
- **Recuperação e atualização:** apagar pendente, outra janela, falha do banco e tela de recuperação vêm antes dos termos. `UpdateNotice` aparece na tela dos termos.
- **Nada apagado sem aceite:** `purgeDoneTasks`, tutorial, lembretes e selo do ícone só rodam depois do aceite. "Apagar tudo" pendente é retomado, mas já tinha confirmação.
- **Exportar sem aceitar:** disponível, com o aviso de texto claro e sem o seletor de intervalo.
- **Crédito CC BY 4.0:** ícones, licença e endereço estão em Mais > Sobre, coberto por `tests/e2e/about.spec.ts`.
- **Texto e código:** não encontrei envio da rotina a servidor. Os `fetch` existentes pedem só arquivos do próprio app (reparo e service worker).

## Menores

- **M1. Responsável exibido.** "RotinaFácil Corp" não tem empresa registrada citada nos documentos. A tela pode sugerir uma pessoa jurídica e não identifica uma pessoa (LGPD, art. 9º, III, se a lei se aplicar). Já anotado em `TERMS_DRAFT.md`. Decisão de João antes de convidar.
- **M2. Menores de idade.** O aviso não fixa idade mínima. Também anotado; decisão de João.
- **M3. Apagar sem aceitar.** Quem recusa não alcança "Apagar todos os meus dados"; `terms.10` descreve um caminho que só existe depois do aceite. Sugestão: dizer que, sem aceitar, dá para apagar pelos dados do site no navegador (conferir o caminho em cada aparelho), ou oferecer apagar na tela dos termos.
- **M4. Aviso depois de apagar tudo.** "Tudo foi apagado deste aparelho." só aparece depois de aceitar de novo, porque `ImportedNotice` não é montado na tela dos termos. Quem fecha ali não vê a confirmação.
- **M5. LGPD desatualizada.** `LGPD_COMPLIANCE_ASSESSMENT.md` não lista `rf-terms-accepted` (versão, data e hora; finalidade; só no aparelho; sai com "apagar tudo"). As linhas 47 e 84 ainda dizem que o texto de privacidade está pendente.
- **M6. Cobertura.** Não há E2E com `localStorage` bloqueado ou `setItem` lançando erro. O teste unitário "sem armazenamento" cobre só `localStorage` indefinido. Nada obriga a trocar `TERMS_VERSION` quando `terms.*` muda.

## Resolução

| Item | Gravidade | Estado | Responsável sugerido | Bloqueia a mesclagem |
|---|---|---|---|---|
| M1 | Menor | Aberto | João | Não (decidir antes do convite) |
| M2 | Menor | Aberto | João | Não (decidir antes do convite) |
| M3 | Menor | Aberto | Engenharia | Não |
| M4 | Menor | Aberto | Engenharia | Não |
| M5 | Menor | Aberto | Segurança e privacidade | Não |
| M6 | Menor | Aberto | Engenharia | Não |

O risco de convidar sem advogado (R-08, D-86) continua sendo o aceito por João; esta revisão não o encerra.

Veredito: aprovado
