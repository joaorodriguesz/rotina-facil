# ADR-0002 — UI em Preact

- **Status:** Proposto (a escolha de Preact foi confirmada pela pessoa em D-42; a arquitetura em conjunto aguarda o gate)
- **Data:** 2026-12-20 (separado do ADR-0001 por pedido da revisão de engenharia, M10)
- **Departamento:** `software-architecture`

## Contexto
24 telas com estado reativo, formulários, listas e foco acessível, em uma PWA offline e pequena. D-42 confirma Preact em produção e registra a alternativa "JavaScript puro". Mudar esta decisão afeta só este ADR e a camada `ui`.

## Decisão
Preact + JSX na camada `ui`. As camadas `domain`, `interpreter`, `persistence`, `platform` e `app` não dependem de Preact. Regras de uso: sem a prop `style` (a CSP bloqueia estilo inline; ver ARCHITECTURE seção 10); sem `dangerouslySetInnerHTML`; todo dado da pessoa e do arquivo importado é renderizado como texto.

## As 8 perguntas
1. **Problema:** renderização, eventos e atualização de tela de 24 telas. 2. **Benefício:** menos código próprio e menos erros de atualização; tamanho de poucos KB (**hipótese**: ~4 KB, medir no build; orçamento de 500 KB, D-31). 3. **Custo:** gratuito; **licença a conferir na fonte oficial ao adicionar** (não verificada hoje). 4. **Complexidade adicional:** uma dependência de runtime e o JSX no build. 5. **Alternativa mais simples:** JavaScript puro, com uma dependência a menos, mas renderização, eventos e foco acessível à mão para 24 telas, o que tende a mais código e mais bugs; **estimativa sem protótipo**. A pessoa escolheu Preact em D-42. 6. **Manutenção:** atualização semestral da versão, via Dependabot. 7. **Testes:** componentes leves, E2E e axe-core. 8. **Portabilidade:** camadas de negócio independentes; trocar a UI afeta só `ui`.

## Riscos e verificação pendente
- **Hipótese:** a aplicação de `style` do Preact (CSSOM) é compatível com a CSP; por isso a prop `style` fica proibida até o E2E com CSP ativa provar o contrário.
- Versão, licença e reputação do pacote: conferir na hora de adicionar (D-42).

## Consequências
Positivas: menos código de UI. Negativas: dependência de runtime na cadeia de suprimentos (R10). Alternativa registrada: JavaScript puro; trocar exige novo "sim" e reabrir este ADR.
