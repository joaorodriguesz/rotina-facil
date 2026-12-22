Veredito: aprovado

# Revisão T-094 — security-privacy (dono: engineering)

Data: 2026-12-22. Uma rodada. Escopo: `git diff main...HEAD` (até `bb3c40d`) contra a linha T-094 do backlog, SEC-12, SEC-13 e ARCHITECTURE seção 10. Nenhum código do produto foi alterado.

## Critérios de aceite
- Manifesto: `scope` e `start_url` relativos (`./`), ícones `any` e `maskable` 192/512. Os 4 PNG foram abertos: desenho próprio, sem texto nem dado pessoal; no maskable o desenho fica na área central segura e o fundo é pleno. Os PNG `any` têm cantos arredondados.
- `sw.js` de nome fixo, sem `eval`, `Function`, `importScripts`, `skipWaiting`, ouvinte de `message` ou acesso a IndexedDB. Pré-cache com hash do conteúdo. O `<head>` e a CSP não são tocados pelo `build-precache.mjs`.
- Escopo: só `GET` de mesma origem sob a pasta do app, e só URLs da lista. Nada é cacheado em uso. Caches `rf-/rotina-facil/|<hash>`; só esse prefixo é apagado (origem github.io compartilhada). Outro site da mesma origem ainda pode ler ou alterar esses caches e o IndexedDB: é o risco SEC-06, já aceito; o prefixo evita colisão acidental, não ataque.
- Resposta não-200 no pré-cache: simulado 404 no JS novo. A instalação falha inteira (`addAll`) e a v1 segue funcionando. Fica um cache vazio com o nome novo até a próxima ativação.
- Offline e hash: E2E com o servidor desligado reabre o app e mostra os dados. O primeiro carregamento precisa de rede e de o service worker terminar de instalar; fechar antes disso deixa o app sem uso offline.
- Nenhum texto promete notificação com o app fechado. Sem dado pessoal novo, sem terceiros, sem dependência nova.

## Comandos (PW_CHANNEL=chrome)
typecheck ok; build ok (CSP injetada, pré-cache de 10 arquivos, `check:bundle` 0 achados); test:unit 1450/1450; test:unit-node 28/28; check:static ok (`check:trace` avisa 35 RN pendentes, já conhecidas); test:e2e 92/92. Não executados: `npm ci`/`install`, execução com o Edge, teste em celular ou em HTTPS publicado.

## Atualização v1 para v2 simulada em localhost
Chrome, perfil persistente, subcaminho `/rotina-facil/`, `cache-control: max-age=600`. A v2 foi feita a partir do `dist` (JS renomeado e marcado; `index.html` e `sw.js` ajustados), não por um segundo build.

| Passo após publicar a v2 | Versão na tela |
|---|---|
| Trocar de tela (hash) | v1; a v2 foi baixada e ficou em espera |
| Recarregar 1 e 2 vezes | v1 |
| Abrir 2a aba; fechar só uma e recarregar | v1 |
| Fechar todas e reabrir | v2; cache antigo apagado; item gravado na v1 continua lá |

**Como a pessoa recebe a versão nova no celular:** abre o app com internet uma vez (a versão nova é baixada em segundo plano, sem aviso), fecha o app por completo (tirar dos apps recentes, e fechar também abas do Chrome com o app) e abre de novo. Puxar para recarregar não adianta. Voltar de segundo plano sem recarregar não procura versão. Ela não fica presa para sempre, mas não há aviso nem versão visível até T-066. Que "tirar dos recentes" libera o service worker no Android é hipótese, não testada em aparelho (T-072); no iPhone a troca pode demorar mais.

## Sem `updateViaCache` e sem favicon
- `updateViaCache`: sem efeito prático hoje (o padrão `imports` já não usa o cache HTTP para o `sw.js`, e não há `importScripts`; MDN, https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/updateViaCache, consulta em 2026-12-22), mas SEC-12 e a ARCHITECTURE pedem `'none'`, então T-066 precisa cumprir.
- Sem favicon: não é falha de segurança; o navegador pede `/favicon.ico` na raiz da origem compartilhada (fora do app, 404), e um `<link rel="icon" href="./icons/icon.svg">` resolve.

## Achados
| ID | Achado | Resolução |
|---|---|---|
| M1 | menor (corrigir antes de publicar): a instalação aceita qualquer resposta 200, sem conferir se combina com a lista. Simulado: `index.html` antigo entregue com 200 durante a instalação da v2 é guardado no cache novo; passado o cache HTTP, o app abre EM BRANCO, inclusive ao reabrir, até sair outra versão. Se a pessoa "limpar dados do site" para resolver, perde os dados. Que a CDN do Pages entregue arquivo velho logo após publicar é hipótese não verificada. Sugestão: no `install`, falhar se o `index.html` guardado referenciar `assets/` fora da lista (ou conferir o hash de cada arquivo), com teste; no mínimo, tratar em T-066/T-067. | — |
| M2 | menor (registrar antes de publicar): reverter para um build sem `sw.js` (anterior à T-094), ou publicar o `pages-f0v.yml` no mesmo endereço, não tira o app de quem já o abriu: simulado, o 404 do `sw.js` mantém a versão antiga servida pelo cache. A reversão precisa levar um `sw.js` (novo ou que se desregistre e apague só os caches com o prefixo). Incluir no roteiro de T-069. | — |
| M3 | menor: SEC-13 só está atendida em parte (sem `skipWaiting`). Atualização por toque, aviso e recuperação (`recover.ts`) ficam em T-066 e T-067, ambas obrigatórias antes do deploy de ensaio pela pré-condição de T-069. Publicar antes delas, pelo workflow manual, deixaria o usuário sem "Reparar". | — |
| M4 | menor: a descrição do manifesto diz "Depois da primeira abertura, funciona sem internet"; vale só depois que a instalação do service worker termina. | — |
| M5 | menor: ARCHITECTURE seção 10 ainda diz hash do commit, CSP injetada pelo `build-precache.mjs` e cache `rf-<idDoBuild>`; o código usa hash do conteúdo, CSP no `build.mjs` e `rf-<caminho>|<hash>`. Atualizar o documento. | — |

Nenhum achado grave.
