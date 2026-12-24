# T-101: revisão de segurança e privacidade

Data: 2026-12-24. Revisor: security-privacy. Escopo: `git diff main...HEAD` (commit `10be490`). Revisão por leitura; nenhum teste nem build foi executado. Não é parecer jurídico.

## O que foi conferido

- **Exceção no `check-bundle`:** é estreita. A comparação é pela cadeia inteira; outro caminho, host, `http` ou parâmetro (`?x=1`) continua reprovado, e `<script src>` com o endereço ainda cai em `script-outra-origem`. O código novo não carrega recurso algum (SEC-04 mantido). Ver M1.
- **Dados da pessoa:** o título, o texto e o endereço são constantes de `pt-BR.ts`. A tela e `src/app/invite.ts` não leem o armazenamento. Nenhum parâmetro de rastreio no link, nenhum serviço externo chamado pelo app, nenhuma imagem.
- **Só ao toque:** `navigator.share` e a cópia são alcançados apenas pelo `onClick` de "Enviar convite". Cancelar não copia; o segundo toque é ignorado enquanto a folha está aberta.
- **Texto do convite:** diz que o app está em teste (piloto) e não promete avisos, sincronização nem segurança. Ver M2.

## Graves

Nenhum no código.

## Condição para divulgar (não é defeito do código)

**D-53 (confirmada) continua como está:** antes de divulgar o app a outras pessoas, parar e revisar a LGPD com advogado; até lá, uso só pela própria pessoa (R-08; `LGPD_COMPLIANCE_ASSESSMENT.md`, gatilho (a)). O convite para o piloto é essa divulgação. O pedido da tarefa não registra mudança da D-53.

Antes de João enviar o primeiro convite (de preferência antes da mesclagem, que leva o botão ao site público), ele precisa escolher e registrar em `USER_DECISIONS.md`: (a) fazer a revisão com profissional habilitado; ou (b) alterar a D-53, com o risco aceito (R-08), responsável, data e prazo para revisar. A aprovação deste código não substitui essa decisão.

Junto com ela: atualizar a avaliação LGPD (pessoas convidadas passam a usar o app; retorno do piloto recebido por João é dado pessoal, com finalidade e prazo) e o texto "App pessoal" de "Sobre e privacidade".

## Menores

- **M1.** A exceção vale para todo tipo de arquivo (HTML, CSS, manifest), e não só para o texto no JS. Sugestão: aplicar apenas quando `name` terminar em `.js`.
- **M2.** "Os dados ficam só no aparelho de cada um" é absoluto: a pessoa pode exportar, compartilhar ou copiar (mesmo ponto do M1 da T-084). Sugestão: "O que você cadastra fica no seu aparelho; o app não envia para nenhum servidor."

## Resolução

| Item | Situação | Como foi resolvido |
|---|---|---|
| D-53 (condição para divulgar) | Aberto, decisão de João | |
| M1 | Aberto | |
| M2 | Aberto | |

Veredito: aprovado
