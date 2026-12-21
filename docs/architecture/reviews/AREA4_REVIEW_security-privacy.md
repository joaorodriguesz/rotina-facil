# Revisão da Área 4 (arquitetura) — segurança e privacidade

> Revisor: `security-privacy` · 2026-12-20 · Escopo: `docs/architecture/ARCHITECTURE.md` e `adr/ADR-0001-architecture-style.md` (nada foi editado).
> Restrições respeitadas (confirmadas): D-01, D-02, D-05, D-06, D-10, D-24, D-30, D-32. Pendentes tratadas como proposta: D-41, D-42, D-43.
> Rótulos: **Fato** = vem dos documentos lidos; **Hipótese** = conhecimento geral não verificado hoje nas fontes oficiais, confirmar na construção. Não é parecer jurídico.
> Resultado: o desenho é sólido na base (sem backend, sem segredo, sem CDN, sem `innerHTML`). Há 6 problemas graves de especificação, todos corrigíveis no texto.

## Problemas graves

**G1. Origem compartilhada `joaorodriguesz.github.io` não é tratada.** IndexedDB, Cache Storage, permissões (microfone, notificação) e armazenamento são por **origem**, não por caminho. Qualquer outra página publicada no mesmo usuário do Pages (outro repositório, um site de teste, uma página com XSS) roda na mesma origem e pode ler ou apagar o banco `rotinafacil` e o `rotinafacil-backup`. O escopo do SW em `/rotina-facil/` não protege dados. O documento não cita o risco (R4 só fala de cabeçalhos).
*Correção sugerida:* registrar como risco aceito ou mitigado; regra "nenhum outro conteúdo no `github.io` da pessoa, ou só conteúdo estático próprio e revisado"; prefixo exclusivo nos nomes de banco e de cache (`rf-`); registrar que domínio próprio (origem separada) é a saída se isso mudar (custo, exige "sim").

**G2. CSP por `<meta>` incompleta.** A política da seção 10 não cobre `base-uri` e `form-action`, que **não** herdam de `default-src`. Faltam `base-uri 'none'`, `form-action 'none'` e `object-src 'none'` explícito. Além disso: (a) a CSP do `<meta>` só vale para o documento; o próprio `sw.js` é servido pelo Pages sem CSP, então o SW fica sem política (Hipótese); (b) o `<meta>` precisa vir antes de qualquer script e ser gerado pelo build, com teste que falhe se sumir; (c) `style-src` herda `'self'`, o que **bloqueia** `style="..."` via atributo/`setAttribute` e o JSX com `style={{}}` só funciona se o Preact aplicar por CSSOM (Hipótese): definir regra "sem `style` inline" e testar em E2E com a CSP ativa; (d) `<meta name="referrer" content="no-referrer">` não está previsto; (e) sem `frame-ancestors`, clickjacking é possível, mas o impacto é baixo (sem ações sensíveis, exceto "apagar tudo", já com confirmação): registrar isso explicitamente.
*Correção sugerida:* acrescentar as diretivas, o referrer, o teste E2E "página carrega sem violação de CSP" (escutar `securitypolicyviolation`) e a nota sobre o SW.

**G3. Importação de arquivo: o validador não está especificado o bastante.** A seção 9 diz "validador próprio", mas faltam requisitos de segurança:
- checar `File.size` **antes** de ler (o limite de 5 MB é hipótese) e limites por campo/lista (texto 1..2000, até N itens, profundidade);
- **lista de permissão** de chaves: rejeitar chaves desconhecidas, `__proto__`, `constructor`, `prototype`; nunca `Object.assign`/spread do objeto importado em objeto de domínio; construir objetos novos campo a campo;
- campos que viram classe CSS, cor ou ícone (tipo, cor, ícone) devem ser **enumerações fechadas** (ids de ícone e cores do catálogo), nunca valores livres; ids numéricos inteiros e em faixa;
- datas/minutos validados (grade de 15 min, `AAAA-MM-DD` real); integridade referencial;
- nenhum `eval`, `Function`, `innerHTML`, `dangerouslySetInnerHTML`, `href` ou `src` vindos do arquivo; regra verificada por script (lint simples em CI);
- teste com fixtures hostis (arquivo gigante, `__proto__`, tipos trocados, strings de 10 MB, HTML em nomes) além de "importação inválida".
*Correção sugerida:* listar isso no ARCHITECTURE seção 9 e na seção 14.

**G4. Cadeia de suprimentos e workflow de Pages sem requisitos de segurança.** O texto diz "ações fixadas por versão" e "lockfile + `npm ci`", o que é insuficiente: tags de ações são mutáveis e `npm ci` executa scripts de instalação. Faltam:
- `permissions: contents: read` no topo de cada workflow; no `pages.yml`, `pages: write` e `id-token: write` **só no job de deploy**, com o job de build só leitura;
- ações fixadas por **SHA de commit** (com comentário da versão);
- `npm ci --ignore-scripts` onde possível; `npm audit` e Dependabot (versões e alertas) ligados; verificar a licença e a reputação de cada pacote antes do "sim" (D-42);
- nunca usar `pull_request_target` nem executar código de PR externo com token de escrita; ci.yml em `pull_request` com token somente leitura;
- deploy só a partir de `main`; como D-30 permite mesclar sem revisão da pessoa, proteger `main` (PR obrigatório, checks verdes) e ligar **secret scanning/push protection** (gratuitos em repositório público, **Hipótese** a confirmar) e 2FA na conta;
- Playwright baixa binários de navegador: fixar versão e rodar só em CI sem segredos.
*Correção sugerida:* acrescentar essa lista à seção 13 e ao R10; mudanças em branch protection/secrets são restritas e exigem "sim" na hora.

**G5. Voz: a única saída de dados não tem controles de privacidade definidos.** A exceção está declarada (RN-70, R2), mas a arquitetura não impõe: (a) aviso **antes do primeiro uso** de cada sessão/aparelho dizendo que o áudio pode ir ao fabricante do navegador, com consentimento por toque (não é base legal universal; aqui é só transparência e controle), (b) ditado só por toque, nunca em escuta contínua, `continuous = false`, parar no `onend`, (c) com D-43 pendente, o padrão de projeto deve ser **local primeiro** e, se só houver serviço em nuvem, mostrar o aviso e deixar a digitação em primeiro plano; (d) nunca persistir áudio nem a transcrição bruta além do campo editável (o texto digitado já fica como item só se a pessoa confirmar), (e) a permissão de microfone é por origem (ver G1).
*Correção sugerida:* acrescentar à seção 11 e fechar D-43 antes da construção da voz.

**G6. "Apagar tudo" não cobre todos os cenários de falha.** A seção 8 apaga os dois bancos, mas: (a) `indexedDB.deleteDatabase` fica **bloqueado** se outra aba mantiver conexão aberta; falta tratar `onblocked`/`onversionchange` e exigir fechar conexões (a aba escritora fecha antes; avisar outras abas); (b) falta verificar o sucesso e mostrar erro honesto se não apagar; (c) estado em memória (histórico de desfazer, store) deve ser descartado; (d) qualquer outra chave de armazenamento (localStorage/sessionStorage, se existir) e entradas do Cache Storage com dados devem ser listadas — o texto afirma que o cache não tem dados da pessoa: manter como regra testada; (e) o app **não** consegue revogar permissão de notificação/microfone nem apagar arquivos de exportação já baixados: a tela 24 deve dizer isso; (f) zerar o badge do ícone e desregistrar avisos pendentes.
*Correção sugerida:* detalhar o fluxo e o teste E2E "apagar com duas abas abertas".

## Problemas menores

**M1. SW e cache.** O SW é cache-first; garantir `register(..., { updateViaCache: 'none' })` e que o `sw.js` não fique preso no cache HTTP do Pages (o Pages envia `Cache-Control` próprio, **Hipótese**). Responder apenas GET de mesma origem dentro do escopo; nunca cachear respostas de outras origens; mensagens `postMessage`/`SKIP_WAITING` aceitas só de clientes do mesmo escopo e com tipo validado.

**M2. Notificação e tela de bloqueio.** O texto do aviso (nome do tipo/atividade) aparece na tela de bloqueio. Oferecer opção "texto genérico" (ex.: "Você tem itens pendentes") e usar como padrão; o nome do tipo é dado pessoal.

**M3. Segredos.** Sem segredo no design: correto. Tornar verificável: `gitleaks` ou o secret scanning do GitHub em CI, `.gitignore` para `.env`, exportações (`rotinafacil-*.json`) e `local/`; regra "nenhuma chave, token ou URL com credencial no repositório". O `appVersion` com hash do commit é aceitável.

**M4. Dados pessoais reais em repositório público.** O repositório é público (D-24). A seção 6 prevê "frases reais da pessoa (20 ou mais)" para H3 e o ARCHITECTURE prevê fixtures de semana: **frases reais e exportações reais não podem ser commitadas**; manter fora do Git (`local/` ignorada) e usar só dados fictícios no repositório. Cuidado também com prints e logs de CI.

**M5. LGPD (uso pessoal).** Hipótese (não é parecer jurídico): o tratamento por pessoa natural para fins exclusivamente particulares e não econômicos fica fora da LGPD (art. 4º, I; fonte oficial a conferir em planalto.gov.br antes de citar). Isso vale enquanto só a própria pessoa usa e nenhum dado chega ao autor. Se outras pessoas passarem a usar o app público, o autor continua sem receber dados (sem backend), mas convém: nota de privacidade curta no app (o que fica no aparelho, voz como exceção, GitHub vê o IP no acesso ao Pages) e reavaliar se surgir qualquer coleta. Registrar essa análise (ou o ponto de reavaliação) no ADR.

**M6. Arquivo exportado em texto claro.** O JSON contém a agenda e fica em Downloads/nuvem do aparelho sem criptografia. Aceitável para o escopo; avisar na tela 16 e no texto de privacidade; criptografia opcional fica fora do MVP (registrar como não feito).

**M7. Dados no IndexedDB não cifrados.** Aceito (ameaça de aparelho comprometido fora do escopo); declarar em uma linha para não sugerir proteção que não existe.

**M8. Permissions-Policy e `frame-ancestors` indisponíveis.** Já tratado em R4; acrescentar que `Permissions-Policy` (relevante para `on-device-speech-recognition`) também depende de cabeçalho e não funciona em `<meta>`.

**M9. Atribuição e licença de ícones.** SVGs copiados do Font Awesome Free (CC BY 4.0): conferir que nenhum SVG com script ou `<style>` externo entra; revisar os arquivos copiados como código (sem `<script>`, `onload`, `href` externo).

**M10. Fatos a confirmar antes de afirmar.** Itens marcados Hipótese neste documento (secret scanning gratuito em repositório público, `Cache-Control` do Pages, comportamento de `style` com Preact sob CSP) devem ser verificados em fonte oficial na construção; nenhum foi verificado nesta revisão.

## Tabela de resolução (2026-12-20, `software-architecture`)

Documentos corrigidos: `ARCHITECTURE.md`, `adr/ADR-0001..0004`, `diagrams/*.drawio`. D-43 agora confirmada. Fatos conferidos em fonte oficial em 2026-12-20 (GitHub Docs, MDN, npm Docs, Planalto); o que não pôde ser conferido segue como hipótese no texto.

| ID | Estado | Resolução |
|---|---|---|
| G1 | Aceito pelo usuário | ARCH §13 (R13), §8 e ADR-0003: regra de não hospedar outro conteúdo, prefixo `rf-` em bancos/caches/canal/lock/chaves, leitura defensiva e mensagens não destrutivas, domínio próprio como saída. Risco residual não elimina sem origem separada: **aguarda a pessoa (D-46, pendente)** |
| G2 | Resolvido | ARCH §10: CSP com `base-uri 'none'`, `form-action 'none'`, `object-src 'none'`, `frame-src 'none'`, sem `data:`; `<meta name="referrer">`; CSP gerada no build como primeiro do `<head>` com teste; E2E de `securitypolicyviolation`; sem `style` inline; SW sem CSP registrado como hipótese com SW mínimo; clickjacking registrado e mitigação barata |
| G3 | Resolvido | ARCH §9: `File.size` antes de ler, limites de profundidade/nós/listas/strings, chaves proibidas, lista de permissão com objetos novos, enumerações fechadas, ids/minutos/datas, `check-sinks.mjs` e fixtures hostis listadas |
| G4 | Resolvido | ARCH §13, ADR-0003: `contents: read` no topo, `pages: write`/`id-token: write` só no deploy (Fato GitHub Docs), ações por SHA (Fato), `npm ci --ignore-scripts` (Fato npm Docs), audit, Dependabot, sem `pull_request_target`, proteção da `main` e secret scanning (grátis em repositório público, Fato; push protection = hipótese) como ações restritas, Playwright fixo e sem segredos, R10 atualizado |
| G5 | Resolvido | ARCH §11: local primeiro (D-43), `install()` só por toque, aviso prévio por toque quando for serviço, aceite por aparelho e refeito se o motor mudar, `continuous = false`, parar no `onend`, só por toque, nada persistido, permissão por origem |
| G6 | Resolvido | ARCH §8 "Apagar tudo": só a escritora, aviso às abas, `blocked` com tempo e erro honesto (Fato MDN), verificação por `oldVersion === 0`, limpeza de estado, badge e avisos, Cache Storage só com arquivos do app (testado), limites declarados para a tela 24, E2E com duas abas |
| M1 | Resolvido | ARCH §10: `updateViaCache: 'none'` (Fato MDN), só GET de mesma origem, nada de outra origem cacheado, `SKIP_WAITING` só de cliente do escopo; `Cache-Control` do Pages segue hipótese |
| M2 | Resolvido | ARCH §11: texto genérico como padrão proposto; **D-47 pendente** |
| M3 | Resolvido | ARCH §13: secret scanning, `.gitignore` (`.env*`, `local/`, exportações), regra de nenhuma credencial no repositório |
| M4 | Resolvido | ARCH §6, §13: frases reais e exportações reais fora do Git (`local/`), fixtures só fictícias, cuidado com prints e logs |
| M5 | Resolvido | ARCH §16: LGPD art. 4º, I conferido no Planalto (Fato); cobertura do uso atual é hipótese; ponto de reavaliação registrado; ADR-0003 item 8. Não é parecer jurídico |
| M6 | Resolvido | ARCH §9, §16: arquivo em texto claro e aviso na tela 16; criptografia fora do MVP e não feita |
| M7 | Resolvido | ARCH §16: IndexedDB não cifrado declarado |
| M8 | Resolvido | ARCH §10: `Permissions-Policy` e `frame-ancestors` indisponíveis (hipótese de Pages sem cabeçalhos); R4 atualizado |
| M9 | Resolvido | ARCH §13: `check-icons.mjs` falha com `<script>`, `<style>`, `<foreignObject>`, `on*`, `href` externo |
| M10 | Resolvido | ARCH §13, §18, §19: fatos conferidos hoje com fonte e data; os não conferidos listados como hipótese (cabeçalhos do Pages, Dependabot, push protection, `style` do Preact sob CSP) |
