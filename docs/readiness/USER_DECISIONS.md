# Decisões tomadas sem a pessoa — RotinaFácil

> Cada item vira **confirmada** ou **alterada** na aprovação do gate. Decisões técnicas ficam nos ADRs.

| ID | Área | Decisão | Por que | Alternativa | Status |
|---|---|---|---|---|---|
| D-01 | 0 | Plataforma: Web mobile-first (PWA), usada no celular (Chrome Android, iPhone etc.) | Dita pela pessoa | Apps nativos | confirmada |
| D-02 | 0 | Sem pagamentos; uso pessoal e gratuito | Dita pela pessoa | — | confirmada |
| D-03 | 0 | Mockups de todas as telas | Dita pela pessoa | Só 5 principais | confirmada |
| D-04 | 4 | IA local, leve, offline e sem custo (interpretador por regras, sem API paga nem chave); atrás de interface trocável | Dita pela pessoa | API da Claude (custo + chave) | confirmada |
| D-05 | 4 | Dados só no navegador do aparelho (armazenamento local, ex.: IndexedDB); outra opção sem custo só como critério de avaliação | Dita pela pessoa | Backend com sincronização | confirmada |
| D-06 | 2 | Voz via Web Speech API do navegador (gratuita, depende do navegador); digitação sempre disponível como alternativa | Confirmada pela pessoa no chat | Sem voz | confirmada |
| D-07 | 7 | Acesso no celular por URL. A pessoa citou "URL do Claude"; destino de hospedagem NÃO definido e a Factory não executa deploy. Qualquer conta/custo exige "sim" explícito | Não há conta de hospedagem | Rede local Wi-Fi | pendente |
