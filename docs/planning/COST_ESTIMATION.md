# Estimativa de custos — RotinaFácil

> Departamentos: `sre-operations` e `business-product` · Criado em 2026-12-20 · Atualizado em 2026-12-20 · Status: proposta
> Só documentação: nada foi contratado, criado ou executado. Valores factuais trazem fonte e data de consulta (2026-12-20); o resto é **hipótese** e está marcado.
> Moeda: R$. Fonte de infraestrutura e limites: `docs/infrastructure/INFRASTRUCTURE_PLAN.md` e `docs/architecture/ARCHITECTURE.md` (seção 13).
> Rótulos da coluna "Tipo" (padrão dos três documentos da Área 8): **Fato** = conferido em fonte primária na data indicada; **Hipótese** = não conferido, herdado ou estimado; **Desconhecido** = sem base para estimar. Decisões entram como "Fato (decisão D-xx: confirmada)" ou "Hipótese (decisão D-xx pendente)".

## Resumo
App estático (PWA) sem backend, sem IA paga, sem domínio próprio e sem observabilidade paga. **Custo mensal e único do app: R$ 0** no cenário base (D-02, D-04, D-05, D-07, D-24, D-54). O repositório remoto público `joaorodriguesz/rotina-facil` **já existe** (D-24, criado e com a documentação enviada) a custo R$ 0. Qualquer gasto novo exige "sim" da pessoa (ação restrita) e nova revisão deste documento.

## Fatos / Hipóteses / Desconhecido
| Classe | Itens |
|---|---|
| Fato (consultado em 2026-12-20, docs.github.com) | Limites do GitHub Pages (1 GB, 100 GB/mês brando, 10 builds/h brando que não vale para workflow próprio, 10 min de implantação); proibição de uso comercial; Actions grátis em repositório público e para o Pages; repositórios públicos ilimitados no Free. Fato do projeto: o repositório remoto público existe (D-24) |
| Hipótese | Preço do domínio `.br` (R$ 40/ano: só fontes secundárias; a página oficial do Registro.br veio vazia na consulta de 2026-12-20); secret scanning e HTTPS (herdados de ARCH 13, não reconsultados); gratuidade do Dependabot; licenças das ferramentas; aparelhos que a pessoa já tem (D-57); orçamento de 500 KB (D-31); efeito exato do estouro de artefatos do Actions; teto de R$ 0 e tempo não monetizado (D-58, D-59 pendentes) |
| Desconhecido | Custo de backend, API de IA, advogado, aparelhos, outra hospedagem estática caso o Pages não sirva (R-01); banda real de uso; quais aparelhos existem (D-57) |

Decisões pendentes que tocam custo: D-48..D-63 estão `pendente` em `USER_DECISIONS.md`; as de custo são D-57 (aparelhos), D-58 (teto R$ 0) e D-59 (tempo). D-62 (deploy de ensaio) e D-63 (rollback e `schemaVersion`) não geram custo: usam o mesmo Pages e o mesmo repositório (D-62, origem real) ou, na alternativa, um segundo repositório público também gratuito.

## Itens de custo

| Item | Fornecedor | Custo mensal | Custo único | Fonte e data | Tipo |
|---|---|---|---|---|---|
| Hospedagem (GitHub Pages, repositório público, plano Free) | GitHub | R$ 0 | R$ 0 | GitHub Docs, "GitHub Pages limits" e "Plans" (docs.github.com), 2026-12-20; exige repositório público no plano Free (ARCH 13). Se o Pages de fato atende a esta conta é teste real (R-01, marco de viabilidade em F0) | Fato (limites); Hipótese (que sirva a esta conta) |
| CI/CD (GitHub Actions, runners padrão) | GitHub | R$ 0 | R$ 0 | GitHub Docs, "About billing for GitHub Actions", 2026-12-20: runners padrão são gratuitos em repositórios públicos e para o GitHub Pages | Fato |
| Repositório público, issues, PRs (`joaorodriguesz/rotina-facil`, já criado, D-24) | GitHub | R$ 0 | R$ 0 | GitHub Docs, "GitHub's plans", 2026-12-20: repositórios públicos ilimitados no Free; D-24 confirmada e repositório existente | Fato |
| Secret scanning em repositório público | GitHub | R$ 0 | R$ 0 | ARCH 13 / INFRASTRUCTURE_PLAN (Área 4, 2026-12-20); não reconsultado | Hipótese (herdada; reconsultar antes de ligar) |
| Dependabot | GitHub | R$ 0 | R$ 0 | Não verificado; R-11 o lista como mitigação **dependente desta hipótese** | Hipótese |
| HTTPS (certificado) | GitHub Pages | R$ 0 | R$ 0 | ARCH 13 (Área 4, 2026-12-20); não reconsultado | Hipótese (herdada) |
| Domínio próprio | — | R$ 0 (não contratado) | R$ 0 | D-46, D-54: usa `joaorodriguesz.github.io/rotina-facil/` | Fato (decisão D-46 e D-54; ver status em USER_DECISIONS) |
| Voz | Navegador (Web Speech API) | R$ 0 | R$ 0 | D-06, D-43: sem API paga nem chave; pode usar serviço do fabricante do navegador, fora do controle do app | Fato (decisão); custo do fabricante: Desconhecido |
| Interpretação de texto (IA) | Local, por regras | R$ 0 | R$ 0 | D-04: sem API de IA, sem chave | Fato (decisão D-04) |
| Ferramentas de desenvolvimento (Preact, TypeScript, Vite, Vitest, Playwright, axe-core, fake-indexeddb) | Código aberto | R$ 0 | R$ 0 | D-42; licenças e versões serão conferidas na hora de adicionar (nada instalado ainda) | Hipótese |
| Ícones (Font Awesome Free 6.7.2, CC BY 4.0) | Font Awesome | R$ 0 | R$ 0 | D-40; exige atribuição no app | Fato (decisão D-40); licença não reconsultada: Hipótese |
| Monitoramento, logs, alertas, rastreamento de erros | — | R$ 0 (não contratados) | R$ 0 | INFRASTRUCTURE_PLAN, Observabilidade: sem telemetria (SEC-30) | Fato (decisão de projeto) |
| Backup em nuvem | — | R$ 0 (não contratado) | R$ 0 | Backup = exportação JSON feita pela pessoa (RN-71); perda fora do iPhone: R-19 | Fato (decisão de projeto) |
| Deploy de ensaio (D-62) | GitHub | R$ 0 | R$ 0 | D-62 pendente; usa o mesmo Pages e o mesmo repositório (alternativa: segundo repositório público, também R$ 0 pela mesma fonte do plano Free) | Hipótese (D-62 pendente) |
| Aparelhos para testes V1-V9 | Já pertencentes à pessoa | R$ 0 | R$ 0 | D-57 pendente: depende de quais aparelhos a pessoa tem | Hipótese |
| Computador e internet de desenvolvimento | Pessoa | Não estimado | Não estimado | Já existentes; fora do escopo do produto | Desconhecido |
| Tempo da pessoa e dos agentes | Pessoa | Não monetizado | — | Custo de oportunidade, sem valor em R$ (D-59 pendente); ver R-21 (esforço e abandono) | Hipótese (D-59 pendente) |
| **Total** | | **R$ 0** | **R$ 0** | | |

**Tributos:** não há receita (D-02), nota fiscal nem cobrança; regime tributário e alíquota **não se aplicam** no cenário base. Se um dia houver cobrança, parar e consultar contador e advogado (D-53); o app deixaria de poder usar o GitHub Pages (ver Limites).

## Cenários

| Cenário | Descrição | Custo mensal | Custo único | Base |
|---|---|---|---|---|
| Base (atual) | Pages, Actions, ferramentas livres, uso só da pessoa | R$ 0 | R$ 0 | Tabela acima |
| Domínio próprio (gatilho: D-46 mudar) | Registrar domínio `.br`; o Pages continua gratuito | ~R$ 0 mensal | **Hipótese:** ~R$ 40,00 por ano (renovação anual) | **Não confirmado em fonte primária**: a página oficial de preços do Registro.br não carregou na consulta de 2026-12-20; só blogs de hospedagem repetem "R$ 40/ano" (revendedores variam). Antes de decidir: abrir a página oficial e registrar URL e texto. `.com.br` exige CPF/CNPJ e o Registro.br expõe dados do titular (hipótese de privacidade para D-52/D-53, a verificar). DNS e HTTPS no Pages: hipótese. Exige "sim" |
| Outra hospedagem estática (gatilho: R-01, Pages não serve) | Fallback se o Pages falhar | **Não estimado** | **Não estimado** | Sem fornecedor escolhido nem plano consultado; sem Pages o app fica só local (R$ 0, sem offline fora de `localhost`). Inventar valor seria especulação | Desconhecido |
| Backend ou sincronização (gatilho: login, vários aparelhos) | Servidor, banco, backup, observabilidade | **Não estimado** | **Não estimado** | Sem arquitetura nem escolha de fornecedor; exigiria nova arquitetura, nova LGPD (D-53) e nova decisão. Inventar valor seria especulação |
| API de IA em nuvem (gatilho: D-04 mudar) | Chamadas pagas por uso e chave guardada em servidor | **Não estimado** | **Não estimado** | Depende de provedor, modelo e volume, que não existem; exige backend para guardar a chave (hipótese) |
| Advogado (gatilho D-53) | Parecer sobre LGPD antes de divulgar, ter backend ou cobrar | Não aplicável | **Não estimado** | Honorários variam; sem fonte consultada |
| Aparelhos para V1-V9 (gatilho D-57) | Comprar ou emprestar Android de entrada ou iPhone se a pessoa não tiver | R$ 0 | **Não estimado** | Preço de aparelho não consultado; emprestar é a alternativa de custo zero |
| Divulgação a outras pessoas | Mais acessos ao Pages | R$ 0 enquanto dentro dos limites | R$ 0 | Limites abaixo; antes de divulgar vale D-53 |

## Limites do plano gratuito e o que acontece ao estourar

| Limite | Valor | O que acontece ao estourar | Fonte e data |
|---|---|---|---|
| Tamanho do site publicado | 1 GB | Pode não ser servido; GitHub pode enviar e-mail sugerindo reduzir | GitHub Docs, "GitHub Pages limits", 2026-12-20 |
| Banda | 100 GB/mês (limite brando) | Mesma consequência; possível limitação de taxa (resposta HTTP 429) | idem |
| Builds do Pages | 10 por hora (brando); **não vale** para workflow próprio com Actions | Não afeta o plano de usar Actions | idem |
| Tempo de implantação | 10 min | Implantação expira; republicar | idem |
| Uso comercial | Pages não é permitido para negócio, comércio, SaaS comercial ou transações sensíveis | Risco de violar os termos; reavaliar hospedagem se o app virar comercial | idem |
| Armazenamento de artefatos do Actions (500 MB no Free, conforme tabela de cobrança consultada) | Aparece na tabela de cobrança para o plano Free | Em repositório público o consumo de runners é grátis; efeito exato do estouro de artefatos **não verificado** | GitHub Docs, billing do Actions, 2026-12-20 |

Folga: o app tem meta de 500 KB no primeiro carregamento (D-31, hipótese não medida), contra 1 GB do site. Com uso só da pessoa, a banda não é um risco realista; **não há medição**, é hipótese. Os limites do Pages mudam: reconferir antes do primeiro deploy.

## Custos de operação

| Atividade | Custo | Observação |
|---|---|---|
| Observabilidade | R$ 0 | Sem telemetria; diagnóstico local em "Meu uso"; status de workflow e deploy no GitHub |
| Alertas | R$ 0 | E-mail de falha do GitHub (hipótese, depende da conta); sem plantão |
| Backup e restauração | R$ 0 | Exportação JSON pela pessoa a cada 2 semanas (RN-72); teste de restauração no E2E e em aparelho, ainda não executado |
| Suporte e incidentes | Tempo da pessoa | Sem SLO nem equipe; uso pessoal |
| Manutenção de dependências | Tempo da pessoa | Dependabot e revisão de PRs (hipótese quanto à gratuidade do Dependabot) |
| Rollback | Tempo da pessoa | Por revert; ensaio no deploy de ensaio (D-55, D-62). Não vale em release que muda o `schemaVersion` (D-63): exportar antes e corrigir para a frente |

Sem painel nem alerta pago: nenhum custo de operação em R$ no cenário base.

## Total estimado e cenário de crescimento
- **Base: R$ 0 por mês e R$ 0 único.** Crescimento de uso (de uma pessoa para poucas) não muda o custo enquanto o app continuar estático e dentro dos limites do Pages; divulgar exige D-53 antes.
- **Gatilhos que gerariam custo, todos sob "sim" da pessoa:** domínio próprio (~R$ 40 por ano, **hipótese**, ver cenário), backend ou sincronização (não estimado), API de IA em nuvem (não estimada), advogado (não estimado), aparelho para teste (não estimado).
- **Alerta de teto:** qualquer proposta que traga gasto recorrente deve vir com estimativa e fonte antes de ser aprovada (D-58).

## Ponto de equilíbrio (com a precificação do Product Brief)
Não se aplica: o produto é gratuito e pessoal (D-02), sem receita. Não há margem nem ponto de equilíbrio a calcular. Se houver monetização um dia, refazer esta seção com tributos, custos de backend e parecer jurídico.
