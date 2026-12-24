# Termos de uso e privacidade: minuta (T-102)

> **Estado: minuta preliminar. Primeira análise, sem parecer jurídico (D-86).**
> Objetivo: texto da tela de aceite do piloto. Jurisdição considerada: Brasil.
> Partes: quem usa o app e o responsável exibido na tela ("RotinaFácil Corp", informado por João).
> Base: textos `about.*` em `src/ui/i18n/pt-BR.ts`, `docs/security/LGPD_COMPLIANCE_ASSESSMENT.md`, D-53, D-86 e T-102.
> Data: 2026-12-24.

## Texto da tela

**Termos de uso e privacidade**

- O RotinaFácil é um app pessoal, gratuito e ainda em teste. Pode falhar, mudar ou sair do ar.
- Não há garantia de que funcione sempre nem de que seus dados sejam preservados. Exporte uma cópia de vez em quando.
- Não dependa só dele para compromissos importantes: os lembretes só aparecem com o app aberto.
- Não há conta. O que você cadastra fica neste aparelho; o app não envia sua rotina para nenhum servidor.
- O app é publicado pelo GitHub, que pode ver o seu endereço IP (o número da sua conexão).
- Os dados no app, os arquivos exportados e os textos copiados não são cifrados: quem tiver acesso pode ler.
- O que você escreve pode ser sensível, como saúde ou religião. Anote só o necessário.
- Menores de idade: usem com a ajuda de um responsável.
- No iPhone, sem instalar o app, o Safari pode apagar os dados depois de um tempo sem uso.
- Para apagar: Mais, Exportar e importar, Apagar todos os meus dados. Isso não apaga arquivos baixados, cópias na nuvem nem o que você compartilhou ou copiou.
- Sem aceitar, não dá para usar o app. Nada é apagado e você ainda pode exportar.
- Responsável: RotinaFácil Corp. Contato: rotinafacil@gmail.com

Criado por RotinaFácil Corp

**[Aceito os termos]**

## Antes de publicar

- O último tópico, o caminho "Exportar meus dados" sem aceitar e a releitura em Mais > Sobre foram implementados na T-102 e cobertos por `tests/e2e/terms.spec.ts`. O texto está em `terms.*` (`src/ui/i18n/pt-BR.ts`), versão 1 (`src/app/terms.ts`).
- Conferir no app publicado o caminho de apagar e a frase sobre os lembretes.
- O ditado por voz não é citado: não encontrei reconhecimento de voz em `src`. Se entrar, o texto muda, porque o áudio pode sair do aparelho.
- Qualquer mudança no texto deve gerar nova versão do aceite. O aparelho guarda a versão e a data e hora do aceite.
- Responsável "RotinaFácil Corp" e contato informados por João em 2026-12-24. Não há outro canal.
- Não há empresa registrada com o nome "RotinaFácil Corp" citada nos documentos: o nome pode sugerir uma pessoa jurídica que não existe, e a tela deixa de identificar uma pessoa responsável. Ponto para João revisar.
- A frase sobre menores não fixa idade mínima: ponto para João revisar.

## Promessas e testes

| Promessa | Teste |
|---|---|
| Nada vai a terceiros | `tests/e2e/terms.spec.ts` ("nenhum pedido a outra origem") |
| Exportar funciona sem aceitar, sem apagar | `tests/e2e/terms.spec.ts` ("quem já usa vê os termos uma vez") |
| Apagar existe no caminho citado | `tests/e2e/terms.spec.ts` (mesmo teste da primeira linha) e `tests/e2e/erase.spec.ts` |
| Lembretes só com o app aberto | `tests/unit/terms.test.ts` (sem push nem agendamento no código; avisos do sistema opcionais só com o app aberto, T-080) e `tests/e2e/reminders.spec.ts` |

## O que o aceite NÃO resolve

- **Não decide se a LGPD se aplica.** A hipótese do art. 4º, I (uso particular e não econômico) fica mais frágil com o convite a outras pessoas. O risco R-08 foi aceito por João (D-86), o que não o elimina.
- **Não afasta responsabilidade.** "Sem garantia" é um aviso honesto, não uma proteção assegurada. Se houver relação de consumo, o art. 51, I, do CDC torna nulas cláusulas que excluam ou atenuem a responsabilidade do fornecedor por vícios.
- **Não é consentimento específico da LGPD.** Um botão único mistura aceite dos termos e ciência da privacidade. Se algum tratamento depender de consentimento, ele precisa ser destacado e ter finalidade determinada (art. 8º, §§ 1º e 4º). O aviso de voz, se existir, continua separado.
- **Não é prova forte de aceite.** A versão e a data ficam só no aparelho: o autor não tem registro de quem aceitou nem quando, e apagar os dados apaga o aceite.
- **Não resolve a situação de menores de idade.** Há só o aviso para usar com um responsável, sem idade mínima nem verificação.

## Precisa de advogado (primeira análise)

| Ponto | Risco | Quando |
|---|---|---|
| Aplicação da LGPD a um app público com convidados, e o papel do autor | ALTO (R-08; aceito por João em D-86) | Recomendado antes do convite |
| Relação de consumo em app gratuito e validade do aviso de "sem garantia". O CDC (art. 3º, § 2º) define serviço como atividade "mediante remuneração"; o alcance disso para app gratuito não foi analisado | MÉDIO | Antes de ampliar o público |
| Convidados menores de idade | NÃO AVALIADO | Antes de convidar menores |
| Licença do código e do nome (não encontrei arquivo de licença na raiz do repositório) | NÃO AVALIADO | Antes de ampliar o público |
| Backend, sincronização, telemetria ou cobrança | Revisão obrigatória (D-53) | Antes de implementar |

Responsável sugerido: João. Evidência para encerrar: parecer ou orientação registrada de advogado, e o texto revisto.

Não analisados: Marco Civil, orientações da ANPD, termos e política de privacidade do GitHub e leis de outros países.

## Fontes (consultadas em 2026-12-24)

- [Lei 13.709/2018 (LGPD)](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), arts. 4º, I, e 8º.
- [Lei 8.078/1990 (CDC), texto compilado](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm), arts. 3º, § 2º, e 51, I.

A leitura foi feita por ferramenta de extração da página do Planalto, com trechos parciais. O advogado deve conferir o texto integral e a vigência.
