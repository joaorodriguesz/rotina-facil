# ADR-0003 — Hospedagem, CI/CD, cadeia de suprimentos e origem compartilhada

- **Status:** Proposto (aguarda gate; **D-46 pendente** sobre o risco residual)
- **Data:** 2026-12-20 (separado do ADR-0001, M10)
- **Departamento:** `software-architecture`
- Detalhes: ARCHITECTURE seções 13 e 16.

## Contexto
Hospedagem estática gratuita com HTTPS (SW, instalação e voz exigem contexto seguro). D-07 e D-24 autorizam repositório público `joaorodriguesz/rotina-facil` e GitHub Pages; D-30 autoriza mesclar PR sem revisão da pessoa após testes e revisão por outro agente. Isso torna o **portão automático** a única barreira antes da produção.

## Decisão
1. **GitHub Pages por GitHub Actions**, se as condições de D-07 se confirmarem; senão, execução local.
2. **`pages.yml` com portão:** o job `build` repete todos os testes (inclusive E2E) sobre o pacote a publicar; o job `deploy` depende dele. Permissões: `contents: read` no topo; `pages: write` e `id-token: write` (mínimo exigido pelo deploy, **Fato** GitHub Docs 2026-12-20) **só** no job de deploy; ambiente `github-pages` restrito à `main`.
3. **Ações fixadas por SHA** de commit (do repositório da ação, não de fork), versão em comentário (**Fato**, GitHub Docs: recomendação oficial). `npm ci --ignore-scripts` e `.npmrc` com `ignore-scripts=true`. `npm audit --omit=dev --audit-level=high` bloqueante; Dependabot para `npm` e `github-actions`.
4. **Sem `pull_request_target`** nem código de PR externo com token de escrita; `ci.yml` com token somente leitura; Playwright com versão fixa, em job sem segredos.
5. **Proteção da `main`** (PR obrigatório, check `build` verde, sem force-push), secret scanning (de graça em repositório público, **Fato**; push protection = hipótese) e 2FA na conta: **ações restritas**, só com o "sim" na hora.
6. **Reversão:** reverter o commit e republicar; `recover.ts` no app recupera build que não inicia (ADR-0004).
7. **Origem compartilhada `joaorodriguesz.github.io` (R13):** mitigar com regra de não hospedar outro conteúdo, prefixo `rf-` em tudo, não confiar em dados lidos e não destrutividade das mensagens entre abas. **Risco residual não eliminável sem origem própria; aceite pendente (D-46).** Saída: domínio próprio (custo e "sim").
8. **Privacidade (LGPD):** **Fato** (Planalto, 2026-12-20): art. 4º, I, exclui o tratamento por pessoa natural para fins exclusivamente particulares e não econômicos. **Hipótese:** cobre o uso atual. Reavaliar se outras pessoas passarem a usar o app público ou se surgir qualquer coleta. Não é parecer jurídico.

## As 8 perguntas
1. **Problema:** servir HTTPS gratuito e testar a cada mudança sem permitir que um build ruim vá ao ar. 2. **Benefício:** R$ 0, deploy automático com portão. 3. **Custo:** R$ 0 (**hipótese** para minutos de Actions em repositório público). 4. **Complexidade adicional:** dois workflows e configurações restritas do repositório. 5. **Alternativa mais simples:** só `localhost` (não instala em celular); Netlify, Cloudflare Pages etc. (contas e termos novos, sem ganho). 6. **Manutenção:** SHAs de ações atualizados pelo Dependabot. 7. **Testes:** o próprio pipeline; verificação no primeiro deploy (D-30). 8. **Portabilidade:** estático, migrável; o repositório precisa ser público no plano Free (**Fato**).

## Consequências
Positivas: portão antes da produção; permissões mínimas; reversão simples. Negativas: origem compartilhada (R13) sem solução completa; dependência de configurações restritas feitas pela pessoa; Pages sem cabeçalhos de segurança (R4, hipótese).

## Alternativas descartadas
- Deploy direto no push sem testes (a versão anterior): sem portão contra D-30.
- Domínio próprio já no início: custo e conta novos; fica como saída se D-46 não for aceito.
