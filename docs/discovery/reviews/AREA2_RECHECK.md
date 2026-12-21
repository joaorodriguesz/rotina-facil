# Reconferência Área 2 — problemas graves

> 2026-12-20 · Escopo: graves de `AREA2_REVIEW_software-architecture.md` e `AREA2_REVIEW_qa-testing.md` contra `docs/discovery/PRD.md` e `docs/requirements/BUSINESS_RULES.md`. Nenhum documento foi editado.

**Reconferido: sem pendência grave.**

## Arquitetura
- G1 (HTTPS/hospedagem): Pendente de propósito. PRD "Restrições técnicas pendentes" e RF-20 registram HTTPS como pré-requisito; destino GitHub Pages (D-07) ainda não verificado nem implantado.
- G2: RN-76, RN-72 (lembrete de 2 semanas), RF-18, RF-20, RF-24.
- G3: RF-02 (botão desabilitado sem rede), RF-18, RF-23, RN-70, NFR Privacidade (exceção única da voz).
- G4: RN-15, RN-34 (tabela de horários), RN-35 (corpus de no mínimo 60 frases), RF-03.
- G5: RN-31 e RN-34 (só horário inequívoco; do contrário pergunta; sem faixa padrão).
- G6: RN-02 (tabela de decisão, início = fim pergunta), RN-14 (k = teto(T/90) com tabela; exemplo de 120 min removido; k > 7 pergunta), RN-10, RF-04.
- G7: RN-21 (chave lexicográfica, guloso, sem retrocesso), RN-27 (semente), RN-20, RN-23.
- G8: RN-65 (modelo de semanas, snapshot, passadas congeladas, supressão), RN-66 (par de meia-noite), RN-60.

## QA
- G1: RN-14 e RN-10 (ver acima).
- G2: RN-12 (janela é preferência) e RN-13 (restrição só com "só, somente, apenas, exclusivamente").
- G3: RN-02 e RN-10 (um único comportamento).
- G4: NFR "Funcionamento offline" (RF-01, RF-03 a RF-19, RF-21 a RF-24; voz fora da conta).
- G5: PRD "celular de referência" (Android de entrada, Chrome atual, 360 px), RF-13 (44 px, 12 px, sem rolagem horizontal), metas de tempo como alvos não bloqueantes.
- G6: RN-26 (congela), RN-28 (tabela ação -> conta), RF-11, RF-23.
- G7: RN-34 e RN-35, RF-03.

## Observações (não graves)
- Estados "Proposta" ainda pendentes de confirmação da pessoa: D-25 a D-29 (RN-15, RN-21, RN-27, RN-28, RN-34, RN-35, RN-65, RN-72, RN-73, RN-76).
- O corpus `tests/fixtures/interpreter-corpus.pt-BR.json` está declarado como "a criar na construção" (ainda não existe).
