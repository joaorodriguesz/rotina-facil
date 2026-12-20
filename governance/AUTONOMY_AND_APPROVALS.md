# Autonomia operacional e aprovações

> Fonte: seção 22 do prompt mestre. Quando uma ação não estiver listada, use o nível
> `autonomy.default_level` de `local/config/factory-config.yaml` (padrão: **supervisionado**).
> Em caso de dúvida, suba um nível — nunca desça.

## Os três níveis

| Nível | Significado | Como agir |
|---|---|---|
| **Autônomo** | Atividade reversível, local, sem custo e já autorizada | Executar, registrar e reportar com evidência |
| **Supervisionado** | Mudança relevante, mas reversível | Preparar a mudança e apresentá-la para revisão antes de integrar |
| **Restrito** | Custo, irreversibilidade, segurança ou produção | Pedir aprovação explícita **antes** de executar; registrar quem aprovou |

## Classificação das ações

### Autônomo
- Ler arquivos, código, documentação, Issues e histórico Git.
- Pesquisar documentação oficial e fontes públicas.
- Executar `scripts/environment-check`, `scripts/health-check` e os acceptance tests.
- Criar ou atualizar documentos de análise e relatórios em `local/reports/`.
- Criar ideias em `sandbox/ideas/` (Idea Lab).
- Criar branches locais e commits em branch de trabalho, quando a tarefa autorizar.

### Supervisionado
- Alterar agentes, skills, comandos, workflows, governança ou templates da Factory (via processo de evolução).
- Abrir Pull Requests.
- Criar o repositório local de um SaaS (`/saas-create`): nasce só com documentação; código só depois do Readiness Gate e do plano aprovados por uma pessoa (ADR-0004 da Factory).
- Adicionar dependências a um projeto.
- Alterar CI/CD de staging.

### Restrito (aprovação explícita obrigatória)
- Qualquer ação que gere **custo** ou contrate serviço.
- Criar repositórios **remotos**, alterar visibilidade, branch protection ou secrets do GitHub.
- Instalar ou atualizar ferramentas globais na máquina.
- Destruir servidores, bancos, volumes ou dados; migrations destrutivas.
- DNS crítico, firewall disruptivo, revogação de acessos, desativação de controles de segurança.
- Primeiro deploy em produção e qualquer mudança com risco de indisponibilidade relevante.
- Mesclar PRs que exigem aprovação humana.
- Habilitar produção de pagamentos ou executar transações reais.
- Publicar release estável da Factory ou de um SaaS.
- Apps mobile (ADR-0007):
  - criar contas de desenvolvedor nas lojas ou pagar programas;
  - gerar, importar ou rotacionar chaves e certificados de assinatura;
  - contratar serviço de build ou de testes pago;
  - enviar build para revisão das lojas;
  - publicar, promover para produção ou mudar a porcentagem de publicação gradual.

## Registro de aprovação
Toda aprovação restrita deve registrar: ação, alvo, quem aprovou, data, riscos aceitos e
plano de rollback — no PR, na Issue ou no relatório da atividade.

## Credenciais
- Solicitar somente o necessário, apenas quando a integração for de fato usada.
- Preferir menor privilégio e fluxos de login oficiais (`gh auth login`) a tokens em arquivo.
- Nunca imprimir tokens completos; nunca gravar secrets em arquivos versionados.
