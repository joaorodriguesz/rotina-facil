# T-084: revisão de segurança e privacidade

Data: 2026-12-24. Revisor: security-privacy. Escopo: `git diff main...HEAD` (commit `c28805f`). Revisão por leitura; nenhum teste foi executado. Não é parecer jurídico.

## O que foi conferido

- **Texto frente ao código:** em `src` não há envio de dados da rotina (os `fetch` só buscam arquivos do próprio app) nem uso de voz. Compartilhar e copiar saem de `src/platform/file-io.ts`, pela tela de exportar. A afirmação sobre o GitHub e o IP e a de falta de cifra conferem.
- **SEC-33 e D-52:** presentes o que fica no aparelho, o IP no GitHub, dados e arquivos sem cifra, o texto possivelmente sensível e a nota "pessoal e experimental". Os avisos das telas de exportar e de recuperação existem (`exchange.plainText` e o texto de recuperação). A voz ficou de fora, coerente com D-81. D-52 está confirmada.
- **Linguagem:** frases curtas, com "cifrados" e "endereço IP" explicados. Adequada para pessoa leiga.
- **Font Awesome:** o nome, a licença (CC BY 4.0) e o endereço da licença aparecem em "Mais"; o copyright está em `ATTRIBUTION` e no código-fonte. O crédito é adequado.

## Graves

Nenhum.

## Menores

- **M1.** `about.local` é absoluto ("fica só neste aparelho"). A pessoa pode tirar os dados dali ao exportar, compartilhar ou copiar. Sugestão: "... fica só neste aparelho, a não ser que você exporte, compartilhe ou copie."
- **M2.** `about.files` não cita o arquivo **compartilhado** (botão de compartilhar, SEC-35). Sugestão: "O arquivo exportado ou compartilhado, o texto copiado e ...".
- **M3.** `about.install` afirma instalação e uso sem internet no iPhone, sem registro de teste em aparelho (D-57: não há iPhone). Sugestão: registrar como não verificado no iPhone ou suavizar o texto. Vale acrescentar que o primeiro acesso precisa de internet.
- **M4.** O crédito não traz o endereço da origem (`fontawesome.com`). A CC BY 4.0 pede o link do material quando for razoável. Sugestão: "Ícones: Font Awesome Free (fontawesome.com), CC BY 4.0". Licença: https://creativecommons.org/licenses/by/4.0/ (endereço registrado em `ATTRIBUTION`; página não reaberta nesta revisão).
- **M5.** Anterior a T-084: `ATTRIBUTION` diz que o crédito aparece também nas Boas-vindas (01), mas `more.iconCredit` só é usado em "Mais". Corrigir a frase.
- **M6.** SEC-33, D-52 e a avaliação LGPD (linhas sobre "Pendente (D-52)" e texto "ainda não escrito") seguem citando voz e pendência. Atualizar esses documentos (responsável: security-privacy).

## Fora do escopo, mas com efeito no piloto

D-53 (confirmada) manda parar e revisar a LGPD com advogado **antes de divulgar o app a outras pessoas**. O convite para o piloto (T-101) aciona esse gatilho. A pessoa precisa fazer a revisão ou mudar a decisão de forma registrada antes de enviar convites. O texto "App pessoal" também deve ser revisto nesse momento.

## Resolução

| Item | Situação | Como foi resolvido |
|---|---|---|
| M1 | Aberto | |
| M2 | Aberto | |
| M3 | Aberto | |
| M4 | Aberto | |
| M5 | Aberto | |
| M6 | Aberto | |

Veredito: aprovado
