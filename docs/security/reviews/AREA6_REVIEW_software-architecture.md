# Revisão da Área 6 (segurança e privacidade) — software-architecture

> Revisor: `software-architecture` · 2026-12-20 · Escopo: `docs/security/SECURITY_REQUIREMENTS.md` e `docs/security/LGPD_COMPLIANCE_ASSESSMENT.md`, lidos contra `AREA_HANDOFF.md`, `USER_DECISIONS.md`, `ARCHITECTURE.md` (seções 8 a 13) e `DATA_MODEL.md`. Nenhum documento foi editado. Nenhuma fonte externa foi relida: o que cito como "Fato" já vem dos documentos; o resto é leitura de texto.

## Veredito
Base boa: requisitos numerados, verificação por requisito, rótulos Fato/Hipótese, ações restritas (SEC-22, SEC-25, domínio próprio) sinalizadas, LGPD sem pretensão de parecer, sem controle inventado para Pages sem cabeçalhos (meta CSP, checagem de iframe, sem `frame-ancestors`). Há 6 problemas graves de coerência ou viabilidade e 12 menores.

## Problemas graves

**G1. Cópia de segurança interna contradiz o direito de eliminação e a retenção declarada.**
- LGPD seção 3 diz que "remoção individual de itens" atende a eliminação. ARCH 8 (passo 5.iii) mantém a cópia "até a próxima migração", e DATA_MODEL passo 8 cria cópia a cada importação. Item apagado, ou agenda antiga substituída por importação, continua legível na cópia por tempo indefinido (no MVP v1 não há "próxima migração").
- LGPD seção 5 e SEC-31 tratam isso como "aceitável" sem decisão da pessoa e sem requisito SEC. Só "apagar tudo" remove a cópia.
- Corrigir: SEC novo (expirar a cópia após migração ou importação confirmada, ou ao fechar o fluxo com sucesso), ou aceite explícito como decisão D-xx; texto na tela 24 e na 16; ajustar a tabela LGPD. A mudança de arquitetura é da Área 4, o requisito é da Área 6.

**G2. SEC-11 exige algo tecnicamente impossível como está escrito.**
- "Cópia de segurança e substituição numa transação": a cópia vive em outro banco (`rf-rotinafacil-backup`) e uma transação IndexedDB não cobre dois bancos. DATA_MODEL passo 8 repete a ambiguidade.
- O teste "falha injetada no meio" não consegue provar o que o requisito afirma. Faltam os estados: cópia gravada e substituição falhou; substituição concluída e cópia sobra.
- Corrigir: reescrever como "cópia gravada e conferida; depois substituição em uma transação do banco principal; falha na substituição deixa o banco principal intacto". Dizer qual formato a cópia de importação usa (o registro de migração tem `fromVersion`/`targetVersion`). Atualizar o teste.

**G3. "Apagar tudo" (SEC-28) não cobre os casos em que mais falha.**
- Ordem principal e depois cópia: se a segunda ficar `blocked`, o principal já foi apagado e a pessoa vê "não foi possível apagar tudo" com o app já vazio, e a remoção pendente roda depois sozinha, quando a aba fechar. Sem estado nem texto definidos.
- Só a escritora apaga, e a escritora depende de Web Locks (hipótese, R12). Aba escritora travada, em segundo plano ou congelada impede o direito de apagar. Falta o fallback.
- Na tela de recuperação de migração e com `NEWER_SCHEMA`, o app não chega à tela 24. Não há caminho de apagar nesses estados.
- Corrigir: SEC-28 com (a) ordem e mensagem para falha parcial (por exemplo, apagar a cópia primeiro, ou registrar "apagar pendente" e repetir ao abrir), (b) política de escritor travado, (c) "Apagar" também na tela de recuperação, (d) texto "Limpar dados do site" do navegador como última saída, junto de SEC-29. Cobrir (a) e (c) no E2E.

**G4. Rótulo "reconhecimento no aparelho" e ausência de aviso se apoiam em hipótese não verificada.**
- SEC-16 e ARCH 11 passo 1 mostram "no aparelho" e dispensam o aviso quando `processLocally`/`pt-BR` estão disponíveis. A própria LGPD seção 2 diz que isso é hipótese (V4, não executado). Afirmar ao usuário que o áudio não sai, sem verificação, é afirmação de privacidade não comprovada (regras absolutas 3 e 6).
- SEC-16 é B, mas sua verificação é um roteiro "não executado". Falta dizer o que vale até V4 ser feito.
- Corrigir: requisito de que, até V4 registrar evidência por navegador, o caminho local não dispensa o aviso, ou o rótulo diz "tentando no aparelho; pode usar o serviço do navegador". Registrar o resultado de V4 por navegador e versão.

**G5. SEC-22: o portão de qualidade pode ser contornado por quem o opera, e o primeiro deploy fica ambíguo.**
- D-30 deixa o agente mesclar sem revisão humana, usando credenciais do dono (administrador). Proteção da `main` só vira portão se também valer para administradores ("não permitir contornar"); o requisito não diz isso. Sem isso, "PR obrigatório e check verde" é convenção.
- O requisito B depende de ação restrita ainda sem "sim", e SEC seção 7 não diz que o primeiro deploy em produção é restrito por si (AUTONOMY). D-24/D-30 cobrem repositório, Pages e merge, não o primeiro deploy (ARCH 13 passo 4 diz "só quando a pessoa pedir").
- Corrigir: incluir "regra vale para administradores" e o texto de aprovação na tela de aprovação (quem, data, risco, rollback); declarar que o primeiro deploy pede "sim" próprio; dizer o que acontece com deploys seguintes (cada merge na `main` publica? aceito pela pessoa?). Verificar na construção que a regra existe; hoje é "não verificado".

**G6. Canais de exportação fora do mapa de dados e dos requisitos.**
- ARCH 8 (plano B no iPhone) prevê Web Share com arquivo e "copiar texto do JSON"; a tela de recuperação gera um despejo bruto `rotinafacil-raw`. Todos entregam a agenda inteira em texto claro, sem validador. Área de transferência e teclados com sincronização, ou o destino do compartilhamento, ficam fora do controle do app.
- Nem o mapa LGPD seção 2 nem SEC-26/27/33 os citam (o `.gitignore` cobre `rotinafacil-*.json`; o nome do despejo bruto não está definido). O texto de privacidade (D-52) seria incompleto.
- Corrigir: acrescentar as linhas ao inventário, ao aviso da tela 16 e ao padrão de nome/gitignore; SEC dizendo que esses caminhos só abrem por toque, com aviso, e nunca gravam nada.

## Problemas menores

- **M1.** Numeração: SEC-14 aparece antes de SEC-12 na seção 3.4; renumerar ou mover para a 3.1 (XSS/erros), onde T1 já o cita.
- **M2.** Estado desatualizado entre documentos: SEC e USER_DECISIONS dão D-46, D-47 e D-44/D-45 como confirmadas; ARCH 13 (R13, "até a pessoa responder... proposto") e o resumo da Área 4 no handoff ainda dizem pendentes. Alinhar (Área 4 e handoff) e citar a data da confirmação em SEC-06.
- **M3.** LGPD seção 1, hipótese (d): "a única saída possível é a voz" contradiz o próprio mapa (IP no GitHub, arquivo exportado em nuvem do aparelho, notificações). Reescrever como "nenhum dado chega ao autor".
- **M4.** Revogar o aceite da voz (LGPD seção 3) não tem requisito SEC; só há "refeito se o motor mudar". Acrescentar em SEC-16: Configurações apaga `kv/device.voiceConsent` e volta a perguntar.
- **M5.** Voz e offline: SEC-16 não diz o que acontece sem rede. O caminho local pode funcionar offline; "desabilitada sem rede" (ARCH 11 item 4, RN-70) vale só para o serviço do navegador. Explicitar para não bloquear o caminho local.
- **M6.** Sinalização de ação restrita incompleta: SEC-20 diz "Dependabot ligado" e SEC-25 "secret scanning" sem citar que mudar configuração do repositório é supervisionado ou restrito (ARCH 13; AUTONOMY: branch protection e secrets). SEC-26 deve dizer que 2FA é conferido pela pessoa e que a Factory não toca na conta.
- **M7.** Verificações fracas: SEC-06 (revisão manual, não há como automatizar sobre outros repositórios; deixar assim e dizer, com campo no checklist de release), SEC-24 (depende de SEC-25), SEC-27 (só nome de arquivo; não pega frase real em doc ou fixture), SEC-29 e SEC-33 (revisão de texto, sem critério). Dar critério objetivo: lista de frases obrigatórias na tela, ou teste E2E que procura os trechos.
- **M8.** SEC-05: o E2E usa iframe de mesma origem; o risco real é de origem cruzada. Testar também um quadro de outra origem (por exemplo, `127.0.0.1` contra `localhost`). Dizer que a checagem é mitigação parcial e não substitui `frame-ancestors` (indisponível em `<meta>`, hipótese).
- **M9.** SEC-19 e SEC-21: `npm ci --ignore-scripts` pode atrapalhar pacotes com passo de instalação (por exemplo, binários do Playwright e do esbuild); marcar como hipótese a validar no primeiro CI. A busca por `uses:` sem SHA deve admitir `uses: ./` local.
- **M10.** Rastreabilidade: SEC cita só ARCH/DATA_MODEL; não aponta NFR (NFR-08, NFR-10, NFR-15, NFR-17), RN-70, RN-72, RN-75 nem I-01..I-11. Acrescentar uma coluna ou nota. ASVS: SEC-33 em "V5 File Handling" não tem relação; trocar por SEC-11 e SEC-14. A lista "Não aplica" diz "WebRTC V17": ok.
- **M11.** LGPD fontes: dizer em qual ponto da página os arts. 16 e 18 foram lidos ("primeiros 100 mil caracteres"); se a leitura não os alcançou, rebaixar a "Hipótese". Eu não reabri a página. O art. 7º, V, e o art. 11, I, estão citados como orientação e são marcados corretamente como hipótese.
- **M12.** O app está público de fato (D-24, Pages sem restrição de acesso). D-53 diz "uso só pela própria pessoa" e depende de convenção. Registrar na LGPD que isso é compromisso e não controle, e que a nota "app pessoal e experimental" (D-52, pendente) é a única medida de reforço. Sem isso a hipótese do art. 4º, I, parece mais forte do que é.

## Conferido e sem problema
- Meta CSP, `<meta referrer>`, checagem de iframe e script de sinks são viáveis em Pages sem cabeçalhos; os documentos declaram o que fica sem cobertura (`frame-ancestors`, `Permissions-Policy`, CSP do `sw.js`).
- Ações restritas SEC-22, SEC-25 e domínio próprio estão sinalizadas; nada executado. Sem autenticação, MASVS, DAST e Trivy: justificado.
- Ameaças T1 a T12 têm requisito; não encontrei ameaça relevante sem cobertura além das de G6.

## Tabela de graves

| ID | Status | Resumo |
|---|---|---|
| G1 | Resolvido | SEC-34 novo (cópia temporária, alinhada a D-50, proposta pendente da pessoa); SEC-11, SEC-31 e T9 ajustados; LGPD seções 2, 3 e 5 reescritas: sem D-50 a retenção exige aceite explícito. Mudança de arquitetura continua da Área 4 (já em ARCH 8 passo 7). |
| G2 | Resolvido | SEC-11 reescrito em duas fases (cópia gravada e conferida; depois substituição numa transação do banco principal), formato do registro da cópia indicado, 4 testes por estado de falha. |
| G3 | Resolvido | SEC-28 com (a) apagar a cópia primeiro e marca rf.erasePending com repetição ao abrir, (b) política de escritora travada, (c) Apagar também na recuperação e em NEWER_SCHEMA, (d) Limpar dados do site como última saída; E2E ampliado; SEC-29 declara a última saída. |
| G4 | Resolvido | SEC-16: até V4 registrar evidência por navegador e versão, o caminho local não dispensa o aviso e o rótulo é cauteloso; LGPD seção 2 alinhada. M4 (revogar aceite) e M5 (voz local offline) incluídos. A UX (Área 3) deve alinhar o rótulo. |
| G5 | Resolvido | SEC-22: regra vale para administradores; primeiro deploy é ação restrita com sim próprio; deploys seguintes publicam a cada merge, aceitos no primeiro sim; confirmação no momento mesmo com D-24; verificação obrigatória; lacuna 4 e SEC-20 atualizadas (M6). |
| G6 | Resolvido | SEC-35 novo e linha na seção 1, T13 no STRIDE; LGPD seção 2 ganha compartilhar, texto copiado e despejo bruto; SEC-27 cobre o nome rotinafacil-raw; SEC-33 inclui os canais. |

Menores tratados em 2026-12-20: M1 (SEC-14 movido para 3.1), M2 (D-44 a D-47 confirmadas em ARCH 13, 16 e no handoff), M3 e M12 (LGPD 1), M6, M7 (critérios por teste E2E de frases), M8 (iframe de outra origem), M9 (hipótese de ignore-scripts, uses: ./), M10 (nota de rastreabilidade e ASVS), M11 (arts. 16 e 18 rebaixados a hipótese). Não editados: nenhuma decisão, .factory nem readiness.json.
