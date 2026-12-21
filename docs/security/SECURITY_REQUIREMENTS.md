# Requisitos de segurança — RotinaFácil

> Departamento: `security-privacy` · Área 6 · 2026-12-20 · Status: **proposta**, aguarda o Readiness Gate e a aprovação da pessoa.
> Escopo: PWA estática, local-first, sem backend, sem conta, sem pagamentos, sem app nativo, publicada no GitHub Pages (repositório público, D-24).
> **Este documento consolida e não duplica** `docs/architecture/ARCHITECTURE.md` (seções 8 a 13) e `docs/architecture/reviews/AREA4_REVIEW_security-privacy.md` (G1-G6, M1-M10, todos resolvidos no texto da arquitetura). Cada requisito abaixo aponta para a seção que o especifica; aqui ficam o número, o critério de verificação e a lacuna.
> Restrições respeitadas (confirmadas): D-01, D-02, D-04, D-05, D-06, D-10, D-24, D-30, D-32, D-41, D-42, D-43, D-44, D-45, D-46, D-47. Propostas pendentes da pessoa que este documento assume: D-49 e D-50 (Área 5), D-51, D-52, D-53 (Área 6). Não é parecer jurídico (ver `LGPD_COMPLIANCE_ASSESSMENT.md`). Revisado após `reviews/AREA6_REVIEW_software-architecture.md` (G1 a G6 e M1 a M10 tratados; ver a tabela de resolução).
> Rastreabilidade (M10): requisitos não funcionais e regras de negócio relacionados: NFR-08 e NFR-10 (acessibilidade e apagar, SEC-28/29), NFR-15 (dependências, SEC-18), NFR-17; RN-70 (voz, SEC-15/16), RN-72 (importação, SEC-11), RN-75 (escritor único, SEC-07/28); invariantes I-01 a I-11 do `DATA_MODEL.md` (SEC-08 a 11). Lista conferida só por leitura destes documentos; mapear item a item é trabalho da construção.
> Rótulos: **Fato** = conferido em fonte oficial (citada na seção 9); **Hipótese** = não conferido, verificar na construção. Nada abaixo foi implementado nem executado: são requisitos.

## 1. Superfície e premissas

| Item | Situação |
|---|---|
| Autenticação, sessão, autorização, multi-tenant | **Não existem**: sem login, sem servidor, uma pessoa por aparelho. Não há requisito SEC de autenticação; se surgir backend ou sincronização, este documento deve ser refeito (seção 8). |
| Dados | Só no aparelho: IndexedDB `rf-rotinafacil` e `rf-rotinafacil-backup` (DATA_MODEL). **Não cifrados** (aceito, M7). |
| Saídas de rede | Carregar arquivos do GitHub Pages (o GitHub vê IP e User-Agent); voz pelo serviço do navegador, só se não houver reconhecimento local e após aviso (D-43). Nenhuma telemetria, CDN, fonte externa ou API de terceiros. |
| Ameaça fora do escopo | Aparelho comprometido, malware no sistema, acesso físico desbloqueado, extensões maliciosas do navegador. |
| Arquivo exportado | JSON em texto claro em Downloads ou na nuvem do aparelho (M6); criptografia **não feita**, fora do MVP. |
| Canais de saída em texto claro (G6) | Todos entregam a agenda inteira sem cifra e **fora do controle do app depois do toque**: (1) baixar `rotinafacil-AAAA-MM-DD.json`; (2) compartilhar o arquivo (Web Share, plano B no iPhone, ARCH 8; **hipótese**, não verificado); (3) "copiar texto do JSON" para a área de transferência (pode ser lida por teclados e apps com sincronização entre aparelhos); (4) despejo bruto `rotinafacil-raw-AAAA-MM-DD.json` da tela de recuperação (não importável, sem validação, pode ter registros corrompidos; DATA_MODEL). Ver SEC-35. |
| Cópia de segurança interna | `rf-rotinafacil-backup`: **temporária** (D-50, proposta pendente de confirmação da pessoa; ARCH 8 passo 7, DATA_MODEL): apagada quando a migração ou importação termina com sucesso e é verificada; só permanece após falha. Ver SEC-11 e SEC-34. |

## 2. Modelo de ameaças (STRIDE resumido)

| # | Ativo | Ameaça (STRIDE) | Impacto | Requisitos que mitigam |
|---|---|---|---|---|
| T1 | Interface e dados (texto da pessoa, nomes em arquivo importado) | XSS / injeção por texto digitado, ditado ou arquivo importado (T, E) | Script na origem lê ou apaga todos os bancos | SEC-01 a 05, SEC-14 |
| T2 | Bancos IndexedDB na origem `joaorodriguesz.github.io` | Outra página da mesma origem lê/apaga (I, T, D) | Perda ou vazamento da agenda | SEC-06, SEC-07 |
| T3 | Arquivo de importação | Arquivo hostil: `__proto__`, gigante, aninhado, valores livres (T, D) | Poluição de protótipo, travamento, estilo/ícone injetado | SEC-08 a 11 |
| T4 | Service worker e cache | SW malicioso ou build ruim preso no cache; mensagem forjada (T, D, S) | App inutilizado ou controlado | SEC-12, SEC-13 |
| T5 | Voz | Áudio enviado ao fabricante do navegador sem a pessoa saber (I) | Vazamento de conteúdo falado | SEC-15, SEC-16 |
| T6 | Notificações e badge | Texto na tela de bloqueio revela rotina (I) | Exposição a quem vê a tela | SEC-17 |
| T7 | Cadeia de suprimentos (npm, Actions, ícones) | Dependência ou ação comprometida; SVG com script; token com escrita excessiva (T, E) | Código malicioso publicado a partir da `main` | SEC-18 a 23 |
| T8 | Repositório público | Segredo, token, exportação ou frase real commitados (I) | Vazamento permanente (histórico público) | SEC-24 a 27 |
| T9 | Dados no aparelho | Dado remanescente após "apagar", inclusive na cópia interna ou após falha parcial (I, R) | Pessoa acredita que apagou e não apagou | SEC-28, SEC-29, SEC-34 |
| T10 | Privacidade por padrão | Coleta ou permissão pedida sem necessidade (I) | Quebra de expectativa | SEC-30 a 33 |
| T13 | Canais de saída (arquivo, compartilhar, copiar texto, despejo bruto) | Agenda inteira em texto claro cai na nuvem do aparelho, na área de transferência ou no destino do compartilhamento (I) | Vazamento fora do controle do app | SEC-33, SEC-35 |
| T11 | Publicação | Merge sem revisão humana (D-30) leva versão ruim ao ar (T, D) | Indisponibilidade ou regressão | SEC-21, SEC-22; reversão em ARCHITECTURE 13 |
| T12 | Clickjacking | Página embutida em iframe induz toque em "apagar tudo" (S) | Perda de dados (com confirmação) | SEC-05 |

Repúdio (R) e elevação de privilégio entre perfis não se aplicam (sem contas). Negação de serviço do GitHub Pages está fora do controle do app.

## 3. Requisitos numerados

Formato: ID · requisito · como verificar · especificação (onde está o detalhe). Prioridade: **B** = bloqueia promoção a produção; **R** = recomendado.

### 3.1 XSS, CSP e documento

| ID | Requisito | Verificação | Spec | P |
|---|---|---|---|---|
| SEC-01 | Nenhum texto da pessoa, do ditado ou do arquivo vira HTML: proibidos `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `dangerouslySetInnerHTML`, `eval`, `new Function`, `setTimeout`/`setInterval` com string, e `href`/`src`/`style` montados de dado | `check-sinks.mjs` falha o build (inclui `sw.ts`); E2E: nome `<img onerror=...>` aparece como texto e nenhum elemento é criado | ARCH 9, 14 | B |
| SEC-02 | CSP gerada no build como `<meta>` **primeiro** filho do `<head>`, com `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'` e `<meta name="referrer" content="no-referrer">` | Teste de build falha se a meta sumir, mudar ou não for a primeira | ARCH 10 | B |
| SEC-03 | Sem `style` inline nem prop `style` do Preact até E2E provar compatibilidade com a CSP; estilos por classes ou `style.setProperty` | E2E percorre as 24 telas escutando `securitypolicyviolation` e falha com qualquer violação | ARCH 10 | B |
| SEC-04 | Nenhum recurso de terceiros em tempo de execução (sem CDN, fontes, analytics, scripts); `connect-src 'self'` impede chamadas externas | Teste lista requisições do E2E e afirma que todas são de mesma origem (exceto a voz, que não é `fetch` do app) | ARCH 1, 15 | B |
| SEC-05 | Se `window.top !== window.self`, o app não monta a interface (mitigação **parcial** de clickjacking; **não substitui** `frame-ancestors`, indisponível em `<meta>`, hipótese). "Apagar tudo" mantém confirmação com `Cancelar` como padrão | E2E em iframe de mesma origem **e** de outra origem (ex.: página em `127.0.0.1` embutindo `localhost`) não renderiza; E2E da confirmação | ARCH 10, 8 | R |
| SEC-14 | Mensagens de erro e avisos não reproduzem conteúdo bruto do arquivo ou do ditado: `ImportError` mostra o `path` do campo, não o valor; qualquer eco de texto da pessoa é exibido como texto (JSX) e truncado | Teste: fixture com HTML e 10 MB em campo gera mensagem curta, sem o valor | ARCH 9 | R |

### 3.2 Origem compartilhada e armazenamento

| ID | Requisito | Verificação | Spec | P |
|---|---|---|---|---|
| SEC-06 | Regra de origem: nenhum outro conteúdo sob `joaorodriguesz.github.io` (site de usuário ou outro projeto de Pages), salvo estático próprio, sem JavaScript de terceiros, revisado. Se mudar, usar domínio próprio (custo, exige "sim"). Aceite pessoal do risco residual: **D-46 (confirmada)**, junto de D-44, D-45 e D-47 (confirmadas; estado conferido em `USER_DECISIONS.md` em 2026-12-20) | Revisão **manual** (não há como automatizar sobre outros repositórios da conta) antes de cada novo repositório com Pages; campo "outro conteúdo em `joaorodriguesz.github.io`? sim/não" no checklist de release | ARCH 13 (R13), ADR-0003 | B |
| SEC-07 | Tudo que lê a origem é tratado como não confiável: prefixo `rf-` em bancos, caches, canal, lock e chaves; registros lidos passam por decodificador; mensagens do `BroadcastChannel` com `type` de lista fechada e só ações **não destrutivas** (nunca "apagar" ou "importar") | Teste unitário do decodificador com registro corrompido (`INCONSISTENT_RECORD`, nada apagado em silêncio); teste de mensagem inválida ignorada | ARCH 8, 13 | B |

### 3.3 Importação e exportação

| ID | Requisito | Verificação | Spec | P |
|---|---|---|---|---|
| SEC-08 | Importação confere `File.size` antes de ler (limite inicial 25 MB, **hipótese**, recalibrar com `export-max.json`), percorre a árvore sem recursão com limites de profundidade (8), nós, listas e strings, e rejeita `__proto__`, `constructor`, `prototype` em qualquer nível | Fixtures hostis (`tests/fixtures/hostile/`) rejeitadas **sem alterar o banco** (estado antes = depois) | ARCH 9; DATA_MODEL | B |
| SEC-09 | Lista de permissão: chaves exatas por entidade; objetos novos campo a campo; nunca `Object.assign`, spread ou `structuredClone` do objeto importado em objeto de domínio | `check-sinks` + teste com chave extra e chave faltante | ARCH 9 | B |
| SEC-10 | Campos que viram classe, cor ou ícone (`colorId`, `iconId`, `priority`, `kind`, `reason`) são enumerações fechadas; IDs `Number.isSafeInteger` em faixa; minutos inteiros múltiplos de 15; datas `AAAA-MM-DD` reais; caracteres de controle e de direção (U+202A a U+202E, U+2066 a U+2069) rejeitados em textos | Fixtures: `colorId` = `red;background:url(x)`, `1e309`, minuto 7, `2026-02-30`, caracteres de direção | ARCH 9 | B |
| SEC-11 | Importação é tudo-ou-nada, **em duas fases, sem transação entre os dois bancos** (uma transação IndexedDB não cobre `rf-rotinafacil-backup` e `rf-rotinafacil`). Fase 1: gravar a cópia de segurança no banco de cópia (registro único `{ fromVersion, targetVersion, takenAt, status: 'ready', data }`, formato do ARCH 8 passo 2; na importação, `fromVersion`/`targetVersion` = versão do esquema do arquivo e do código) e **reler e conferir** as contagens por store. Fase 2: só então substituir os stores **numa única transação** do banco principal. Falha na fase 1 = banco principal intacto; falha ou aborto na fase 2 = banco principal intacto (transação atômica) e cópia mantida. Depois de **verificar** a substituição (releitura confere contagens), a cópia é apagada (SEC-34). Erro tipado (`ImportError` com `path`) sem estado parcial; só a aba escritora importa; resumo e confirmação antes (RN-72) | Testes de falha injetada **por estado**: (a) falha ao gravar a cópia; (b) cópia gravada e substituição falha (principal igual ao anterior, cópia presente); (c) substituição concluída e cópia sobra (apagada na verificação ou na abertura seguinte); (d) app encerrado entre as fases. E2E de importação inválida | ARCH 8 (passo 2, 7), 9; DATA_MODEL | B |

### 3.4 Service worker e atualização

| ID | Requisito | Verificação | Spec | P |
|---|---|---|---|---|
| SEC-12 | SW mínimo: responde só `GET` de mesma origem no escopo; nada de outra origem é cacheado; nunca lê IndexedDB nem guarda dado da pessoa; sem `importScripts`, `eval`, `Function`; `postMessage` só `SKIP_WAITING` de cliente do escopo, outras ignoradas. Registro com `updateViaCache: 'none'` | Teste lista o Cache Storage `rf-*` e afirma que cada URL está na lista de pré-cache; teste de mensagem inválida; `check-sinks` no `sw.ts` | ARCH 10 | B |
| SEC-13 | Atualização só por toque (sem `skipWaiting` automático); `recover.ts` separado (sem `import`) com "Tentar atualizar" e "Reparar" (desregistra SW, apaga caches `rf-*`, **nunca** o IndexedDB); build ruim se reverte por PR de reversão | E2E com v1, v2, duas abas, edição pendente e build que não inicia | ARCH 10, 13 | B |

### 3.5 Voz e notificações

| ID | Requisito | Verificação | Spec | P |
|---|---|---|---|---|
| SEC-15 | Voz: ditado só por toque (`start()` apenas dentro do manipulador de toque), `continuous = false`, parar no `onend` e abortar com a página oculta; áudio e transcrição bruta **nunca persistidos nem registrados**; transcrição vai ao campo editável | Teste com adaptador falso: `start()` fora de toque falha; teste de que nada é gravado | ARCH 11 | B |
| SEC-16 | Ordem de preferência D-43: reconhecimento no aparelho (`processLocally`) quando houver `pt-BR`; senão serviço do navegador **somente depois de aviso por toque** ("o áudio pode ser enviado ao fabricante do navegador") com aceite por aparelho em `kv/device`, refeito se o motor mudar; digitação sempre em primeiro plano. O aviso não é base legal, só transparência. **Até V4 registrar evidência por navegador e versão** (se `processLocally` com `pt-BR` realmente mantém o áudio no aparelho), o app **não afirma** que o áudio não sai: o caminho local **não dispensa o aviso** (o aviso é mostrado uma vez por aparelho também nele) e o rótulo é cauteloso ("tentando no aparelho; pode usar o serviço do navegador"), nunca "no aparelho" sem ressalva. Só depois de V4 registrado (navegador, versão, data, resultado) o rótulo e a dispensa do aviso podem valer, e só para os navegadores e versões registrados. Configurações permite **revogar o aceite** (apaga `kv/device.voiceConsent` e volta a perguntar) e escolher digitar. **Offline:** "desabilitada sem rede" (RN-70, ARCH 11 item 4) vale só para o serviço do navegador; o caminho local não é bloqueado por falta de rede | Teste com falsos dos quatro caminhos, incluindo "local disponível mostra aviso e rótulo cauteloso enquanto V4 não registrado", revogação do aceite e voz local sem rede; roteiro em aparelho V4 (**não executado**; resultado registrado por navegador e versão) | ARCH 11; ADR | B |
| SEC-17 | Notificação: permissão só por toque em "Ativar avisos do sistema" (D-41), nunca na abertura; texto padrão genérico, nome do tipo só com opção ligada (D-47); sem Web Push nem servidor; permissão negada = só a faixa | E2E: nenhuma chamada a `Notification.requestPermission` sem toque; teste do texto padrão | ARCH 11 | B |

### 3.6 Cadeia de suprimentos, Actions e CI

| ID | Requisito | Verificação | Spec | P |
|---|---|---|---|---|
| SEC-18 | Dependências: em produção só Preact (D-42); nenhuma nova sem "sim" e sem conferir licença e reputação na fonte oficial na hora; `package-lock.json` versionado | Revisão de PR: diff de `package.json`; `npm ls --omit=dev` no CI mostra só a lista aprovada | ARCH 3, 13; ADR-0003 | B |
| SEC-19 | `npm ci --ignore-scripts` e `.npmrc` com `ignore-scripts=true` (Fato npm Docs); exceção por pacote registrada e com "sim". **Hipótese a validar no primeiro CI:** pacotes com passo de instalação (binários do esbuild, navegadores do Playwright) podem exigir exceção ou passo explícito | Revisão do workflow e do `.npmrc`; primeiro CI verde | ARCH 13 | B |
| SEC-20 | `npm audit --omit=dev --audit-level=high` bloqueante; `npm audit` completo informativo; Dependabot (`npm` e `github-actions`, semanal) ligado: o arquivo `dependabot.yml` é supervisionado, mas **ligar** o recurso é configuração do repositório (restrita, "sim" na hora, ver SEC-22). Dependabot gratuito em repositório público é **hipótese** a confirmar | CI falha em vulnerabilidade alta ou crítica de produção; vulnerabilidade crítica ou alta sem correção exige aceite formal da pessoa | ARCH 13 | B |
| SEC-21 | Workflows com `permissions: contents: read` no topo; `pages: write` e `id-token: write` **só** no job `deploy` (Fato GitHub Docs); ações de terceiros fixadas por **SHA** com a versão em comentário (Fato); nunca `pull_request_target`; `ci.yml` sem segredos | Revisão de PR dos workflows; busca por `pull_request_target` e por `uses:` sem SHA falha o CI (script simples; admite `uses: ./` local) | ARCH 13; ADR-0003 | B |
| SEC-22 | `pages.yml`: job `build` (todos os testes e E2E) antes do `deploy`; deploy só a partir da `main`; proteção da `main` (PR obrigatório, check `build` verde, sem force-push, sem apagar o ramo) **valendo também para administradores** ("não permitir contornar"/"include administrators"; o agente usa credenciais do dono, que é administrador, então sem isso o portão é convenção) e secret scanning ligados. **Ações restritas** (AUTONOMY): configurar proteção, secret scanning, Dependabot e Pages só com o "sim" da pessoa **na hora** (a pessoa já autorizou criar e configurar `joaorodriguesz/rotina-facil`, D-24; a Factory **pede confirmação no momento** de cada configuração), registrando ação, alvo, quem aprovou, data, riscos aceitos e plano de rollback no PR, Issue ou relatório. **O primeiro deploy em produção é ação restrita por si:** pede "sim" próprio da pessoa, mesmo com D-24 e D-30 (que cobrem repositório, Pages e merge). **Deploys seguintes:** cada merge na `main` com `build` verde publica sozinho (`pages.yml` em `push`); é um comportamento a **aceitar expressamente** pela pessoa no primeiro "sim" (D-30 já dispensa revisão humana do merge); reversão por PR de reversão (ARCH 13) | Conferir a configuração pela interface ou `gh` somente leitura após o "sim", **incluindo** que a regra vale para administradores; se não for possível conferir, o requisito B **não está atendido**; **não verificado hoje**; verificar na construção antes do primeiro deploy | ARCH 13 | B |
| SEC-23 | Ícones SVG (Font Awesome Free, D-40) tratados como código: `check-icons.mjs` falha com `<script>`, `<style>`, `<foreignObject>`, atributo `on*`, `href`/`xlink:href` externo ou `<use>` externo. Playwright com versão fixa no lockfile, sem segredos | Execução do script no CI com SVG de teste malicioso (deve falhar) | ARCH 13 | B |

### 3.7 Repositório público sem segredos

| ID | Requisito | Verificação | Spec | P |
|---|---|---|---|---|
| SEC-24 | Nenhuma chave, token, senha ou URL com credencial no repositório (código, docs, logs de CI, prints). O app não usa nenhum segredo por desenho | Varredura de segredos (SEC-25) sem achados; **depende de SEC-25**: sem a varredura executada, este requisito não está verificado | ARCH 13 | B |
| SEC-25 | Varredura de segredos no histórico e no PR: secret scanning do GitHub (grátis em repositório público, **Fato** GitHub Docs; push protection **hipótese**). Gitleaks no CI é opcional e adiciona uma ação de terceiros (SHA fixo, "sim" da pessoa, ver D-51). **Antes do primeiro push ao repositório remoto**, rodar varredura local nos arquivos de documentação já existentes | Relatório da varredura anexado à Área 6/7; **não executado nesta etapa** (só documentação) | ARCH 13 | B |
| SEC-26 | `.gitignore` cobre `.env*`, `local/`, `rotinafacil-*.json` (exceto `tests/fixtures/**`), `test-results/`, `playwright-report/`; 2FA na conta GitHub (orientação: **conferido pela pessoa**; a Factory não toca na conta) | Revisão do arquivo; conferência manual de 2FA pela pessoa | ARCH 4, 13 | B |
| SEC-27 | **Nenhum dado pessoal real no repositório público (D-24):** frases reais (H3), exportações reais, prints e logs com agenda real ficam fora do Git (`local/`); fixtures e mockups só fictícios | Varredura por padrão de nomes de arquivo `rotinafacil-*.json` (cobre `rotinafacil-raw-*.json`) fora de `tests/fixtures/`; revisão de PR. **Limite:** pega nome de arquivo, não uma frase real colada em doc ou fixture; esta parte é só revisão de PR com a pergunta "há frase ou dado real?" no template | ARCH 6, 13 | B |

### 3.8 Apagar dados

| ID | Requisito | Verificação | Spec | P |
|---|---|---|---|---|
| SEC-28 | "Apagar todos os meus dados" (tela 24, D-32): só a aba escritora; apaga os dois bancos; trata `blocked` com erro honesto após 5 s (sem dizer que apagou); **verifica** reabrindo e conferindo `oldVersion === 0`; descarta memória, desfazer, rascunhos; limpa chaves `rf.*`, badge e notificações abertas. **(a) Falha parcial:** a ordem é **apagar primeiro `rf-rotinafacil-backup`, depois `rf-rotinafacil`** (assim nunca sobra o principal apagado e a cópia com dados); antes de apagar, gravar a marca `rf.erasePending` (chave listada em `storage-keys.ts`, sem dado pessoal); se o processo parar ou der `blocked` no meio, a marca permanece, o app **não reabre nem mostra dados** e, na próxima abertura, repete até os dois bancos serem verificados vazios; a mensagem diz o que já foi apagado e o que falta, e nunca "apagado" antes da verificação; uma remoção que ficou pendente no navegador e conclui sozinha depois é tratada como esperada (a marca é removida só após verificar). **(b) Escritora travada:** se a aba escritora não responde (segundo plano, congelada, Web Locks indisponível, R12), outra aba mostra, após 5 s, "a outra janela do app não responde: feche-a e toque de novo" e **só então** assume o papel de escritora para apagar (o `blocked` das conexões da aba travada é o caso do item (a)); última saída (d). **(c) Recuperação e `NEWER_SCHEMA`:** a tela de recuperação de migração e a tela de `NEWER_SCHEMA` oferecem "Apagar todos os meus dados" (mesmo fluxo e confirmação, sem depender da tela 24 nem do esquema). **(d) Última saída:** a tela 24 e a recuperação dizem que, se nada funcionar, a pessoa pode usar "Limpar dados do site"/"Apagar dados de navegação" do navegador para a origem `joaorodriguesz.github.io` (apaga também outros dados dessa origem; ver SEC-29) | E2E com duas abas e com uma terceira que não responde; E2E de falha parcial (segundo banco `blocked`: app não mostra dados, mensagem honesta, repete e conclui ao fechar a aba); E2E de "apagar" pela tela de recuperação e com `NEWER_SCHEMA`; unidade da verificação | ARCH 8 (fluxo G6); DATA_MODEL | B |
| SEC-29 | A tela 24 declara o que **não** faz: não revoga permissão de microfone ou notificação, não apaga arquivos de exportação já baixados nem cópias na nuvem do aparelho, não apaga o que o GitHub registrou de acesso, **nem o que já foi compartilhado ou copiado para a área de transferência** (SEC-35); declara a última saída "Limpar dados do site" (SEC-28 d) | Teste E2E que procura as frases obrigatórias na tela 24 e na tela de recuperação (lista fixada no teste) | ARCH 8 | B |
| SEC-34 | **Cópia de segurança temporária (G1; D-50, proposta pendente da pessoa):** `rf-rotinafacil-backup` é apagada quando a migração ou a importação termina com sucesso **e é verificada** (apagar com a mesma verificação `oldVersion === 0` e tratamento de `blocked`); falha ao apagar vira "pendente de descarte" e repete na abertura seguinte. Só permanece após falha, para a recuperação, com ação "Descartar cópia" e aviso (ela contém dados que a pessoa pode já ter apagado) em "Meu uso" e na tela 24. Consequência a declarar na tela 16: depois de importar não há como voltar ao estado anterior dentro do app; a proteção é o arquivo exportado antes. **Se D-50 for recusada**, a retenção "até a próxima migração" precisa de aceite explícito novo e o texto da LGPD seção 5 volta ao estado anterior | Teste: após migração e após importação bem-sucedidas o banco de cópia não existe; após falha existe e "Descartar cópia" o remove; item apagado antes da importação não é legível em nenhum banco depois dela | ARCH 8 passo 7; DATA_MODEL | B |

### 3.9 Privacidade por padrão

| ID | Requisito | Verificação | Spec | P |
|---|---|---|---|---|
| SEC-30 | Sem telemetria, analytics, relatório de erro remoto nem cookies; "Meu uso" é só contador local e fora do envio | Teste de rede (SEC-04); revisão de dependências (SEC-18) | ARCH 1, 15 | B |
| SEC-31 | Minimização e retenção: o app não guarda áudio, transcrição bruta nem histórico de desfazer em disco; tarefas concluídas somem após 90 dias (RN-53); a cópia interna duplica dados, é **temporária** (SEC-34) e é apagada em "apagar tudo" (SEC-28) | Teste de que nada de voz é persistido; inspeção do esquema do banco; testes de SEC-34 | DATA_MODEL | B |
| SEC-32 | Permissões por gesto e por necessidade: microfone só ao tocar no microfone; notificação só em Configurações; `storage.persist()` após uso real (resultado exibido em "Meu uso") | E2E sem pedidos de permissão na abertura | ARCH 8, 11 | B |
| SEC-33 | Transparência: texto de privacidade curto no app (o que fica no aparelho; voz como exceção; GitHub vê o IP; IndexedDB e arquivo exportado **não cifrados**; arquivo exportado, texto copiado e despejo bruto em texto claro, aviso na tela 16 e na recuperação; nota "app pessoal e experimental"). Conteúdo e local pendentes: D-52 | Teste E2E que procura na tela um conjunto fixo de trechos obrigatórios derivados do mapa de dados do `LGPD_COMPLIANCE_ASSESSMENT.md` (incluindo os canais da seção 2); sem D-52 aprovada o requisito não está atendido | ARCH 16 | R |
| SEC-35 | **Canais de saída em texto claro (G6):** baixar arquivo, compartilhar (Web Share), "copiar texto do JSON" e o despejo bruto da recuperação (`rotinafacil-raw`) só abrem **por toque da pessoa**, com aviso na própria tela ("contém toda a sua agenda, sem cifra; quem receber ou ler a área de transferência vê tudo; o app não consegue apagar depois"); o app **não grava nada** do que gera (nem em `localStorage`, nem em log) e não copia para a área de transferência sem toque; o nome do despejo bruto é `rotinafacil-raw-AAAA-MM-DD.json`, coberto pelo padrão `rotinafacil-*.json` do `.gitignore` (SEC-26/27). Plano B (compartilhar, copiar texto) é **hipótese** não verificada (ARCH 8) | E2E: nenhum desses canais dispara sem toque; nenhuma chave de storage nova após usá-los; teste do nome e do `.gitignore` com arquivo de exemplo; presença do aviso nas telas 16 e de recuperação | ARCH 8, 9; DATA_MODEL | B |

## 4. OWASP ASVS (só onde faz sentido)

Fonte oficial consultada em 2026-12-20: https://asvs.owasp.org/ (versão estável **5.0.0**, publicada em 30/05/2025) e a lista de capítulos em https://github.com/OWASP/ASVS/tree/v5.0.0/5.0/en. Mapeamento por capítulo, **sem** número de requisito individual (os textos dos itens não foram lidos nesta etapa; mapear item a item é trabalho da construção). Nível pretendido: **hipótese** de nível 1 como referência, a decidir pela pessoa se quiser formalizar.

| Capítulo ASVS 5.0 | Aplica? | Requisitos |
|---|---|---|
| V1 Encoding and Sanitization | Sim | SEC-01, 09, 10 |
| V2 Validation and Business Logic | Sim (importação, limites RN-73) | SEC-08 a 11 |
| V3 Web Frontend Security | Sim | SEC-01 a 05, 12 |
| V5 File Handling | Sim (arquivo importado/exportado) | SEC-08, 11, 14, 35 |
| V12 Secure Communication | Em parte (HTTPS fornecido pelo Pages; app sem servidor próprio) | SEC-04, 22 |
| V13 Configuration | Em parte (CI, dependências, cabeçalhos indisponíveis) | SEC-18 a 25 |
| V14 Data Protection | Sim | SEC-27, 28, 30 a 35 |
| V15 Secure Coding and Architecture | Sim (cadeia de suprimentos) | SEC-18 a 23 |
| V16 Security Logging and Error Handling | Em parte (sem log por desenho; erros sem dados) | SEC-30 |
| V4 API, V6 Authentication, V7 Session, V8 Authorization, V9 Tokens, V10 OAuth/OIDC, V11 Cryptography, V17 WebRTC | **Não se aplica** (sem backend, conta, token, WebRTC; criptografia de dados fora do MVP) | Registrar como lacuna se o escopo mudar |

**OWASP MASVS** (https://mas.owasp.org/MASVS/, consultado em 2026-12-20; grupos: STORAGE, CRYPTO, AUTH, NETWORK, PLATFORM, CODE, RESILIENCE, PRIVACY): **não aplicado**. É padrão para aplicativos móveis nativos; o RotinaFácil é PWA e a decisão D-01 exclui app nativo. Se um dia houver app em loja (ADR-0007 da Factory), criar `docs/mobile/MOBILE_SECURITY.md`. O grupo PRIVACY serviu apenas de inspiração para SEC-30 a 33.

## 5. Ferramentas de verificação (quando e onde)

| Verificação | Ferramenta | Quando | Estado |
|---|---|---|---|
| SAST próprio | `check-sinks.mjs`, `check-layers.mjs`, `check-icons.mjs` (scripts Node sem dependência) | CI em todo PR e no job `build` do deploy | Descritos, **não criados** |
| SCA | `npm audit`, Dependabot | CI e semanal | Descritos, não ligados |
| Segredos | Secret scanning do GitHub; Gitleaks opcional (D-51) | Contínuo; varredura local antes do primeiro push | Não executado |
| CSP e XSS | E2E Playwright com `securitypolicyviolation` | CI | Descritos |
| SAST de terceiros (Semgrep, CodeQL) | Opcional | Fora do MVP por simplicidade; reavaliar se a base crescer. CodeQL é gratuito em repositório público (**hipótese**, não conferido) | Não adotado |
| DAST (ZAP) | — | Sem servidor próprio; só faria sentido contra o site publicado da própria pessoa, e Pages não permite cabeçalhos. Não adotado | Não adotado |
| Contêineres (Trivy) | — | Sem contêiner | Não se aplica |

## 6. Lacunas e riscos residuais (não ocultar)

1. IndexedDB e arquivo exportado sem criptografia (aceito, M6/M7); um aparelho desbloqueado ou outra página da mesma origem lê tudo (R13).
2. Pages sem cabeçalhos próprios (hipótese): sem `frame-ancestors`, `Permissions-Policy`, nem CSP no `sw.js`.
3. Voz por serviço do navegador envia áudio a terceiro; o app só controla o aviso e não pode auditar o que o fabricante faz.
4. Proteção da `main` (valendo também para administradores), secret scanning e o **primeiro deploy** dependem de ação restrita que a Factory só executa com o "sim" da pessoa na hora (D-24 autoriza configurar o repositório, mas pede-se confirmação no momento); D-30 permite merge sem revisão humana: **sem a proteção para administradores, o portão de testes é só convenção**.
5. Nenhum teste de segurança foi executado; tudo é requisito. Verificações em aparelho V1 a V9 (ARCH 19) seguem pendentes.
6. Rótulo e aviso da voz local dependem de V4 (não executado): até lá, texto cauteloso (SEC-16). Canais de saída em texto claro (arquivo, compartilhar, copiar, despejo bruto) ficam fora do controle do app após o toque (SEC-35). D-49 e D-50 (Área 5) ainda estão **pendentes** da pessoa; SEC-34 e SEC-11 as assumem como propostas.
7. Dependabot, push protection, `Cache-Control` do Pages, suporte a Web Locks e `style` do Preact sob CSP: hipóteses (ARCH 18).

## 7. Critério de bloqueio

Requisitos **B** não atendidos bloqueiam a promoção a produção (primeiro deploy). Vulnerabilidade crítica ou alta encontrada em varredura bloqueia até correção ou aceitação formal por pessoa. Desativar qualquer controle exige justificativa, responsável, prazo e plano, e aprovação humana.

## 8. Gatilhos que refazem este documento

Backend ou sincronização; contas; qualquer coleta ou telemetria; domínio próprio; outro conteúdo no `github.io`; app em loja; pagamentos; divulgação a outras pessoas (ver LGPD, seção "O que mudaria").

## 9. Fontes oficiais consultadas

| Fonte | Data |
|---|---|
| OWASP ASVS 5.0.0 — https://asvs.owasp.org/ e https://github.com/OWASP/ASVS/tree/v5.0.0/5.0/en | 2026-12-20 |
| OWASP MASVS — https://mas.owasp.org/MASVS/ | 2026-12-20 |
| GitHub Docs (Pages, Actions hardening, secret scanning), MDN (CSP, Service Worker, IndexedDB, Web Speech, Notification), npm Docs (`ignore-scripts`): conferidos pela Área 4 em 2026-12-20, ver ARCHITECTURE seção 18; **não relidos nesta etapa** | 2026-12-20 |
