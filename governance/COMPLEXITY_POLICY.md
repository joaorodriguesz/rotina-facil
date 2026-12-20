# Política de simplicidade e controle de complexidade

> Fonte: seção 31 do prompt mestre.

**Toda complexidade deve ser justificada por valor, risco ou necessidade.**

Antes de adicionar ferramenta, agente, skill, serviço, dependência ou tecnologia, responda
por escrito (no PR ou no ADR):

1. Qual problema resolve?
2. Qual benefício oferece?
3. Qual o custo?
4. Qual a complexidade adicional?
5. Existe alternativa mais simples?
6. Como será mantido?
7. Como será testado?
8. Qual o impacto na portabilidade?

## Padrões desta Factory
- **Monólito modular** como ponto de partida de todo micro-SaaS. Microservices e Kubernetes só com justificativa técnica, operacional e financeira registrada em ADR.
- **Um agente por departamento**, com os papéis como seções internas — não um arquivo por papel. Ver [ADR-0002](../documentation/decisions/ADR-0002-department-agents.md).
- **Zero dependências** nas ferramentas da própria Factory (apenas Node.js e Git). Ver [ADR-0001](../documentation/decisions/ADR-0001-node-for-factory-tooling.md).
- Ferramentas de segurança e qualidade são escolhidas por projeto, não instaladas em bloco.
- Testes proporcionais ao risco.
