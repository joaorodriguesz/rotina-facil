# Plano de infraestrutura e DevOps — RotinaFácil

> Departamento: `devops-platform` (Área 7, parte infraestrutura) · Atualizado em 2026-12-20 · Status: proposta
> Só documentação. Nada foi criado, configurado nem executado: nenhum workflow, Dockerfile, repositório remoto, Pages ou ajuste no GitHub.
> Este plano **consolida e referencia**; o detalhe técnico está em `ARCHITECTURE.md` (seções 13 e 16), `ADR-0003`, `SECURITY_REQUIREMENTS.md` (SEC-18 a 29) e `USER_DECISIONS.md`. Rede/DNS: não há VPS, firewall nem DNS próprio, então `network-infrastructure` não foi chamado.
> Legenda: **Fato** = conferido em fonte oficial (registrado na Área 4); **Hipótese** = a verificar.

## Resumo
App estático (PWA, sem backend, sem banco de servidor, sem secrets) publicado no GitHub Pages por GitHub Actions, em repositório público `joaorodriguesz/rotina-facil` (D-07, D-24). Custo R$ 0. Um único artefato (`dist`), promovido do build testado para produção sem recompilar: vale **dentro do `pages.yml`** (job `build` e job `deploy` no mesmo run). O build do `ci.yml` em PR é outro build e não é byte a byte o publicado após o merge; o pacote que conta como testado é o do job `build` do `pages.yml`.

## Ambientes
| Ambiente | Onde roda | Dados | Quem acessa | Promoção |
|---|---|---|---|---|
| Local | `vite dev` e `vite preview` no computador da pessoa (sem Docker: não há servidor nem serviço a conteinerizar) | Fictícios (fixtures); dados reais só no navegador da pessoa, fora do Git | Pessoa e agentes | — |
| Ensaio (etapa, não ambiente permanente) | Mesmo Pages, no **deploy de ensaio** (seção própria, D-62), com versões marcadas como teste | Fictícios | A pessoa, em perfil de navegador separado | Ação restrita própria |
| Produção | GitHub Pages: `https://joaorodriguesz.github.io/rotina-facil/` (**hipótese** até o Pages ser ativado) | Nenhum no servidor; os dados ficam no aparelho (D-05) | A pessoa (D-53: uso só pessoal) | Merge na `main` com o job `build` verde; **primeiro deploy exige "sim" próprio** |

**Sem staging, por quê:** (1) o Pages gratuito oferece um único site por repositório e não há ambiente separado; criar outro repositório público duplicaria a superfície (R13) sem ganho; (2) não há backend, secrets nem dados no servidor, então staging não valida nada que o job `build` não valide; (3) o job `build` roda **todos** os testes, inclusive E2E, sobre o pacote que será publicado, e o `vite preview` local serve de homologação; (4) a reversão é barata (revert). Se o app ganhar backend ou dados no servidor, reavaliar (também D-53). A Factory exige staging "sob demanda" só quando existir; aqui é omitido em `deploy.json`.

## Rede e exposição
- Um endereço `github.io` com HTTPS automático (**Fato**, ARCH 13); sem VPS, sem portas, sem firewall, sem DNS, sem domínio próprio. Domínio próprio é a saída se D-46 mudar (custo e "sim").
- Cabeçalhos HTTP: o Pages não os configura (**hipótese**); a CSP vai em `<meta>` (SEC-01..05, ARCH 10).
- Origem compartilhada `joaorodriguesz.github.io` (R13): regra de nenhum outro conteúdo na origem; risco residual aceito (D-46).

## CI/CD (descrito; os workflows só nascem na construção, com o "sim" de D-24/D-30)
Detalhe em ARCH 13 e ADR-0003. Resumo do que a infraestrutura precisa garantir:
| Item | Definição |
|---|---|
| `ci.yml` | Em PR e push fora da `main`: token só leitura, sem segredos; camadas, sinks, ícones, tipos, Vitest, build, tamanho (500 KB, não bloqueante), `npm audit --omit=dev --audit-level=high` (**bloqueante**), `check:static` (inclui a busca por `pull_request_target` e `uses:` sem SHA, `.npmrc` e a rastreabilidade RN -> teste, G6), E2E Playwright contra `vite preview` |
| `pages.yml` | Em push na `main`: job `build` (repete tudo, gera o artefato) e job `deploy` (`needs: build`; `pages: write` e `id-token: write` só aqui; ambiente `github-pages` restrito à `main`); `concurrency` sem cancelar implantação |
| Cadeia de suprimentos | Ações por SHA com versão em comentário; `npm ci --ignore-scripts`; Dependabot (`npm`, `github-actions`); nunca `pull_request_target`; dependência nova só com "sim" (SEC-18..23) |
| Falha bloqueia | Teste quebrado, vulnerabilidade alta/crítica em produção, SVG inválido, `uses:` sem SHA. Secret detectado: pelo secret scanning do GitHub e varredura local (D-51, pendente), **não** por etapa de CI na proposta |
| Mesmo artefato | O pacote do job `build` é o que o `deploy` publica; não há recompilação |
| Etapas da Factory sem equivalente | Staging, DAST, Trivy/imagem e aprovação antes de produção: não aplicáveis (sem contêiner nem servidor) ou substituídas por proteção da `main` (D-30) |

## Deploy
1. Merge na `main` (PR com `build` verde) dispara o `pages.yml`.
2. Job `build` testa e gera `dist`; job `deploy` publica (a implantação expira em 10 min se não concluir, **Fato**).
3. **Checagem pós-deploy** (smoke, manual no primeiro deploy): a página responde 200 em `/rotina-facil/`, o service worker registra e o app abre offline. Não há endpoint de saúde (sem backend). Conferir também o e-mail de falha do Actions (hipótese: vai para o e-mail da conta); sem alerta, um `pages.yml` falho deixa a versão anterior no ar em silêncio.
4. Migração de dados: roda no aparelho só após a troca autorizada pela pessoa (ARCH 8, ADR-0004); não há migration de servidor.

## Rollback
Fonte: ARCH 13 "Publicação ruim e reversão".
1. **Release sem mudança de esquema:** PR de reversão do commit ruim, mesmos portões, republicação automática. Reexecutar um run antigo é **hipótese** a testar: depende de o artefato ainda existir (retenção não verificada), e o `pages.yml` não tem `workflow_dispatch` hoje; adicioná-lo como segundo caminho de republicação é proposta a testar no ensaio. Se o `pages.yml` falhar, a versão anterior continua no ar.
   - **A publicação que reverte precisa levar um `sw.js`**: sem ele, quem já abriu o app segue na versão antiga. Como fazer: `F0V_PAGES_RUNBOOK.md`, "Reverter uma versão do app".
2. Quem tem a versão boa não é afetado até tocar em atualizar (RN-74); build que não inicia é recuperado por `recover.ts` (ADR-0004).
3. **Release que muda o `schemaVersion`: rollback por revert NÃO vale** (D-63, proposta). O app recusa banco de versão maior que o código (`NEWER_SCHEMA`, ARCH 8 e DATA_MODEL): depois que um aparelho migrou para v2, voltar o código para v1 o deixa sem abrir os dados (só recuperação ou apagar). A cópia de segurança não ajuda: D-50 (proposta) a apaga após migração verificada, e ela só cobre falha *durante* a migração. Procedimento "corrigir para a frente":
   1. Antes de publicar release com mudança de esquema, a pessoa **exporta** (RN-71) e confirma o arquivo.
   2. Se a versão for ruim, **não reverter o código**: abrir PR com a correção como nova versão (v3), mesmos portões, que continua lendo o esquema v2.
   3. Enquanto a correção não sai, quem já migrou segue na v2 instalada; não apagar dados nem tocar em "atualizar".
   4. Último recurso: importar a exportação anterior à migração em navegador limpo (perde o que foi feito depois dela).
   5. Tempo-alvo de recuperação: **hipótese sem medição** (alvo de trabalho: correção publicada no mesmo dia; depende de PR + build completo com E2E, duração ainda desconhecida). Medir no ensaio e registrar o valor real.
4. Dados: a cópia de segurança temporária e o despejo bruto cobrem bug **de migração** (falha no meio), não "migrou e a versão é ruim" (D-50 pendente; ver item 3).
5. **Rollback testado antes do primeiro deploy valendo:** o critério da Factory exige. O ensaio acontece no **deploy de ensaio** (seção abaixo): duas versões de teste, uma revertida, medindo o tempo do revert até o ar e incluindo o caso "revert após migração" (ou registrando a limitação, D-63). Ainda não executado.
6. Desfazer tudo: tirar o Pages do ar ou tornar o repositório privado (D-24); exige "sim" na hora.

## Deploy de ensaio (ação restrita própria; D-62, proposta)
Etapa **anterior** ao primeiro deploy valendo. Existe porque o ensaio de rollback, V1-V3, V8 e V9 só se fazem com o app publicado e com HTTPS acessível (hoje só em localhost, até o Pages existir).
| Campo | Definição |
|---|---|
| Alvo (proposta) | Origem real `joaorodriguesz/rotina-facil` no Pages: verifica a configuração que de fato vale (cabeçalhos, ambiente, minutos de Actions). Alternativa: repositório público descartável equivalente (outro nome e subcaminho: fidelidade menor, e mais uma criação restrita, custo R$ 0) |
| Conteúdo | O pacote real em duas ou mais versões marcadas como teste (nome/versão visível "ENSAIO"), **só dados fictícios**; nenhum dado, exportação ou frase real |
| Limites | Endereço **não divulgado**; janela curta definida na hora; retirado ao fim (desativar o Pages ou reverter) |
| Riscos | Origem pública e compartilhada (R13): o endereço pode ser descoberto; service worker e IndexedDB gravados na origem `joaorodriguesz.github.io` do aparelho; consumo de minutos de Actions (hipótese gratuita) |
| Mitigação | **Perfil/navegador separado** para o ensaio e **apagar os dados do site** ao fim, sem misturar com uso real (V3 e V8 usam uso real) |
| Aprovação | "Sim" próprio da pessoa no chat; registrar ação, alvo, aprovador, data, riscos aceitos e rollback (desativar o Pages) no PR ou relatório |
| Saída | Registro do ensaio de rollback (tempo do revert e caso pós-migração), V8, V9 (`Cache-Control` do `sw.js`, minutos, ambiente restrito, republicação de commit antigo) e, havendo iPhone (D-57), V1-V3, cada um com evidência |
O deploy valendo só pode ser pedido depois da saída registrada.

## Proteção do repositório e secrets (ações restritas)
A pessoa já autorizou configurar `joaorodriguesz/rotina-facil` (D-24), mas **cada execução pede confirmação na hora**, com ação, alvo, quem aprovou, riscos e rollback registrados. Descrição, sem executar:
| Ação | Propósito | Rollback |
|---|---|---|
| Criar o repositório público | D-24 | tornar privado ou apagar (apagar é destrutivo: "sim") |
| Proteger a `main`: PR obrigatório, check `build` obrigatório, sem force-push, sem apagar o ramo, **vale também para administradores** (SEC-22) | Sem isso o portão de D-30 é só convenção | remover a regra |
| Ambiente `github-pages` restrito à `main` | ARCH 13 (**hipótese**: aceita restrição pela interface) | remover restrição |
| **Ajustar permissões de Actions** do repositório: permissão padrão do token somente leitura; exigir ações fixadas por SHA (se a interface permitir, hipótese) | SEC-18..23, privilégio mínimo; `pages: write` e `id-token: write` só no job `deploy` | restaurar o padrão anterior |
| **Ajustar permissões do ambiente `github-pages`** (ramos permitidos, quem implanta) | Impede implantação a partir de outro ramo | remover restrição |
| **Ativar o GitHub Pages** (fonte "GitHub Actions") | É o ato que publica o app e expõe a origem compartilhada (R13). Primeira ocorrência no **deploy de ensaio** (D-62); de novo no deploy valendo, se tiver sido desativado | Desativar o Pages ou tornar o repositório privado ("sim" na hora) |
| Ligar secret scanning (grátis em repositório público, **Fato**; push protection **hipótese**) | SEC-25 | desligar |
| 2FA na conta | SEC-26: orientação, conferida pela pessoa; a Factory não toca na conta | — |
| Secrets e variáveis do repositório | **Nenhum**; o app não usa segredo por desenho (SEC-24). `deploy.json` lista `secrets: []` | — |
Antes do primeiro push: varredura local de segredos nos documentos existentes (SEC-25), com a escolha de D-51. Cada linha acima é uma ação separada, com confirmação na hora, mesmo dentro da autorização de D-24.

## Custos mensais estimados
| Item | Custo | Base |
|---|---|---|
| GitHub Pages, repositório público | R$ 0 | **Fato:** exige repositório público no plano Free (ARCH 13); uso pessoal e sem transações |
| GitHub Actions | R$ 0 | **Hipótese:** minutos gratuitos em repositório público, a verificar na construção |
| Dependabot, secret scanning | R$ 0 | Dependabot: hipótese; secret scanning: Fato para público |
| Domínio, VPS, monitoramento, backup em nuvem | R$ 0 (não contratados) | Domínio próprio só se D-46 mudar, com "sim" |
Total: **R$ 0**. Nenhum recurso com custo é criado sem aprovação. O preenchimento de `docs/planning/COST_ESTIMATION.md` fica com a Área de custos.

## Limites do Pages (Fato, Área 4, 2026-12-20, ARCH 13)
Site até 1 GB; banda 100 GB/mês (brando); 10 builds por hora (brando; não vale para workflow próprio); implantação expira em 10 min; uso proibido para negócio, comércio, SaaS comercial e transações sensíveis. O app (meta de 500 KB, D-31) fica muito abaixo. **Se o app passar a ter fins comerciais ou transações, o Pages deixa de ser permitido** (reavaliar com D-53).

## Observabilidade
- **Sem telemetria**, analytics, relatório de erro remoto nem cookies (SEC-30, D-08): não há painel, alertas nem log de servidor sob controle da pessoa.
- Diagnóstico **local**: "Meu uso" (contadores, resultado de `storage.persist()`, estados de falha) e "Reparar o app".
- Do lado da publicação: status do workflow e do deploy no GitHub (Actions e página de deployments); notificação de falha pelo e-mail da conta GitHub (**hipótese**, configuração da conta).
- Disponibilidade: depende do GitHub Pages (sem SLA contratado, **hipótese**); o app instalado funciona offline, então uma indisponibilidade do Pages só impede instalar e atualizar.
- SLO não definido: uso pessoal, sem meta de disponibilidade. Não inventamos número.

## Backup e recuperação de desastre
| Ativo | Proteção | Responsável |
|---|---|---|
| Código e documentação | Git (repositório remoto público + cópia local); histórico imutável com a `main` protegida | Automático |
| Dados da pessoa | **Exportação JSON feita pela pessoa** (RN-71), com lembrete a cada 2 semanas (RN-72, D-27); nada é enviado ao servidor | Pessoa |
| Migração ou importação | Cópia de segurança interna temporária e despejo bruto (ARCH 8; D-50 pendente) | App |
| Estado do GitHub (Pages, proteções) | Recriável a partir deste plano; não há segredo a restaurar | Pessoa + Factory, com "sim" |
Cenários:
- **Pages fora do ar:** o app instalado segue offline; esperar. Sem alternativa paralela (custo/complexidade).
- **Repositório apagado ou conta perdida:** recriar do clone local e reexecutar o primeiro deploy; os dados da pessoa não são afetados (estão no aparelho). Manter o clone local.
- **Build ruim publicado:** seção Rollback.
- **Aparelho perdido, dados limpos (ou iPhone, ~7 dias sem uso, D-27):** restaurar da última exportação; **RPO = idade da última exportação** (alvo: até 2 semanas, pelo lembrete). RTO local = tempo de importar. Metas **hipóteses**, não medidas.
- Teste de restauração (importar a exportação em navegador limpo) faz parte do E2E e do roteiro V1-V9 em aparelho (ARCH 19), ainda não executado.

## Checklist do primeiro deploy (exige "sim" próprio; nada marcado)
Três fases em ordem; a fase 3 só começa com a saída da fase 2 registrada. Bloqueadores B de `SECURITY_REQUIREMENTS.md` e `/saas-deploy check` limpos antes do pedido do deploy valendo.

**Fase 1: antes do primeiro push (repositório remoto)**
- [ ] Repositório público criado e conferido como público (ação restrita); sem dado real, segredo ou exportação real no histórico.
- [ ] Varredura local de segredos feita **antes do primeiro push** (SEC-25, D-51); secret scanning ligado.
- [ ] 2FA conferido pela pessoa (SEC-26).
- [ ] `main` protegida (PR, check `build`, sem force-push, inclusive administradores); permissões de Actions ajustadas; ambiente `github-pages` restrito à `main`.
- [ ] `ci.yml`, `pages.yml`, `dependabot.yml` e `.npmrc` revisados: SHAs, permissões mínimas, sem `pull_request_target`; versões, licenças e SHAs conferidos na hora; dependências só as aprovadas (D-42).

**Fase 2: deploy de ensaio (D-62; "sim" próprio, seção acima)**
- [ ] Estágio `development`, plano aprovado, tarefas Concluídas, testes passando no commit atual, árvore limpa (exigido por `/saas-deploy check`).
- [ ] Fixtures hostis, E2E de CSP, `check-sinks` e `check-icons` verdes (SEC-01..05, 08..11, 23).
- [ ] Pages ativado (ação restrita) e pacote de ensaio publicado em versões marcadas como teste, dados fictícios, perfil de navegador separado.
- [ ] Rollback ensaiado (duas versões, uma revertida; tempo do revert registrado; caso "revert após migração" ou limitação, D-63).
- [ ] V8 e V9 registrados (a saída de D-56 inclui V1, V2, V8 e V9); V1-V3 em iPhone se existir, senão limitação registrada (D-57); nenhuma afirmação sobre iPhone sem teste.
- [ ] Hipóteses verificadas ou aceitas por escrito: minutos de Actions, cabeçalhos do Pages, restrição do ambiente, reexecução de commit antigo (e `workflow_dispatch`), e-mail de falha do Actions.
- [ ] Dados do site apagados no aparelho; ensaio retirado do ar (Pages desativado ou revertido) ou mantido por decisão registrada.

**Fase 3: deploy valendo**
- [ ] Decisões D-46 (confirmada), D-51, D-52, D-53, D-56, D-57, D-62, D-63 resolvidas; D-48..D-50 e D-55 resolvidas ou aceitas como propostas.
- [ ] `deploy.json` com `configured: true` e `/saas-deploy check` sem pendências.
- [ ] Exportação da pessoa feita antes da publicação, se a release mudar o `schemaVersion` (D-63).
- [ ] "Sim" da pessoa, no chat, para o primeiro deploy, com riscos aceitos e plano de rollback registrados no PR ou relatório.

## Pendências e decisões
- **Pendentes de decisão da pessoa:** D-51 (varredura de segredos), D-53 (gatilho jurídico antes de divulgar), D-48..D-50 (tratadas como propostas). Novas decisões deste documento em `USER_DECISIONS.md`: D-54, D-55, D-62 (deploy de ensaio), D-63 (roll-forward após migração). Dependências vindas dos testes: D-56 (portões) e D-57 (aparelhos).
- **`deploy.json`:** `configured` permanece `false` até existir o script de build e a pessoa aprovar; `artifacts[].build` é proposta; a URL de produção é hipótese e depende do nome do repositório (`rotina-facil`): mudar o nome quebra `base: './'`, o `scope` do service worker, o manifesto e o healthcheck. Instalação (`npm ci --ignore-scripts`, `.npmrc`) é etapa do workflow, não do `build` listado. `configured` só vira `true` com o script de build **e** a saída da fase 2 do checklist; depois disso o `/saas-deploy check` ainda exige tarefas Concluídas, testes no commit atual e árvore limpa.
- Hipóteses abertas: minutos de Actions, Dependabot gratuito, restrição do ambiente à `main`, reexecução de commit antigo, cabeçalhos do Pages, SLA do Pages.

## Diagramas
Não foi criado diagrama novo: o fluxo de publicação é linear e está descrito acima; contexto e fluxo de dados em `docs/architecture/diagrams/context.drawio` e `data-flow.drawio`.
