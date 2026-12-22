# F0-V: roteiro do teste de viabilidade do Pages (T-012 prepara, T-013 executa)

> Preparado em 2026-12-22 por `devops-platform`. **Nada foi publicado, habilitado ou enviado.**
> Cada passo marcado **[sim]** é ação restrita: pede o "sim" de João na hora, com ação, alvo,
> quem aprovou, data, riscos aceitos e rollback registrados.
> Alvo: `https://joaorodriguesz.github.io/rotina-facil/`.

## Resultado esperado
O Pages serve a página mínima (`f0v/`: três arquivos, sem dados, sem armazenamento) em HTTPS e
ela é retirada em seguida. Se não servir, registrar "não serve" e rever D-07, D-30 e R-01.

## SEC-06: outro conteúdo em `joaorodriguesz.github.io`? **SIM**
Lido em 2026-12-22 (somente GET em `users/joaorodriguesz/repos`, `repos/<repo>/pages` e nas
páginas publicadas). Não há repositório de site de usuário (`joaorodriguesz.github.io`).

| Repositório | No ar em | Scripts de terceiros na página inicial |
|---|---|---|
| `calculus` | `/calculus/` | jsDelivr (Bootstrap com integridade; `regression` sem), cdnjs (`math.js` sem integridade) |
| `safe-deck` | `/safe-deck/` | unpkg (`mqtt`, sem versão fixa nem integridade) |
| `stack-learn` | `/stack-learn/` | jsDelivr e maxcdn (Bootstrap) |

Os três dividem a origem com o RotinaFácil: um script deles (ou de um CDN que eles carregam)
poderia ler ou apagar o IndexedDB `rf-rotinafacil` (R-07). SEC-06 **não está atendida**: eles não
são "estático próprio, sem JavaScript de terceiros".

- **F0-V (página sem dados):** não há o que vazar; pode ser feito se João aceitar registrar o "SIM".
- **App real com dados:** bloqueado até João escolher (cada opção pede "sim"):
  1. desativar o Pages dos três repositórios (recomendado; custo zero; os três sites saem do ar);
  2. domínio próprio para o RotinaFácil (custo);
  3. aceitar o risco por escrito, revendo SEC-06 e D-46 (não recomendado).

### Aceite do risco SEC-06 para teste do app (opção 3)
- **Quem e quando:** João, 2026-12-22 (no chat).
- **Ação e alvo:** publicar o app em `https://joaorodriguesz.github.io/rotina-facil/`.
- **Risco aceito:** `calculus`, `safe-deck` e `stack-learn` dividem a origem; scripts deles, ou dos CDNs
  que carregam, podem ler, alterar ou apagar os dados do app.
- **Condição:** somente **dados fictícios**. A questão do endereço será resolvida depois; antes de
  qualquer dado real, escolher a opção 1 ou 2. SEC-06 continua **não atendida**.
- **Como publicar:** `.github/workflows/pages-app.yml`, manual e só da `main`. Push, merge, habilitar o
  Pages e disparar seguem os passos 1 a 5 abaixo, trocando o nome do workflow.
- **Rollback:** "Retirar", passos 1 e 2.
- Este aceite substitui, só para este teste, os trechos deste roteiro que bloqueiam o app real.

## Pré-condições
- [ ] T-012 revisada e mesclada na `main` local.
- [ ] Varredura de segredos e dados pessoais refeita **antes do push** (SEC-25, T-010).
  Há 359 commits na `main` local que não estão no remoto (contagem de 2026-12-22): o primeiro
  push publica **todo o código e histórico**, e isso não se desfaz por completo.
- [ ] "SIM" de SEC-06 visto por João.

## Publicar (método: GitHub Actions, manual)
`workflow_dispatch` só funciona com o arquivo do workflow já na `main` do GitHub.

1. **[sim] Enviar por PR** (a `main` é protegida):
   `git push origin <branch-atualizada>` e `gh pr create --base main`. O `ci.yml` roda no PR;
   ele **nunca rodou no GitHub**, então pode falhar e precisar de correção.
2. **[sim] Mesclar o PR** com o `ci.yml` verde. Mesclar não publica nada (`pages-f0v.yml` é só manual).
3. **[sim] Habilitar o Pages** com fonte "GitHub Actions":
   `gh api -X POST repos/joaorodriguesz/rotina-facil/pages -f build_type=workflow`
   (ou Settings > Pages > Source > GitHub Actions).
   **Não** usar "Deploy from a branch": publicaria o repositório inteiro.
4. Conferir que o ambiente `github-pages` só aceita a `main` (somente leitura):
   `gh api repos/joaorodriguesz/rotina-facil/environments/github-pages/deployment-branch-policies`
   Se não restringir, ajustar em Settings > Environments (**[sim]**).
5. **[sim] Disparar:** `gh workflow run pages-f0v.yml --ref main -R joaorodriguesz/rotina-facil`
   e acompanhar com `gh run watch -R joaorodriguesz/rotina-facil`.
6. Conferir e registrar:
   - `curl -sSI https://joaorodriguesz.github.io/rotina-facil/` responde 200; anotar `Cache-Control`
     e `Strict-Transport-Security`;
   - `curl -sSI http://joaorodriguesz.github.io/rotina-facil/` redireciona para HTTPS;
   - no navegador: "HTTPS: sim. Contexto seguro: sim. Service worker disponível: sim.", sem erro no
     console além de um possível 404 de `/favicon.ico`.
7. **[sim] Retirar na mesma sessão** (abaixo).

O workflow usa token `contents: read`; só o job `deploy` tem `pages: write` e `id-token: write`;
ações fixadas por SHA; sem `npm ci` e sem secrets.

## Retirar
1. `gh api -X DELETE repos/joaorodriguesz/rotina-facil/pages` (ou Settings > Pages > Unpublish site).
2. Conferir depois de alguns minutos que a URL responde 404. Há cache de até 10 minutos
   (`max-age=600`, observado em outro site da conta).
3. PR removendo `.github/workflows/pages-f0v.yml` e `f0v/` (com o modo `--f0v` de `scripts/build.mjs`,
   o script `build:f0v` e o teste correspondente).

## Rollback
| Passo | Como voltar |
|---|---|
| Pages habilitado ou página publicada | "Retirar", passo 1 |
| Ambiente `github-pages` criado | Settings > Environments > apagar (opcional) |
| PR mesclado | PR de reversão |
| Código enviado a repositório público | **Sem volta completa** (clones, cache, forks). Só tornar privado, o que no plano gratuito desliga o Pages |

## Reverter uma versão do app: o endereço precisa levar um `sw.js`
Quem já abriu o app (T-094 em diante) o recebe do cache do aparelho. Se a publicação nova **não tiver
`sw.js`** (build anterior à T-094, `pages-f0v.yml` no mesmo endereço, ou Pages desligado), o 404 não
remove nada: o aparelho continua abrindo a versão antiga. Publicar cada caso exige os "sim" de sempre.

**Caso 1 (preferido): voltar o código, mantendo o app instalável.** Reverter só o commit ruim, nunca a
T-094, e publicar pelo `pages-app.yml`. O build gera um `sw.js` diferente do ruim; o aparelho o baixa ao
abrir com internet e troca quando o app é fechado por completo e reaberto. Se o commit revertido muda o
`schemaVersion`, reverter não vale (D-63, `INFRASTRUCTURE_PLAN.md`, "Rollback").

**Caso 2: tirar o app dos aparelhos** (voltar para antes da T-094 ou pôr outra página no endereço).
Publicar junto este `sw.js`, na raiz do pacote: `public/sw.js` em uma árvore anterior à T-094, ou
`f0v/sw.js` para o `pages-f0v.yml`. Ele apaga só os caches deste app e se desregistra; não toca nos
dados (IndexedDB).

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const prefix = 'rf-' + new URL(self.registration.scope).pathname + '|';
      for (const name of await caches.keys()) if (name.startsWith(prefix)) await caches.delete(name);
      await self.registration.unregister();
    })(),
  );
});
```

- Manter o arquivo publicado: quem não abrir o app nesse período continua com a versão antiga. Com o
  Pages desligado não há como entregá-lo.
- O aparelho precisa abrir o app com internet; a página nova aparece na abertura ou recarga seguinte.
- Conferir: `curl -sS https://joaorodriguesz.github.io/rotina-facil/sw.js` responde 200 com o conteúdo acima.
- Testado em 2026-12-22 só em localhost, no Chrome. Não testado no Pages nem em celular.

## Riscos
- Exposição pública do código e do histórico no push (R-09).
- Origem compartilhada (R-07, SEC-06 acima); endereço pode ser descoberto (R-23).
- Página esquecida no ar (R-23): retirar na mesma sessão.
- `ci.yml` ou o workflow falhar na primeira execução real (R-01).

## Depois: publicar o app real em `/rotina-facil/`
**Subcaminho:** o build atual funciona. `base: './'` gera `./assets/...`; em 2026-12-22 o `dist` foi
servido localmente sob `/rotina-facil/` no Edge: a interface montou, a navegação por hash
(`#/adicionar`) e o recarregar funcionaram. Único erro: um 404 sem recurso do pacote (atribuído ao
`/favicon.ico` pedido na raiz da origem; inferência).
**Service worker e manifest ainda não existem** (`src/pwa` é esqueleto; `public/` vazia): hoje o app
não é instalável nem abre offline. Quando forem criados (F5), usar caminhos relativos
(`register('./sw.js')`, `start_url` e `scope` `./`, ícones relativos) e repetir o teste em subcaminho.

Para publicar o app, **não** reutilizar `pages-f0v.yml`: criar o `pages.yml` de
`INFRASTRUCTURE_PLAN.md` (T-069), com job `build` rodando todos os testes e `npm run build`
(que já executa `check:bundle`), enviando `dist/`. Antes: SEC-06 resolvida, deploy de ensaio
(D-62) e "sim" próprio.

## Checklist do `/saas-deploy check` (executado em 2026-12-22; nenhum deploy)
Comando: `node scripts/lib/saas-deploy.mjs <produto> check` (Factory).
Saída: **não configurado**, `"configured" ainda é false`. É o esperado.

| Item conferido pelo script | Estado em 2026-12-22 |
|---|---|
| `configured: true` | Não (só depois da saída do ensaio) |
| Destino (`target.kind`, `provider`) | Preenchido: `other`, GitHub Pages |
| `environments.production` | Preenchido; URL ainda hipótese |
| `artifacts` com `build` | Preenchido; `npm run build` existe e passa |
| `secrets` | `[]` |
| `healthcheck.path` | `/rotina-facil/` |
| `rollback` | Preenchido; **não ensaiado** |
| Estágio `development` e plano aprovado | Não avaliado pelo script enquanto `configured` é false |
| Tarefas do plano Concluídas | Não (há tarefas pendentes) |
| Testes no commit atual, árvore limpa, fora de branch de tarefa | Não atendido: branch de tarefa |
| **Outro conteúdo em `joaorodriguesz.github.io`? sim/não** | **SIM** (`calculus`, `safe-deck`, `stack-learn`) |

O F0-V é um teste de viabilidade, não o deploy do app: não depende de o check ficar "pronto".
