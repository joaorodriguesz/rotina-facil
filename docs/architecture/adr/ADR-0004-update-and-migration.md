# ADR-0004 — Atualização do app (service worker) e migração de dados

- **Status:** Proposto (aguarda gate)
- **Data:** 2026-12-20
- **Departamento:** `software-architecture`
- Detalhes: ARCHITECTURE seções 8 e 10; diagrama `diagrams/update-migration.drawio`.

## Contexto
O app é cache-first e guarda dados que não podem ser perdidos (D-10). A revisão de engenharia (G1, G2) mostrou que o ciclo de atualização com várias abas e a ordem da migração não estavam executáveis. RN-74 (confirmada): troca só por toque ou ao reabrir; migração com cópia; falha mantém dados e versão anterior.

## Decisão
1. **SW:** `sw.js` de nome fixo, lista de pré-cache e identificador do build injetados depois do empacotamento; `register(..., { updateViaCache: 'none' })`; responde só GET de mesma origem; aceita só `SKIP_WAITING` de clientes do escopo. Sem `skipWaiting` automático.
2. **Várias abas:** `controllerchange` em todas; aba com edição não recarrega e vira somente leitura; apagar caches antigos só na ativação; sem importação dinâmica em tempo de execução.
3. **Recuperação:** `recover.ts` (sem módulo) detecta app que não iniciou em 8 s e oferece atualizar (aplica sem pedir, pois não há edição) ou reparar (desregistra SW e apaga `rf-*`, nunca o IndexedDB).
4. **Migração:** abrir sem versão → cópia em `rf-rotinafacil-backup` (sempre refeita, registro único e completo) → fechar → reabrir com versão nova → `upgradeneeded` atômico. `blocked` é espera visível, não falha. Falha: banco na versão antiga, tela de recuperação com despejo bruto.
5. **Escritor único** (Web Locks) executa migração, importação e "apagar tudo".

## As 8 perguntas
1. **Problema:** trocar de versão e de esquema sem perder dados nem prender o aparelho num build ruim. 2. **Benefício:** atende RN-74, NFR-06 e NFR-11. 3. **Custo:** R$ 0; tempo de escrita e de teste. 4. **Complexidade adicional:** média; é o ponto de maior risco do produto. 5. **Alternativa mais simples:** `skipWaiting` automático e migração direta no `upgradeneeded` sem cópia; descartada por perder edição e dados. Plugin de PWA: não cobre sem `skipWaiting` e recuperação (ADR-0001 E). 6. **Manutenção:** cada versão nova de esquema acrescenta uma etapa `n → n+1` e seu teste. 7. **Testes:** E2E com duas versões e duas abas e migração v1→v2 sintética **em Chromium real** (o `fake-indexeddb` não cobre aborto, `blocked` nem abas). 8. **Portabilidade:** APIs padrão; comportamento de `blocked` e de aborto vem da especificação (**hipótese** até testar).

## Consequências
- A cópia de segurança fica na mesma origem: protege de bug de migração, **não** do apagamento do navegador nem de outra página da mesma origem; duplica o volume de dados e é apagada por "apagar tudo".
- A correção de um build ruim chega por toque (ou automaticamente se o app não inicia); quem tem a versão boa não é afetado até tocar.
- **Teste de migração v1→v2 sintética é pré-requisito** para considerar este desenho aprovado na construção.
