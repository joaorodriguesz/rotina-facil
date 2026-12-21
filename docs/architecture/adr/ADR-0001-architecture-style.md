# ADR-0001 — Estilo de arquitetura, TypeScript, Vite e código próprio

- **Status:** Proposto (aguarda Readiness Gate e aprovação da pessoa)
- **Data:** 2026-12-20 (revisado após as revisões de engenharia e segurança; as decisões de Preact e de hospedagem/CI foram separadas nos ADR-0002 e ADR-0003, e a de atualização/migração no ADR-0004)
- **Departamento:** `software-architecture`
- Detalhes: [ARCHITECTURE.md](../ARCHITECTURE.md)

## Contexto
- Uma pessoa desenvolve, usa e opera o app (persona única, D-08). Sem usuários externos, sem receita, sem SLA.
- Restrições confirmadas: Web mobile-first PWA (D-01); sem pagamentos e custo R$ 0 (D-02); interpretador local por regras atrás de interface trocável (D-04); dados só no navegador, com exportar/importar e apagar tudo (D-05, D-10, D-32); voz por Web Speech API com digitação sempre, local primeiro (D-06, D-43); GitHub Pages condicionado à verificação (D-07, D-24, D-30); subrotinas com lembrete a cada 30 min e degradado aceito (D-38); permissão de notificação só por toque (D-41); dependências aprovadas (D-42); ícones Font Awesome Free (D-40).
- Não há dado de outras pessoas, então multi-tenancy, escala horizontal e backup em nuvem não se aplicam (NFR-18).

## Decisão
1. **Estilo:** monólito modular **somente de front-end**, um único artefato estático. Camadas `domain` (puro) / `interpreter` / `persistence` / `platform` / `app` / `ui` / `pwa`, dependências só para dentro, verificadas por script. `ui` pode fazer `import type` do domínio.
2. **Stack:** TypeScript (estrito) + Vite (`base` relativo) + IndexedDB direto com camada própria + service worker próprio; Vitest, Playwright, axe-core e fake-indexeddb nos testes. UI em Preact: ADR-0002. Sem biblioteca de estado, rota, i18n, datas, PWA, validação nem CSS. Ícones SVG copiados do Font Awesome e revisados como código.
3. **Hospedagem e CI:** ADR-0003.
4. **Atualização do app e migração de dados:** ADR-0004.
5. **Lembretes:** faixa dentro do app como base; notificação e badge opcionais, só com a página viva; sem push nem agendamento local (ARCHITECTURE seção 11).
6. Versões exatas das dependências são fixadas na construção, com a documentação oficial, a licença e a reputação conferidas na hora. Cada dependência **nova** exige "sim" da pessoa (D-42 cobre só a lista aprovada).

## As 8 perguntas da política de simplicidade

### A. Estilo front-end only, sem backend
1. **Problema:** guardar e processar a agenda de uma pessoa, de graça, com privacidade (D-02, D-05).
2. **Benefício:** custo zero, sem conta, sem dados saindo do aparelho, funciona offline, nada a operar.
3. **Custo:** R$ 0; o preço é técnico: sem sincronização entre aparelhos, sem push, perda de dados se o navegador limpar (D-10, aceito).
4. **Complexidade adicional:** menor que qualquer alternativa; troca a complexidade de servidor pela de migração e backup locais.
5. **Alternativa mais simples:** não há; um backend seria mais complexo.
6. **Manutenção:** um repositório, um artefato estático.
7. **Testes:** núcleo puro em Vitest; E2E offline em Playwright.
8. **Portabilidade:** qualquer hospedagem estática serve; o app roda em `localhost`.

### B. TypeScript
1. Erros de unidade/formato (minutos, datas, IDs) e contratos entre camadas (inclui a união discriminada do interpretador). 2. Verificação em compilação. 3. Gratuito (devDependency). 4. Passo de compilação (já existe por causa do Vite). 5. JavaScript puro com JSDoc: possível, verificação mais fraca para um núcleo grande. 6. Atualizações pouco frequentes. 7. A compilação em CI. 8. Compila para JS padrão; sem lock-in.

### C. Vite
1. Servir em desenvolvimento e empacotar com hash de arquivo; `base: './'` igual em desenvolvimento e produção, o que dispensa variável de ambiente e funciona no subcaminho do Pages. 2. Build e servidor local sem configuração longa. 3. Gratuito. 4. Uma ferramenta e um arquivo de configuração, mais uma segunda entrada para o `sw.js` de nome fixo. 5. Sem empacotador: hash e lista de pré-cache à mão, e JSX/TS não rodam no navegador. 6. Atualizar a versão maior quando necessário. 7. `vite build` e `vite preview` no CI. 8. Saída é HTML/JS/CSS comum.

### D. Vitest, Playwright, axe-core, fake-indexeddb (somente desenvolvimento)
1. Provar RN-xx, o corpus, o modo offline, a atualização do SW, a migração, a acessibilidade (NFR-05, 06, 08, 11, 12). 2. Evidência automatizada exigida pela Definition of Done. 3. Gratuitos; Playwright baixa navegadores só no CI (versão fixa no lockfile, job sem segredos). 4. Quatro devDependencies; nenhuma vai ao pacote final. 5. Testes manuais apenas: não repetíveis e sem prova de offline. 6. Atualizações em lote (Dependabot). 7. Eles são os testes. **Limites declarados:** `fake-indexeddb` não reproduz aborto de upgrade, `blocked` nem várias abas, então esses casos rodam em Chromium real; Playwright WebKit não é o Safari do iPhone. 8. Nenhum lock-in.

### E. Código próprio no lugar de bibliotecas (estado, rota por hash, i18n, camada IndexedDB, service worker, validador, calendário)
1. Evitar dependências para problemas pequenos. 2. Menos superfície de cadeia de suprimentos, menor pacote, controle do fluxo de atualização (RN-74), do validador (lista de permissão) e do SW. 3. **Custo revisado:** ordem de 1.200 a 1.800 linhas mais testes (ARCHITECTURE seção 3); a estimativa anterior ("~100 linhas", "algumas centenas") estava subavaliada. É dívida declarada. 4. Código a manter e testar: camada IDB (migração, `blocked`, Web Locks), SW com recuperação, validador, `check-layers`, `check-sinks`, `check-icons`, `build-precache`, `check-size`, varredura de i18n. 5. `idb`, `workbox`/plugin de PWA, `zod`, bibliotecas de i18n/estado: cada uma resolveria parte com 1 dependência. **Não adotadas** por tamanho do problema e porque o SW precisa de comportamento fora do padrão (sem `skipWaiting`, recuperação). **Gatilho de reavaliação:** camada IDB acima de 500 linhas ou SW acima de 300; então reabrir com licença e reputação conferidas. 6. Cobertas por testes unitários. 7. Unidade + E2E em navegador real. 8. Sem lock-in.

## Consequências
- Positivas: custo e operação nulos; privacidade forte; núcleo testável e reaproveitável; troca do interpretador sem tocar na UI.
- Negativas: perda possível de dados (R1); lembrete não confiável com o app fechado (R3); voz depende do navegador (R2); sem cabeçalhos de segurança no Pages (R4, hipótese); mais código próprio a manter (item E).
- Trabalho exigido: scripts de camadas, de APIs proibidas, de ícones, de pré-cache e de tamanho; roteiro manual em aparelhos; teste de migração em navegador real.
- Não há migration destrutiva neste estágio. "Apagar todos os meus dados" e "importar substitui tudo" são destrutivas por definição e já exigem confirmação explícita (D-32, RN-72).

## Alternativas descartadas
- **Backend (Spring Boot/PostgreSQL ou serverless) com sincronização:** custo, conta e privacidade contra D-02/D-05; só se D-05 mudar.
- **Apps nativos ou Flutter/React Native:** contra D-01; exigem contas e lojas pagas.
- **IA em nuvem para interpretar:** custo e chave (D-04).
- **Angular, React, Vue, Svelte:** mais pesados ou com mais cerimônia que o necessário (**julgamento**, sem medição). Preact: ADR-0002.
- **Notificações por Push, Notification Triggers e Periodic Background Sync:** inviáveis sem servidor ou não padronizados (ARCHITECTURE seção 11).
- **Microservices/Kubernetes:** não se aplicam.

## Verificação pendente
Fatos consultados em 2026-12-20 (fontes em ARCHITECTURE seção 18). Seguem como hipótese: comportamento de `blocked` e de aborto de upgrade (só especificação), Web Locks, voz, notificação, badge e armazenamento nos aparelhos (ARCHITECTURE seção 19).
