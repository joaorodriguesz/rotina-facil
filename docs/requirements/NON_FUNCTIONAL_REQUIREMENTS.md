# Requisitos não funcionais — RotinaFácil

> Departamentos: `software-architecture`, `sre-operations` e `security-privacy` · Criado em 2026-12-20 · Preenchido na Área 3 (parte não funcional)
> Restrições da pessoa (`docs/readiness/USER_DECISIONS.md`, confirmadas): D-01 PWA mobile-first, D-02 gratuito, D-04 IA local offline, D-05 dados só no aparelho, D-06 voz por Web Speech com digitação sempre disponível, D-10 risco de perda aceito com exportar/importar, D-28 limites, D-31 (versões e orçamento de tamanho) e D-32 (WCAG 2.2 AA e apagar todos os dados), D-38 (subrotina e lembretes, com notificação degradada aceita sem push) e D-39/D-40 (interface). D-07 (hospedagem GitHub Pages) está como alterada e D-24 aprova o repositório público. Todas essas decisões estão confirmadas.
> Fontes: `docs/discovery/PRD.md` (seção de NFR resumida e RF-xx), `docs/requirements/BUSINESS_RULES.md` (RN-xx).

## Convenções
- **Fato** = dito/confirmado pela pessoa ou documentado em fonte oficial (marcado com a fonte). **Hipótese** = alvo de projeto ainda não medido. **Desconhecido** = depende de medição no aparelho.
- **Nenhum benchmark foi medido até hoje.** Todas as metas numéricas de tempo e tamanho são alvos de projeto; falha em meta marcada "não bloqueante" é registrada com o valor medido e a pessoa decide.
- **Aparelho de referência (fato, PRD):** Android de entrada com Chrome estável atual, viewport de 360 px. Todo relatório de teste registra modelo, versão do Android e do Chrome, e a data. **Bloqueio:** o modelo é desconhecido; sem ele nenhuma medição de NFR-01..NFR-04 é válida (registrar o aparelho antes de medir).
- Contexto: uso pessoal, 1 usuário, sem backend. Por isso não há requisitos de escala, concorrência entre usuários, SLA de servidor, multi-tenancy, backup em nuvem nem RPO/RTO de servidor (ver NFR-18).

## Resumo

| ID | Categoria | Requisito | Meta mensurável | Como verificar | Natureza |
|---|---|---|---|---|---|
| NFR-01 | Desempenho | Interpretar uma frase | Mediana < 200 ms no cenário abaixo | Medição de 10 execuções no aparelho de referência | Hipótese, não bloqueante |
| NFR-02 | Desempenho | Montar/propor a semana | Mediana < 1 s com 15 fixos, 10 atividades, 30 sessões | Idem; mesmo cenário em fixture versionada | Hipótese, não bloqueante |
| NFR-03 | Desempenho | Resposta da interface | Toque a atualização visual (abrir dia, trocar semana) < 100 ms com 100 sessões na semana | Medição no aparelho de referência (Performance do Chrome) | Hipótese, não bloqueante |
| NFR-04 | Desempenho | Tamanho e primeiro carregamento | Orçamento de tamanho a ser fixado pela arquitetura; o relatório registra o tamanho medido. Sugestão inicial: até 500 KB transferidos comprimidos no primeiro carregamento (sem a fonte do navegador) | Medição do build de produção | Orçamento confirmado (D-31, 500 KB comprimidos, não bloqueante); o tempo/tamanho medido segue desconhecido |
| NFR-05 | Offline/PWA | Funcionar sem rede | 100% dos fluxos RF-01, RF-03 a RF-19, RF-21 a RF-29 offline (inclui subrotina e lembrete com relógio do aparelho); voz (RF-02 e voz da subrotina, RF-26) excluída | Teste automatizado com offline simulado + teste manual em modo avião | Fato (meta do PRD) |
| NFR-06 | Offline/PWA | Atualização do app | Aviso "Nova versão disponível: atualizar"; troca só por toque ou ao reabrir; nunca recarrega no meio de uma edição | Teste com duas versões publicadas | Fato (RN-74) |
| NFR-07 | Compatibilidade | Navegadores | Ver seção própria | Matriz de testes | Confirmado (D-31: 2 últimas versões principais estáveis no dia do teste); desempenho não medido |
| NFR-08 | Acessibilidade | WCAG 2.2 nível AA | Ver seção própria | Auditoria automatizada + roteiro manual | Meta confirmada (D-32); ainda não auditado |
| NFR-09 | Privacidade | Dados só no aparelho | Zero requisições de rede com dados da pessoa; exceção única: voz | Inspeção de rede nos fluxos principais | Fato (D-05, RN-70) |
| NFR-10 | Segurança | Superfície de ataque do cliente | CSP restritiva, sem scripts de terceiros, sem eval, importação validada | Revisão de cabeçalhos/meta, testes de importação inválida e teste de "apagar todos os dados" (inclui subrotina e lembretes, RN-84) | Hipótese (apagar dados: confirmado em D-32) |
| NFR-11 | Confiabilidade | Integridade dos dados locais | Gravação atômica por ação; migração com cópia; nenhuma perda silenciosa | Testes de falha injetada | Fato (RN-74, RN-75) |
| NFR-12 | Exportar/importar | Backup manual confiável | Exportar e importar reproduzem o estado idêntico | Teste de ida e volta, incluindo itens de subrotina e configurações de lembrete (RN-84) | Fato (RF-17, RN-71, RN-84) |
| NFR-13 | i18n | pt-BR | Textos, datas e números em pt-BR; 24 h; semana começa na segunda | Revisão e testes de formatação | Fato (D-17) |
| NFR-14 | Observabilidade | Sem telemetria | Diagnóstico local apenas | Inspeção de rede + tela de diagnóstico | Fato (PRD) |
| NFR-15 | Manutenibilidade/testabilidade | Núcleo puro e testável | Ver seção própria | Cobertura e acceptance | Hipótese |
| NFR-16 | Limites | Limites de quantidade | D-28 / RN-73; até 30 itens de subrotina por tipo (RN-77) | Testes de limite | Hipótese (D-28 confirmada como regra) |
| NFR-17 | HTTPS e hospedagem | Contexto seguro | Ver seção própria | Verificação no ambiente publicado | Fato (MDN) + D-07; requisitos do Pages (HTTPS, subcaminho, cabeçalhos): a verificar na documentação oficial, não consultada em 2026-12-20 |
| NFR-18 | Custo e operação | Custo e disponibilidade | R$ 0 recorrente; sem servidor próprio | Revisão de arquitetura | Fato (D-02) |
| NFR-19 | Lembretes e notificações | Lembrete da subrotina (RF-27, RF-29, RN-80, RN-82), **sem push** (exigiria servidor, contra D-02/D-05) | Com o app aberto: no máximo 1 lembrete por intervalo (15/30/45/60 min) por tipo, disparado com atraso máximo de 1 min (hipótese); nunca durante edição de formulário; sem permissão, sem suporte ou app fechado: degrada para faixa no app e badge, nunca falha silenciosa | Teste com relógio injetável (NFR-15) + roteiro manual no aparelho de referência e no iPhone instalado e não instalado; Notification API, service worker e badge a verificar na documentação oficial na construção | Degradado aceito pela pessoa (D-38); precisão e suporte são hipóteses não medidas |
| NFR-20 | Subrotina offline, limites e dados | Itens de subrotina (RF-25..RF-29, RN-77..RN-84) | 100% offline (inclui lembrete); até 30 itens por tipo, 31º recusado com aviso; contam para o armazenamento (RN-84); entram na exportação/importação (NFR-12) e são apagados por "apagar todos os meus dados" (NFR-10) | Testes de limite (30 e 31), ida e volta de exportação e teste de apagar com subrotina preenchida | Fato (RN-77, RN-84, D-32, D-38) |

## Detalhamento

### Desempenho (NFR-01 a NFR-04)
- **Cenário-padrão de medição:** 15 fixos, 10 atividades, 30 sessões na semana (PRD). Também medir o cenário de limite (NFR-16) para registrar a degradação; sem meta nele, apenas registro.
- Medir mediana de 10 execuções após 1 execução de aquecimento descartada, no build de produção, aparelho de referência, sem outros apps abertos. Registrar valores e modelo.
- Pior caso: a proposta é gulosa e determinística (D-29); a complexidade esperada é baixa para os limites de D-28, mas isso é **hipótese** até medir.
- Execução longa do interpretador ou da proposta não pode travar a interface por mais de 100 ms contínuos (hipótese); se a medição mostrar travamento, mover para Web Worker (decisão da arquitetura, ADR).
- Meta de tamanho inicial (NFR-04) e fonte: nenhuma fonte externa; é valor proposto por esta área, não medido.

### Offline e PWA (NFR-05, NFR-06)
- **Service worker** pré-armazena em cache todos os recursos do app na instalação (app shell completo, inclusive o interpretador e ícones), de modo que o app abra em modo avião após o primeiro carregamento. Estratégia de cache versionada por build; versões antigas são removidas na ativação.
- **Manifesto** com nome, ícones (incluindo máscara/maskable), `display: standalone`, `start_url` e `scope` coerentes com o subcaminho do GitHub Pages (ex.: `/rotina-facil/`). Verificável com auditoria de instalabilidade do Chrome.
- **Atualização (RN-74):** o novo service worker fica em espera; o app avisa e só chama a ativação por toque da pessoa ou ao reabrir. Não usar ativação forçada que recarregue a tela no meio de uma edição. A tela mostra a versão do app.
- **Migração de dados** só depois da troca de versão, com cópia de segurança; falha mantém dados e versão anterior e oferece exportar (RN-74).
- **Sem rede após o primeiro carregamento:** o primeiro carregamento exige rede (fato inerente); o app mostra estado claro se a instalação do cache falhar.
- **Armazenamento persistente:** o app pede `navigator.storage.persist()` quando disponível e mostra o resultado em "Meu uso" (o pedido não garante a concessão; Safari, Chrome e outros decidem por heurística própria: fato de MDN, reconfirmar na construção).
- **Safari iPhone (fato do PRD, MDN, reconfirmar):** dados de site não instalado podem ser apagados após cerca de 7 dias sem uso; mitigação em RF-24, RN-72 e RN-76 (lembrete de exportar a cada 2 semanas e convite de instalação).

### Compatibilidade (NFR-07)
| Alvo | Nível de suporte | Verificação |
|---|---|---|
| Chrome Android estável atual, 360 px (aparelho de referência) | **Suportado e medido**: desempenho, offline, voz, instalação | Suíte completa + manual |
| Safari iPhone recente (iOS atual e anterior sugerido) | **Suportado com ressalvas**: compatibilidade e armazenamento, sem meta de desempenho; voz depende do navegador | Roteiro manual de compatibilidade; sem automação no CI |
| Chrome/Edge/Firefox desktop atuais | **Suportado para uso e desenvolvimento**; layout adapta de 360 px a telas largas sem quebra horizontal | Suíte automatizada em Chromium; verificação manual dos demais |
| Navegadores antigos e outros | Não suportados; o app detecta falta de IndexedDB ou de service worker e mostra mensagem clara em vez de falha silenciosa | Teste com recurso desativado |

- Definição de "atual/recente" por versão mínima numérica fica pendente (D-31). Não afirmar suporte de Firefox/Safari a recursos específicos sem consultar a documentação na construção.
- Web Speech API: disponibilidade limitada e variável por navegador (Área 1); a voz só aparece quando o navegador oferece; sem ela, a digitação é completa (D-06).
- Viewport: sem rolagem horizontal de 320 px (hipótese: reflow WCAG) até desktop largo; orientação não bloqueada.

### Acessibilidade (NFR-08)
Meta: **WCAG 2.2 nível AA** (a verificar; ainda não auditado). Critérios verificáveis (PRD estendido):
- Contraste de texto >= 4,5:1 e de componentes de interface >= 3:1, calculado para **todas as cores de tipos** nos modos disponíveis.
- Informação nunca só por cor: ícone, padrão ou texto também (tipo, prioridade, "travada", "Não coube").
- Todo controle com nome acessível: auditoria automatizada (ex.: axe) sem itens "sem nome" nem violações sérias/críticas nas telas do MVP.
- Alvos de toque >= 44 px (PRD, mais exigente que o mínimo AA de 24 px do WCAG 2.2 em 2.5.8).
- Toda ação de arrastar tem alternativa por toque simples e teclado (WCAG 2.2 em 2.5.7).
- Texto aumenta até 200% sem perda de função; reflow em 320 px sem rolagem em duas dimensões; texto mínimo de 12 px (PRD).
- Foco visível e ordem de foco lógica; navegação completa por teclado no desktop; foco não obscurecido por barras fixas (2.4.11).
- Mensagens de erro e avisos (arredondamento, "Não entendi") anunciados a leitores de tela (regiões com papel adequado).
- Respeitar `prefers-reduced-motion` e preferência de tamanho de fonte do sistema.
- Verificação: auditoria automatizada em CI + roteiro manual com TalkBack no aparelho de referência (VoiceOver no iPhone como verificação de compatibilidade). Automação cobre só parte do WCAG; conformidade total não é afirmada sem o roteiro manual.

### Privacidade e segurança (NFR-09, NFR-10)
- **Dados só no aparelho (D-05):** nenhum dado de agenda, texto digitado ou tarefa é enviado a servidor. Verificação: inspeção das requisições de rede em cada fluxo; só aparecem os arquivos estáticos do app e as verificações de nova versão.
- **Exceção única (RN-70, D-06):** a voz pode enviar áudio ao servidor do fabricante do navegador (comportamento do navegador, fora do controle do app). Aviso claro na primeira utilização, antes de ativar o microfone; permissão negada ou sem rede cai em digitação. O texto transcrito passa pelo mesmo interpretador local.
- **Sem telemetria, sem rastreadores, sem cookies de terceiros, sem fontes ou scripts de CDN externos** (tudo servido do próprio app, para funcionar offline). Sem chave de API nem secrets no código ou no repositório público (D-24).
- **LGPD (hipótese de enquadramento):** uso pessoal por pessoa natural, sem tratamento por terceiros; a LGPD tende a não se aplicar a tratamento para fins exclusivamente particulares e não econômicos (art. 4 da Lei 13.709). Isso não é parecer jurídico: **hipótese** a confirmar caso o produto seja distribuído a outras pessoas. Mesmo assim, o projeto se comporta como se aplicasse (minimização, transparência, exclusão).
- **Controle da pessoa (D-32, confirmada):** botão "apagar todos os meus dados" (tela 24, em Exportar e importar) com confirmação forte (digitar APAGAR), foco inicial em Cancelar e sugestão de exportar antes. Apaga rotina, subrotinas, tarefas, tipos, configurações e lembretes agendados (RN-84); não há desfazer; ao fim o app volta às Boas-vindas.
- **Superfície de ataque do cliente:** CSP restritiva (sem inline/eval); sem `innerHTML` com texto da pessoa (evitar XSS, inclusive vindo de arquivo importado); importação valida esquema, tipos, limites e tamanho do arquivo antes de gravar e nunca executa conteúdo (RN-71). Cabeçalhos de segurança dependem do host: GitHub Pages não permite configurar cabeçalhos HTTP próprios (hipótese a verificar na documentação oficial); usar `<meta http-equiv>` para CSP quando possível, ciente de que meta não cobre todas as diretivas.
- **Repositório público (D-24):** o código e a documentação são públicos; os dados da pessoa nunca entram no repositório nem em fixtures (fixtures usam dados fictícios).
- **Isolamento por origem:** os dados ficam atrelados à origem do site (usuário em `joaorodriguesz.github.io`); outras páginas na mesma origem de usuário do GitHub Pages poderiam compartilhar a origem. Hipótese de risco a revisar pela arquitetura (ex.: não hospedar outros apps na mesma origem; não gravar dado sensível em `localStorage` sem necessidade).

### Confiabilidade e integridade dos dados locais (NFR-11)
- **Atomicidade (RN-75):** cada ação da pessoa é uma única transação; ou entra inteira ou não entra. Teste: injetar falha no meio da gravação e verificar que o estado anterior permanece.
- **Múltiplas abas (RN-75):** a segunda aba/janela avisa e fica somente leitura até recarregar. Teste com duas abas.
- **Versão do esquema e migração (RN-74):** campo de versão do esquema no armazenamento; migração com cópia de segurança antes; falha mantém dados.
- **Cota de armazenamento:** erro de cota ou de gravação é mostrado claramente e nunca descartado em silêncio; o app oferece exportar. Estimativa de uso é mostrada em "Meu uso" quando `navigator.storage.estimate()` existir (hipótese; reconfirmar).
- **Integridade referencial:** não existe sessão ou fixo apontando para tipo removido (RF-12 exige migrar para outro tipo); validação em teste de propriedade sobre dados gerados (hipótese de técnica).
- **Perda por limpeza do navegador ou troca de aparelho:** risco aceito (D-10); mitigação em NFR-12.
- **Disponibilidade:** a do próprio aparelho após o primeiro carregamento; do host (GitHub Pages) só afeta primeira instalação e atualização. Sem SLA próprio; **RPO** = intervalo desde a última exportação da pessoa (lembrete a cada 2 semanas, RN-72); **RTO** = tempo de importar o arquivo (alvo: < 1 min em limite de dados, hipótese a medir). Backup só manual, sem nuvem. **Atenção:** no iPhone com o app não instalado, os dados podem sumir em cerca de 7 dias sem uso (RN-76), antes do prazo de 14 dias do lembrete; nesse caso o RPO efetivo pode ser menor que o declarado (mitigação: convite de instalação).

### Exportar e importar (NFR-12)
- Formato JSON com `schemaVersion` 1 (PRD); inclui tudo (fixos, atividades, semanas, tarefas, tipos, itens de subrotina, configurações de lembrete e demais configurações) e nada além disso.
- **Ida e volta:** exportar, limpar tudo e importar reproduz estado equivalente (teste automatizado e manual).
- **Importação segura (RN-71):** valida antes de gravar; arquivo inválido ou com valor fora da grade é recusado com mensagem; nenhuma gravação parcial; antes de substituir dados existentes, confirmação e cópia automática do estado atual.
- **Compatibilidade futura:** importar versão de esquema mais antiga migra; versão mais nova que o app recusa com aviso.
- Tamanho de arquivo máximo aceito na importação: valor a fixar na construção (hipótese: poucos MB, derivado dos limites de D-28).
- Nome do arquivo com data (ex.: `rotinafacil-AAAA-MM-DD.json`); sem dados sensíveis no nome.

### Internacionalização (NFR-13)
- Idioma único no MVP: **pt-BR** (fato). Datas `dd/mm`, 24 h, semana começa na segunda (D-17), fuso local do aparelho, sem multi-fuso.
- Textos separados do código em um único ponto (arquivo de mensagens) para facilitar revisão, mesmo sem outros idiomas; sem lógica de plural espalhada.
- Interpretador entende acentuação opcional, maiúsculas/minúsculas e variações do vocabulário fechado (RN-15, RN-34); testado pelo corpus `tests/fixtures/interpreter-corpus.pt-BR.json` (60+ frases).
- Horário de verão: o Brasil não o adota atualmente; mudança de fuso/relógio do aparelho não corrompe dados (datas guardadas por dia e hora locais, hipótese de modelagem a validar na arquitetura).

### Observabilidade sem telemetria (NFR-14)
- Nenhum dado sai do aparelho. Diagnóstico **local**: tela "Meu uso" mostra versão do app, versão do esquema, uso de armazenamento e se o armazenamento é persistente, data da última exportação, contadores locais de H2/H3 (D-08, D-25), e erros recentes (últimos N, texto sem conteúdo da agenda).
- Erros não tratados são capturados localmente (listener global) e mostrados com mensagem amigável e opção de copiar o diagnóstico para a pessoa colar numa Issue; **a pessoa decide o que compartilhar**.
- Sem serviço de logs, sem APM, sem alertas externos. Verificação: inspeção de rede (zero chamadas de telemetria).
- Medidas de desempenho (NFR-01 a NFR-03) são feitas em teste, não em campo.

### Manutenibilidade e testabilidade (NFR-15)
- **Interpretador e algoritmo de proposta** são módulos puros (sem acesso a DOM, relógio ou armazenamento diretos), atrás de interface trocável (D-04); relógio e semente injetáveis para testes determinísticos (D-29).
- **Camadas:** interface, regras de negócio, interpretador e armazenamento separados; regras fora dos componentes de tela.
- **Testes:** unitários das regras RN-xx (cada regra Confirmada tem ao menos 1 teste referenciando o ID); corpus de frases do interpretador; testes de ponta a ponta com offline simulado; auditoria de acessibilidade automatizada. A meta de cobertura de linhas do núcleo (interpretador, proposta, validação de importação) é **hipótese**: >= 80%; sem meta global.
- **Dependências:** mínimo possível (política de simplicidade); toda dependência nova exige "sim" da pessoa; licenças compatíveis com repositório público (verificar na adição).
- **Rastreabilidade:** testes e commits citam RF/RN/NFR.
- **Documentação sincronizada:** mudança de comportamento atualiza PRD/RN/NFR no mesmo PR.

### Limites (NFR-16)
Limites de D-28 / RN-73 (hipóteses para desempenho e cota): texto de entrada 1 a 2000 caracteres e até 50 itens por interpretação; 60 fixos; 40 atividades; 100 sessões por semana; 1000 tarefas ativas; 156 semanas materializadas; **30 itens de subrotina por tipo** (RN-77; 31º recusado com aviso; contam para o armazenamento, RN-84). Ao atingir: aviso e oferta de exportar/remover; nunca descarta em silêncio. Verificação: teste de limite para cada valor (na borda e uma unidade acima) mais medição de desempenho no cenário de limite (NFR-01/02, registro apenas).

### HTTPS e hospedagem (NFR-17)
- **Fato (MDN, PRD):** service worker, instalação do PWA e Web Speech exigem contexto seguro (HTTPS ou localhost). O GitHub Pages serve HTTPS (D-07); confirmar na documentação oficial, na hora, os requisitos de plano e visibilidade do repositório (D-07 e D-24 aceitam repositório público).
- Requisitos: publicação apenas por HTTPS, com redirecionamento do HTTP; sem conteúdo misto; `start_url`/`scope`/caminhos relativos corretos para o subcaminho `/rotina-facil/`; roteamento por hash ou fallback de 404 estático (GitHub Pages não faz reescrita de rota, hipótese a verificar).
- O deploy em si (criar o repositório, ativar o Pages) é ação restrita; a Factory ainda não executa deploy (v0.6.0 planejado). Fora do Pages, o app roda em `localhost`.
- Versão publicada e versão local iguais ao mesmo commit; o app mostra o identificador do build.

### Custo e operação (NFR-18)
- Custo recorrente R$ 0 (D-02); sem servidor, banco, domínio pago nem chave de API. Teto mensal: R$ 0; qualquer item que gere custo exige aprovação restrita.
- Não aplicáveis, por decisão de arquitetura sem backend: escala horizontal, multi-tenancy, SLA de servidor, backup em nuvem, rotação de secrets. Reavaliar se D-05 mudar.

## Decisões geradas
Em `docs/readiness/USER_DECISIONS.md`, todas **confirmadas**: D-31 (versões mínimas de navegador e orçamento de tamanho), D-32 (WCAG 2.2 AA como meta e apagar todos os dados), D-38 (subrotina e lembretes, notificação degradada aceita). Nenhuma decisão de NFR pendente.

## Riscos e lacunas
- Nenhuma meta numérica foi medida; todas dependem do aparelho de referência real da pessoa (modelo desconhecido).
- Cumprimento de WCAG 2.2 AA não é afirmável sem auditoria manual.
- Comportamento do armazenamento e da Web Speech em cada aparelho da pessoa é desconhecido (PRD).
- Cabeçalhos de segurança no GitHub Pages: limitação a verificar na documentação oficial.
