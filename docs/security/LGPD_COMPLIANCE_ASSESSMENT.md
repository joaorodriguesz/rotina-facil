# Avaliação técnica de LGPD — RotinaFácil

> Departamento: `security-privacy` · Área 6 · 2026-12-20
> Avaliação técnica. **Não substitui parecer jurídico.** Pontos complexos vão para revisão de um advogado.
> Rótulos: **Fato** = conferido hoje em fonte oficial (seção 9); **Hipótese** = interpretação ou conhecimento geral não conferido. Consolida `docs/architecture/ARCHITECTURE.md` seção 16 e `AREA4_REVIEW_security-privacy.md` M5; não os duplica.
> Restrições (confirmadas): D-01, D-02 (sem monetização), D-05 (dados só no aparelho), D-06, D-10, D-24 (repositório público), D-32 (apagar tudo), D-43 (voz local primeiro).

## 1. Enquadramento: a LGPD se aplica?

- **Fato (Planalto, Lei 13.709/2018, consultada em 2026-12-20):** o art. 4º, I, diz que a Lei não se aplica ao tratamento de dados pessoais "realizado por pessoa natural para fins exclusivamente particulares e não econômicos". O art. 5º, I, define dado pessoal como informação relacionada a pessoa natural identificada ou identificável.
- **Hipótese (não é parecer jurídico):** o uso atual se enquadra no art. 4º, I, porque (a) o produto é a agenda pessoal do próprio autor, (b) não há monetização, conta, anúncio nem cobrança (D-02), (c) nenhum dado chega ao autor (sem backend, sem telemetria, D-05) e (d) as saídas de dados do aparelho (voz pelo serviço do navegador, IP no GitHub, arquivo exportado, compartilhar, texto copiado, notificações; seção 2) são iniciadas pela própria pessoa ou pelo provedor de hospedagem e **nenhuma chega ao autor**. **Compromisso, não controle (M12):** o app é público de fato (D-24, Pages sem restrição de acesso); "uso só pela própria pessoa" (D-53) depende de convenção, e a nota "app pessoal e experimental" (D-52, pendente) é a única medida de reforço. A hipótese do art. 4º, I, é, por isso, mais frágil do que parece. Enquanto essa hipótese valer, o autor **não é "controlador"** de dados de terceiros, e as obrigações da Lei (bases legais do art. 7º, encarregado, RIPD, comunicação de incidente) não incidem.
- **Ressalvas que um advogado deve avaliar** (não conclusivas): (1) o repositório e o app são **públicos** (D-24); a Lei trata de "fins exclusivamente particulares", e disponibilizar o app a qualquer pessoa pode ser lido como saída do uso exclusivamente particular, mesmo sem cobrar ou coletar; (2) a ANPD não foi consultada nesta etapa, e nenhuma orientação dela sobre aplicativos que só processam localmente foi lida; (3) o art. 4º, I, não afasta deveres de segurança ou de outras leis (por exemplo, o Marco Civil e o CDC, **não analisados** aqui, pois não há provedor de aplicação nem relação de consumo no uso pessoal; Hipótese).
- **Postura adotada (privacidade por padrão, independente da aplicabilidade):** cumprir tecnicamente o que a LGPD exigiria de um controlador mesmo sem a obrigação, porque o custo é baixo e o desenho já sem coleta o permite: apagar, exportar, sem coleta, aviso da voz (SEC-30 a 33).

## 2. Mapa de dados pessoais (inventário)

Tudo o que a pessoa digita é dado pessoal (agenda, rotina, compromissos, eventualmente saúde, trabalho ou família). **Dado pessoal sensível** (art. 5º, II): o app não pede nem classifica, mas o **conteúdo livre** pode revelar saúde ("fisioterapia", "consulta") ou outros; tratar como **possivelmente sensível** (Hipótese). Base legal só se aplica se a LGPD incidir; a coluna mostra a **base que seria proposta**.

| Dado | Titular | Finalidade | Onde fica | Base legal proposta (art. 7º/11), **se** a Lei incidisse | Retenção | Compartilhado com |
|---|---|---|---|---|---|---|
| Itens fixos, atividades, sessões, semanas, tarefas, tipos, itens de subrotina (textos livres, horários) | A própria pessoa | Montar e ajustar a agenda (RF-01..29) | IndexedDB `rf-rotinafacil` | Hoje: **fora da Lei** (art. 4º, I, hipótese). Se incidisse: execução do serviço pedido pela pessoa (art. 7º, V, contrato/procedimentos preliminares) ou consentimento (art. 7º, I) para conteúdo sensível (art. 11, I); **legítimo interesse não se aplica a dado sensível** (Hipótese) | Até a pessoa apagar; tarefas concluídas somem em 90 dias (RN-53) | Ninguém |
| Cópia de segurança interna (`rf-rotinafacil-backup`) | Idem | Proteger contra falha de migração/importação | IndexedDB | Idem | **Temporária (D-50, proposta pendente da pessoa; SEC-34):** apagada quando a migração ou importação termina com sucesso e é verificada; só permanece após falha, com "Descartar cópia"; apagada também em "apagar tudo" | Ninguém |
| Configurações e contadores de uso ("Meu uso"), contadores de ID | Idem | Operar o app; medir H2/H3 (D-08, D-09) | IndexedDB (`kv`) | Idem | Até apagar; sem texto de frase | Ninguém |
| Estado do aparelho (`lastExportAt`, `reminderState`, aceite de voz, resultado de `persist()`) | Idem | Lembretes e avisos sem repetição | IndexedDB (`kv/device`) | Idem | Até apagar; fora da exportação | Ninguém |
| **Áudio da voz** | Idem | Ditado (RF-02) | Não é gravado pelo app. Com reconhecimento local: **talvez** não saia do aparelho (**Hipótese**: depende do navegador e do idioma `pt-BR`, não verificado, V4; **até V4 registrar evidência por navegador e versão, o app não afirma isso na tela** e mostra o aviso também no caminho local, SEC-16). Com serviço do navegador: **sai do aparelho** | Se incidisse: consentimento específico (art. 7º, I) via aviso por toque; o aviso do app é transparência e controle, **não** substitui a base legal | O app não retém; a retenção no fabricante do navegador é **desconhecida** | Fabricante do navegador, **somente** no caminho de serviço, após o aviso (D-43) |
| Transcrição do ditado | Idem | Preencher o campo de texto | Só memória, até a pessoa confirmar; vira item apenas se confirmada | Idem | Não persistida como transcrição bruta | Ninguém |
| Arquivo de exportação `rotinafacil-AAAA-MM-DD.json` | Idem | Backup e portabilidade (D-10) | Downloads/nuvem do aparelho, **texto claro** | Idem | Controlada pela pessoa; o app não apaga | O que o aparelho sincronizar (ex.: nuvem do sistema), fora do controle do app |
| **Compartilhar o arquivo** (Web Share, plano B no iPhone; hipótese, não verificado) | Idem | Levar o backup a outro app ou aparelho | Destino escolhido pela pessoa (outro app, mensagem, nuvem) | Idem | Controlada pela pessoa; o app não apaga | O destino escolhido, fora do controle do app (SEC-35) |
| **Texto copiado do JSON** ("copiar texto") | Idem | Backup quando arquivo não funciona | Área de transferência do sistema, **texto claro** | Idem | Até ser sobrescrita; teclados e sincronização de área de transferência entre aparelhos podem retê-la ou replicá-la | Apps com acesso à área de transferência e serviços de sincronização, fora do controle do app (SEC-35) |
| **Despejo bruto** `rotinafacil-raw-AAAA-MM-DD.json` (só na tela de recuperação) | Idem | Recuperar dados à mão quando a migração falha | Downloads/nuvem do aparelho, **texto claro, sem validação, não importável** | Idem | Controlada pela pessoa; o app não apaga | O que o aparelho sincronizar (SEC-35) |
| Dados de acesso ao Pages (IP, User-Agent) | Idem | Servir os arquivos estáticos | Logs do GitHub, não do app | Do GitHub, fora do controle do autor | Política do GitHub (**não consultada**) | GitHub (Microsoft) |
| Notificações/badge | Idem | Lembretes da subrotina | Sistema operacional; texto genérico por padrão (D-47) | Idem | Efêmera | Sistema operacional do aparelho |

**Fora do repositório:** nenhum dado pessoal real pode ser commitado (D-24, SEC-27); fixtures, mockups e prints só fictícios.

## 3. Direitos do titular (art. 18) e como o produto os atende

**Fato (Planalto, art. 18, resumido):** confirmação do tratamento, acesso, correção, anonimização/bloqueio/eliminação de dados desnecessários, portabilidade, eliminação de dados tratados com consentimento, informação sobre compartilhamento, sobre consequências de recusar consentimento e revogação do consentimento. O art. 16 trata da eliminação ao fim do tratamento.

| Direito | Como o app atende | Estado |
|---|---|---|
| Confirmação e acesso | Os dados estão visíveis nas telas; "Meu uso" e exportação JSON legível | Planejado (RF-14, RF-23); **nada implementado** |
| Correção | Editar qualquer item (RF-12) | Planejado |
| Eliminação | "Apagar todos os meus dados" com verificação (SEC-28, D-32, tela 24), também pela tela de recuperação e com falha parcial tratada; remoção individual de itens, **com a cópia interna temporária** (SEC-34, D-50 pendente) para que o item removido não continue legível nela. Sem D-50, a remoção individual **não elimina** o dado da cópia até a próxima migração, e só "apagar tudo" o remove. Compartilhar, copiar e arquivos exportados ficam fora do alcance do app (SEC-35) | Planejado, desenhado em ARCH 8 |
| Portabilidade | Exportação em JSON aberto, canônico, ida e volta idêntica (RN-71) | Planejado |
| Revogação do consentimento da voz | O aceite fica em `kv/device`, por aparelho; Configurações permite rever o aviso, **revogar o aceite** (apaga `voiceConsent` e volta a perguntar, SEC-16) e escolher digitar; revogar permissão do microfone é no navegador (a tela 24 informa, SEC-29) | Planejado; detalhe da tela de revogação **a especificar** (ver D-52) |
| Informação sobre compartilhamento | Texto de privacidade no app (SEC-33): GitHub vê o IP; voz pode ir ao fabricante do navegador | **Pendente** (D-52) |
| Direitos que exigem controlador receber o pedido (ex.: contato do encarregado) | Não há canal nem encarregado: não há coleta pelo autor | Não aplicável hoje (ver seção 6) |

Limite honesto: o app não apaga arquivos exportados já baixados, despejos brutos, textos copiados ou compartilhados, nem cópias na nuvem do aparelho, nem revoga permissões; a pessoa faz isso fora do app. Última saída se o app não apagar: "Limpar dados do site" do navegador (SEC-28 d).

## 4. Operadores, suboperadores e transferências internacionais

| Terceiro | O que recebe | Papel (**hipótese**) | Transferência internacional |
|---|---|---|---|
| GitHub (Pages, Actions) | IP e User-Agent do acesso; código público do repositório | Provedor de hospedagem com finalidade própria; autor não recebe esses dados | Provável (infraestrutura global); **política do GitHub não consultada** |
| Fabricante do navegador (serviço de reconhecimento de voz) | Áudio, **só** sem reconhecimento local e após aviso | Terceiro fora do controle do autor | Provável; termos do serviço **não consultados** |
| Sistema operacional (notificações, nuvem de arquivos) | Texto do aviso; arquivo exportado se sincronizado | Fora do controle do app | Depende do aparelho |

O autor não contrata operadores, não repassa dados e não tem contrato de tratamento com nenhum deles. Se a LGPD incidisse, o enquadramento do art. 33 (transferência internacional) e dos papéis acima **precisaria de revisão jurídica**.

## 5. Retenção e eliminação

- O app não expira dados, exceto tarefas concluídas (90 dias, RN-53); a pessoa controla o resto (DATA_MODEL).
- A cópia de segurança interna **duplica** os dados enquanto existe. **Proposta (D-50, pendente da pessoa, SEC-34):** é temporária, apagada quando a migração ou importação termina com sucesso e é verificada, e só permanece após falha, com "Descartar cópia" e aviso na tela 24 e em "Meu uso". Isso fecha o risco de a pessoa apagar um item (ou substituir a agenda por importação) e a cópia continuar legível. **Se D-50 for recusada:** a cópia ficaria "até a próxima migração" (no MVP v1, indefinidamente), contradiz a eliminação da seção 3 e **exigiria aceite explícito novo**; não é "aceitável" por padrão. Sem log, sem telemetria, sem backup remoto: não há retenção do lado do autor.
- Despejo bruto, texto copiado, compartilhamento e arquivos exportados: a retenção é da pessoa e do destino; o app não controla nem apaga (seção 2, SEC-35).

## 6. O que mudaria se houvesse outros usuários ou sincronização

Gatilhos de reavaliação (D-53): (a) divulgar o app a outras pessoas de forma ativa; (b) qualquer backend, conta, sincronização, telemetria ou relatório de erro remoto; (c) analytics; (d) venda, anúncio ou cobrança; (e) uso por crianças ou em contexto de trabalho de terceiros; (f) domínio próprio com coleta de logs.

| Cenário | Efeito provável (**hipótese**, validar com advogado) |
|---|---|
| Outras pessoas usam o app **só no aparelho delas**, sem nada chegar ao autor | O autor continua sem receber dados; a análise do art. 4º, I, fica mais frágil por ser distribuição pública, mas o risco prático de tratamento pelo autor é baixo. Medida: nota de privacidade clara no app (SEC-33, D-52) e aviso de que o app é pessoal e experimental. |
| Backend ou sincronização | O autor passa a tratar dados de terceiros: seria controlador; precisa de base legal por finalidade (art. 7º e art. 11 se sensível), política de privacidade, canal de titular e encarregado (art. 41), registro das operações (art. 37), RIPD possível (art. 38), contrato com operadores e análise do art. 33, plano de incidente (art. 48), criptografia em trânsito e em repouso, controle de acesso e isolamento entre usuários. Os SEC-xx de autenticação, sessão e autorização hoje inexistentes teriam de ser escritos (ASVS V6 a V8). **Esses artigos não foram lidos nesta etapa**; a lista é orientação e não afirmação. |
| Cobrança ou anúncio | Sai de "não econômico" (art. 4º, I); aplicariam também CDC e regras de pagamento (PCI DSS se houver cartão). |
| Crianças/adolescentes | O art. 14 exigiria regras específicas (**não lido**). |

## 7. Lacunas, riscos e pontos para revisão jurídica

1. Aplicabilidade do art. 4º, I, a um app público e gratuito de código aberto: **depende de parecer**.
2. Voz por serviço do navegador: base legal e transferência internacional dependem de quem é o responsável (navegador ou autor); nunca testado em aparelho (V4).
3. Conteúdo possivelmente sensível em texto livre: a Lei trata dado sensível com regras próprias; o app não classifica nem alerta. Decisão pendente na D-52 (aviso no texto de privacidade).
4. Texto de privacidade e aviso de voz **ainda não escritos**; precisam existir antes de divulgar (SEC-33).
5. Marco Civil, CDC e GDPR: **não analisados**; GDPR só entraria se houvesse pessoas na União Europeia usando e tratando dados pelo autor (Hipótese).
6. Nenhum DPO, RIPD ou registro de operações existe; não são exigíveis na hipótese do item 1.
7. Pontos de segurança que sustentam a privacidade (sem criptografia em repouso; origem compartilhada R13) estão em `SECURITY_REQUIREMENTS.md`, seções 3.2 e 6.

## 8. Decisões da pessoa

Pendentes em `docs/readiness/USER_DECISIONS.md`: D-52 (texto de privacidade e aviso no app), D-53 (gatilhos de reavaliação jurídica, incluindo divulgar o app), D-51 (varredura de segredos com ferramenta de terceiros). Esta avaliação também assume como **propostas pendentes** da Área 5 a D-50 (cópia temporária; seções 2, 3 e 5) e a D-49 (reatribuição de tipo nas semanas congeladas, sem efeito de privacidade direto). Nenhuma decisão existente foi alterada. Confirmadas e citadas aqui: D-24, D-32, D-43, D-46, D-47.

## 9. Fontes oficiais

| Fonte (link) | Data de acesso |
|---|---|
| Lei 13.709/2018 (LGPD), arts. 4º, 5º, 7º, 16 e 18 — https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm (leitura parcial: os primeiros 100 mil caracteres da página; **os arts. 11, 14, 33, 37, 38, 41 e 48 não foram lidos**, só citados como orientação; **não foi registrado em que ponto da página os arts. 16 e 18 foram lidos: a descrição do art. 16 e do art. 18 na seção 3 é "Hipótese" até nova leitura (M11)**; arts. 4º e 5º conferidos) | 2026-12-20 |
| ARCHITECTURE seção 16 (art. 4º, I, conferido pela Área 4 no Planalto) | 2026-12-20 |
| Não consultados: ANPD (gov.br/anpd), política de privacidade do GitHub, termos do serviço de voz de cada navegador, Marco Civil (Lei 12.965/2014), CDC | — |
