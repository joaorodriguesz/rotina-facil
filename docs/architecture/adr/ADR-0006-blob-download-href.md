# ADR-0006: exceção no check-sinks para o download por URL `blob:`

## Contexto
A exportação (RF-19, T-058) precisa baixar o arquivo sem rede e com a CSP estrita. O caminho do navegador é um
`<a download>` com `href` igual a `URL.createObjectURL(blob)`. O `check-sinks` (SEC-01) reprova qualquer `href`
que não seja texto literal e pede ADR para mudar a regra.

## Decisão
Uma exceção única e literal: em `src/platform/file-io.ts`, o trecho `link.href = URL.createObjectURL(blob);`.
Outro arquivo, outra variável, outro atributo ou qualquer concatenação continuam reprovados
(`tests/unit/check-sinks-blob.test.mjs`).

## Consequências
`createObjectURL` só produz URL `blob:` desta origem, então o dado não vira `javascript:` nem endereço externo.
O tipo do `blob` é `application/json` e o link tem `download`: o conteúdo é salvo, não aberto como página.

## Alternativas descartadas
- `Object.assign(link, { href })`: passa pelo verificador por uma limitação dele; esconderia o uso.
- `showSaveFilePicker`: não existe em todos os navegadores de celular.

## Status
Proposto (pede revisão de security-privacy junto com a T-058).

## Adendo (T-067, 2026-12-23)
A mesma linha, sem mudança, passa a valer também em `src/pwa/recover.ts`. Esse arquivo é a recuperação do app que não
inicia e não pode importar nada (SEC-13), então não usa `file-io.ts`; o download do despejo bruto (SEC-35) repete o
trecho. O dado continua sendo só uma URL `blob:` desta origem. Pede revisão de security-privacy junto com a T-067.
