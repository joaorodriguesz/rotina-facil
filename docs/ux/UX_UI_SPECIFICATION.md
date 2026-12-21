# Especificação de UX/UI — RotinaFácil

> Departamento: `ux-ui-design` · Criado em 2026-12-20 · Preenchido em 2026-12-20 · Área 3
> Restrições da pessoa (D-01..D-06, D-08..D-23 confirmadas, em `docs/readiness/USER_DECISIONS.md`) valem sobre este documento. Decisões de UX tomadas sem a pessoa: D-33..D-37, D-39 e D-40 (pendentes). Escopo novo de subrotina: D-38, RF-25..RF-29, RN-77..RN-84.

## Princípios de design (direção da pessoa: minimalista e intuitivo)
1. **Poucos elementos por tela** e muito espaço em branco; fundo branco, sem molduras nem sombras decorativas.
2. **Uma ação principal por tela** (um botão cheio); o resto é texto ou botão sem borda.
3. **Hierarquia clara:** título grande, uma linha de apoio, conteúdo; texto curto, em português simples.
4. **Cor só onde significa algo:** o tipo de rotina e os avisos (info, aviso, erro, sucesso). Nada de cor para enfeitar.
5. **Ícones simples de traço uniforme** (Font Awesome Free, sólido), sempre com texto ou nome acessível; sem emojis.
6. **Detalhe sob demanda:** o que é raro (editar tipo, desmarcar todos, propor de novo) fica em menu ou segundo toque, não na tela principal.
7. Aplicação: todas as telas (03 a 23) seguem esses princípios; as telas 01, 02 e 03 a 06 mantêm todo o conteúdo funcional, com menos elementos visíveis.
> Insumos: `docs/discovery/PRD.md` (RF-01..RF-29), `docs/requirements/BUSINESS_RULES.md` (RN), `docs/readiness/AREA_HANDOFF.md`.

## Resumo
- Web mobile-first (PWA), uma só persona (a própria pessoa), celular em primeiro lugar (360–430 px; referência Android com Chrome a 360 px, Safari no iPhone como compatibilidade).
- Princípio: **ver de relance o que fazer e quando.** Semana e Dia são as telas-mãe; o resto serve para alimentá-las ou ajustá-las.
- Princípio: **nunca chutar, nunca perder em silêncio.** O app pergunta o que falta, mostra o que entendeu antes de gravar, explica o que não coube, avisa antes de substituir ou apagar.
- Digitação sempre completa; voz é opcional e só habilitada com suporte e rede.
- Fatos vs. hipóteses: os mockups usam dados fictícios genéricos; os tempos, cores e textos são propostas de projeto, ainda não testadas com a pessoa (não há teste de usabilidade realizado).

## Jornadas principais
| Persona | Jornada | Passos | Pontos de atrito |
|---|---|---|---|
| Pessoa única | J1. Primeira vez: montar a primeira semana | Boas-vindas (01) → (iPhone: Instalar 02) → Adicionar (03) → [pergunta 05] → Revisão (06) → Semana (07) → Montar semana → ajustar (10) → Aceitar | Horário ambíguo gera perguntas; frase fora do vocabulário vira “Não entendi”; medo de perder dados (aviso de privacidade e de exportar) |
| Pessoa única | J2. Rotina da semana: ver e agir | Abrir app → Semana (07) → tocar no dia → Dia (08) → ver lacunas, tarefas e sessões | Blocos pequenos na grade (resolvido por ícone + toque para detalhe) |
| Pessoa única | J3. Imprevisto: reencaixar | Semana (07) → sessão → Ajustar (10) → escolher horário livre sugerido → Salvar (desfazer por 10 s); ou Propor de novo | Conflito com fixo (bloqueado, com explicação); conflito com sessão (confirmação) |
| Pessoa única | J4. O que não coube | Semana (07) → “N não couberam” → Não coube (09) → aplicar sugestão → Ajustar (10) ou Cadastro (12) | Entender o motivo; escolher entre reduzir duração, ampliar janela ou reduzir frequência |
| Pessoa única | J5. Tarefas curtas do dia | Dia (08) ou aba Tarefas (13) → digitar → concluir → Pendentes (mover para hoje / descartar) | Tarefa com horário sobre fixo (mostra lacunas livres) |
| Pessoa única | J6. Proteger os dados | Faixa/aviso (17) → Exportar (16); trocar de celular: Importar (16) | Importar substitui tudo (confirmação com resumo); iPhone pode apagar dados (aviso e instalação) |
| Pessoa única | J7. Acompanhar o próprio uso | Mais (20) → Meu uso (18) | Amostra pequena de frases (aviso) |
| Pessoa única | J8. Subrotina de um tipo (ex.: Trabalho: fazer tarefa X, falar com fulano, mandar email para xpo) | Adicionar (03) com “dentro de Trabalho: …” → Revisar (22) → Subrotina (21) → marcar feitos; lembrete a cada 30 min (23) enquanto houver pendentes em bloco ativo | Tipo não reconhecido (pergunta); mais de 30 itens; notificação do sistema indisponível (lembrete só dentro do app) |

## Fluxos e arquitetura da informação
- **Navegação principal:** barra inferior com 4 destinos e um botão central: Semana · Dia · **[+ Adicionar]** · Tarefas · Mais (D-33). Padrão de barra inferior em aplicativos móveis (Material 3, HIG): boa prática; o botão central de ação é escolha de projeto.
- **Mais** abre: Tipos de rotina, Configurações, Exportar e importar, Meu uso, Instalar no celular, Boas-vindas.
- **Entrada:** primeira abertura (sem dados) → Boas-vindas; com dados → Semana.
- Telas de tarefa (03, 05, 06, 10, 11, 12, 14–16, 18, 19) usam botão Voltar no topo; a barra inferior some nos fluxos de confirmação (06, 05, 10, 11, 12, 17) para reduzir saídas acidentais.
- Fluxo completo com ações e condições: `docs/ux/diagrams/screen-flow.drawio` (23 telas, 2 inícios, 68 setas).
- **Subrotina (D-39):** abre pelo cartão do tipo na tela Dia, pela lista em Tipos e pelo atalho em Tarefas; a lista (21) tem marcar, adicionar, e modo Editar (subir, descer, apagar); criar vários itens por texto ou voz vai à revisão (22) antes de gravar; o lembrete (23) aparece como faixa no topo da Semana e do Dia; ligar/desligar e intervalo (15/30/45/60) por tipo ficam em Configurações (15), com atalho em Tipos.

```
Início A → 01 → (02) → 03 ⇄ 04
                      ↓            ↓ (ambíguo) 05
                      06 ← ────────┘
        Início B → 07 Semana ⇄ 08 Dia ⇄ 13 Tarefas ⇄ 20 Mais → 14, 15, 16, 18, 02, 01
                    ↓ 09 Não coube · 10 Ajustar → 11 Remover · 12 Cadastro · 17 Lembrete · 19 Estados
        Subrotina: 08 / 14 / 13 → 21 Subrotina ⇄ 22 Criar itens (também de 03) · 07 → 23 Lembrete → 21
```

## Telas do MVP (wireframes ou descrição)
Mockups HTML estáticos em `docs/ux/mockups/<tela>.html` (sem JavaScript e sem recursos externos), índice em `docs/ux/mockups/index.html`. **Cobertura: todas as telas (D-03, `mockups: all`).** Telas sem mockup: nenhuma. Fluxo de navegação: `docs/ux/diagrams/screen-flow.drawio`.

Cada mockup traz, no final, uma anotação tracejada (“Estados e notas desta tela”) com loading/vazio/erro/sucesso daquela tela; os estados globais estão visualmente reunidos na tela 19.

| # | Tela | Objetivo (RF) | Estados (vazio, carregando, erro, sucesso) | Mockup |
|---|---|---|---|---|
| 01 | Boas-vindas | Explicar em 3 passos, privacidade (dados só no aparelho) e aviso da voz (RF-22) | Só na primeira abertura; sem erro | `01-boas-vindas.html` |
| 02 | Instalar no celular | Instruções iPhone e botão Android; aviso de risco iOS (RF-20, RN-76) | Botão indisponível explicado; já instalado | `02-instalar.html` |
| 03 | Adicionar por texto ou voz | Campo único, Entender, Falar, exemplos, cadastro manual (RF-01, 02, 22) | Vazio (exemplos); entendendo; erros de tamanho/vazio/“não entendi”; voz desabilitada com explicação | `03-entrada.html` |
| 04 | Falar (voz) | Ditar para o campo; aviso de primeira vez (RF-02, RN-70) | Ouvindo, transcrevendo, sem rede/permissão/suporte | `04-voz.html` |
| 05 | Falta um detalhe | Perguntar o campo ambíguo (manhã/tarde, duração) (RN-31, 34) | Continuar desabilitado até responder; pular para manual | `05-pergunta.html` |
| 06 | Revisar o que entendi | Cartões editáveis, trecho de origem, avisos, “Não entendi”; nada gravado antes de confirmar (RF-05) | Sem itens válidos; sucesso com Desfazer | `06-revisao.html` |
| 07 | Semana | Grade de 7 dias com cores/ícones por tipo, filtro por tipo, Montar/Propor de novo/Aceitar, selo “não couberam” (RF-08, 11, 13) | Vazio; esqueleto; erro → 19; semana aceita | `07-semana.html` |
| 08 | Dia | Linha do tempo com fixos, sessões, lacunas livres, “agora”, tarefas do dia (RF-14) | Dia livre; esqueleto; erro → 19 | `08-dia.html` |
| 09 | Não coube | O que não coube, motivo e até 3 sugestões (RF-09) | “Tudo coube” com ícone de sucesso | `09-nao-coube.html` |
| 10 | Ajustar sessão | Mover por toque (dia, ±15 min, horários livres), duração, fixar, remover (RF-10) | Conflito/aviso/bloqueio; salvo com Desfazer | `10-ajuste.html` |
| 11 | Remover item | “Só esta ocorrência” ou “Todas”, com desfazer (RF-16, RN-60) | Cancelar como foco inicial | `11-remover.html` |
| 12 | Cadastro manual | Criar/editar fixo ou atividade por formulário, horários em passos de 15 min (RF-06, 16) | Erros por campo; aviso de conflito; salvo | `12-formulario.html` |
| 13 | Tarefas do dia | Lista, concluir, horário opcional, reordenar, pendentes, aviso de apagar concluídas (RF-15) | Vazio; erro de título/horário; concluída | `13-tarefas.html` |
| 14 | Tipos de rotina | Listar tipos com resumo da subrotina; abrir a subrotina; criar; atalho a lembretes; editar cor/ícone/janelas e remover com reatribuição pelo menu da tela 21 (RF-12, RF-25) | Limite de 10; nome repetido; “Outros” fixo | `14-tipos.html` |
| 15 | Configurações | Lembretes da subrotina por tipo (ligar/desligar, 15/30/45/60 min, permissão de notificações), dia ativo, intervalo, início da semana, lembrete de exportar, armazenamento, versão (RF-21, 24, 28) | Salvo na hora; erro de intervalo; persistência negada | `15-configuracoes.html` |
| 16 | Exportar e importar | Exportar JSON; importar com resumo e confirmação (RF-19) | Lendo; arquivo inválido; sucesso | `16-exportar-importar.html` |
| 17 | Lembrete de exportar | Folha após 14 dias; aviso iPhone (RF-24, RN-72) | Adiar; some ao exportar | `17-lembrete.html` |
| 18 | Meu uso | Semanas aceitas, ajustes por semana, frases entendidas, só local (RF-23) | Vazio; amostra pequena | `18-meu-uso.html` |
| 19 | Estados do sistema | Carregando, vazio, erro de gravação, limite, outra aba, nova versão, sem internet, sucesso com desfazer (RF-18, 20, RN-73..75) | Reúne todos | `19-estados.html` |
| 20 | Mais | Menu secundário, versão | Sem estados próprios | `20-mais.html` |
| 21 | Subrotina de um tipo | Lista de checagem do tipo: marcar feito, adicionar (texto/voz), editar, subir/descer, apagar (RF-25, RN-77, RN-78) | Vazio com exemplo; erro de título (vazio ou 80+) e de limite (31º item); feito riscado com visto; desfazer 10 s | `21-subrotina.html` |
| 22 | Criar itens da subrotina | Revisar “dentro de Trabalho: fazer tarefa X, falar com fulano, mandar email para xpo” antes de gravar (RF-26, RN-79) | Tipo ausente (pergunta); item longo (pergunta); não entendido; sucesso com desfazer | `22-subrotina-criar.html` |
| 23 | Lembrete da subrotina | Faixa no app, notificação do sistema (se permitida) e estado degradado (RF-27, RF-29, RN-80, RN-82) | Sem permissão, sem suporte, app fechado; dispensar | `23-lembrete-subrotina.html` |

## Design system e identidade
_Identidade própria (nome “RotinaFácil”, marca sem logotipo ainda). Nenhuma marca ou interface de terceiros foi copiada. **Identidade visual e design system exigem aprovação da pessoa** (D-33..D-37 pendentes)._

- **Cor da marca:** verde-azulado `#0f766e` (texto branco sobre ele: contraste calculado ≈ 5,5:1). Fundo `#f8fafc`, texto `#0f172a`.
- **Cores por tipo de rotina** (fixo = fundo sólido da cor forte com texto branco; sessão = fundo claro, texto escuro e borda **tracejada** da cor forte; travada = borda cheia; todo tipo também tem **ícone e nome**):

| Tipo | Ícone | Cor forte (fixo) | Fundo claro (sessão) | Texto na sessão |
|---|---|---|---|---|
| Trabalho | briefcase (maleta) | `#1d4ed8` azul | `#dbeafe` | `#1e3a8a` |
| Estudos | book-open (livro) | `#6d28d9` roxo | `#ede9fe` | `#4c1d95` |
| Treino | dumbbell (haltere) | `#15803d` verde | `#dcfce7` | `#14532d` |
| Pessoal | user (pessoa) | `#b45309` laranja | `#ffedd5` | `#7c2d12` |
| Outros | shapes (formas) | `#475569` cinza | `#e2e8f0` | `#1e293b` |

  Contrastes estimados por cálculo de luminância relativa (WCAG), a **reverificar com ferramenta na construção**: todos os pares texto/fundo acima ficam ≥ 4,5:1 por estimativa.
- **Marcas de estado (além da cor):** lock = travada, triangle-exclamation = conflito/aviso, clock = fora da preferência, circle-check = sucesso, circle-xmark = erro, circle-info = informação. Avisos: fundo suave (cinza, âmbar, vermelho, verde), sempre com ícone e texto.
- **Ícones:** Font Awesome Free 6.7.2, estilo solid, embutidos como SVG inline em cada mockup (sem CDN, funcionam offline) e copiados em `docs/ux/mockups/assets/icons/`. **Licença:** ícones sob CC BY 4.0, exige atribuição (https://fontawesome.com/license/free; o texto da licença foi lido em cada arquivo SVG baixado do repositório oficial, a página de licença em si não carregou nesta sessão: reconfirmar). O app deve mostrar “Ícones: Font Awesome Free (CC BY 4.0)” em Mais > Boas-vindas ou em uma linha de créditos. Sem emojis em nenhum texto de interface.

| Ação / tipo | Nome do ícone (Font Awesome Free solid) |
|---|---|
| Trabalho / Estudos / Treino / Pessoal / Outros | briefcase / book-open / dumbbell / user / shapes |
| Navegação: Semana / Dia / Adicionar / Tarefas / Mais | calendar-week / calendar-day / plus / list-check / bars |
| Subrotina (lista de checagem) | list-check |
| Voz | microphone |
| Parar gravação | stop |
| Voltar | arrow-left |
| Dia/semana anterior e seguinte; abrir item | chevron-right (girado 180° para anterior) |
| Subir / descer item | arrow-up / arrow-down |
| Feito (marcado) | check |
| Sucesso / erro / informação | circle-check / circle-xmark / circle-info |
| Aviso e conflito | triangle-exclamation |
| Travada | lock |
| Lembrete de exportar / fora da preferência | clock |
| Apagar item | trash-can |
- **Tipografia:** fonte do sistema (sem download, funciona offline); corpo 16 px; texto auxiliar 13 px; títulos 17–20 px; nenhum texto funcional menor que 12 px.
- **Forma e espaçamento:** cantos de 10–14 px, espaçamento em múltiplos de 4 px; alvos de toque de 44 × 44 px no mínimo.
- **Componentes:** Barra superior; Barra inferior (5 itens); Botão (primário, secundário, perigo, 44 px); Campo de texto/seleção; Seletor de dias (7 botões); Controle segmentado; Chip (filtro e janela); Etiqueta de tipo (ícone + nome + cor); Cartão (com borda lateral na cor do tipo); Bloco da grade (fixo/sessão/travada/conflito/fora da preferência); Linha do tempo; Lacuna livre (“Adicionar aqui”); Faixa de aviso (info/aviso/erro/sucesso); Folha inferior (diálogo); Lista de itens com checkbox de 44 px; Medidor com valor numérico; Esqueleto de carregamento.
- **Tokens a formalizar** em `DESIGN_SYSTEM.md` na construção (cores acima, espaçamentos, raios, tamanhos de toque).
- **Tema:** apenas claro no MVP (D-37).

## Acessibilidade e responsividade
- Meta: WCAG 2.2 AA.
- Dispositivos prioritários: celular Android com Chrome a 360 px de largura (referência do PRD); 390–430 px (iPhone recente, Safari). Tablet/desktop: a mesma coluna de até 430 px centralizada (sem layout próprio no MVP).
- **Contraste:** texto ≥ 4,5:1; componentes e bordas ≥ 3:1 (as bordas dos campos usam `#64748b` ≈ 4,8:1 sobre branco, por estimativa).
- **Não depender só de cor:** tipo = cor + ícone + nome; fixo = sólido, sessão = tracejada; conflito/fora da preferência/travada com símbolo; resultados de “Meu uso” com ícone + texto.
- **Alvos de toque:** 44 × 44 px no mínimo (acima do mínimo AA do WCAG 2.2, critério 2.5.8 de 24 px; 44 px é o critério AAA 2.5.5 e a orientação de plataformas). Na grade da semana, a coluna do dia tem cerca de 45 px a 360 px; blocos pequenos mostram só ícone e o toque abre o ajuste.
- **Sem rolagem horizontal** a 360 px; reflow até 320 px; texto aumentando até 200% sem perda de função (layout em coluna, sem alturas fixas em textos).
- **Teclado e leitor de tela:** ordem de foco = ordem visual; foco visível (contorno de 3 px da cor da marca); todo controle com nome acessível (`aria-label` em todo botão só com ícone: anterior, próximo, subir, descer, adicionar, falar, apagar, −15 min); blocos da grade com rótulo falado (“Academia, 18:00 a 19:00, travada”); avisos com `role="status"` (informativo) ou `role="alert"` (erro); diálogos com foco inicial na ação segura; região `aria-live` para a transcrição de voz e para “Salvo”/“Desfazer”.
- **Alternativa ao arrastar** (WCAG 2.5.7): todo ajuste existe por toque (tela 10) e por botões; reordenar tarefas e itens de subrotina por botões subir/descer.
- **Movimento:** respeitar `prefers-reduced-motion` (ondas da voz e esqueleto ficam estáticos).
- **Erros:** mensagem junto ao campo, com ícone e texto, ligada ao campo; diz o que aconteceu e como corrigir.
- **Prevenção de erros:** nada é gravado antes de confirmar (06); substituir dados (16) e remover (11) pedem confirmação; “Desfazer” por 10 s após ações; horários só em passos de 15 min.
- **Idioma:** pt-BR, hora em 24 h, semana começando na segunda (D-17).
- Auditoria automatizada de acessibilidade e teste manual com TalkBack no Android: a fazer na construção com `qa-testing` (não executado nesta etapa).

## Referências pesquisadas
Nenhuma página foi aberta nesta sessão (sem acesso à rede neste agente); as referências abaixo são de conhecimento prévio e devem ser **reconfirmadas na construção**. Nenhum elemento visual ou marca foi copiado.

| Referência (link) | Data | Padrão aproveitado | Tipo |
|---|---|---|---|
| WCAG 2.2 — https://www.w3.org/TR/WCAG22/ | 2026-12-20 (não reaberta) | Contraste 1.4.3/1.4.11, tamanho de alvo 2.5.8, alternativa ao arrastar 2.5.7, reflow 1.4.10 | Boa prática |
| Material Design 3, Navigation bar — https://m3.material.io/components/navigation-bar | 2026-12-20 (não reaberta) | Barra inferior com poucos destinos | Boa prática |
| Apple HIG, Tab bars — https://developer.apple.com/design/human-interface-guidelines/tab-bars | 2026-12-20 (não reaberta) | Barra de abas inferior no iPhone | Boa prática |
| MDN, Web Speech API — https://developer.mozilla.org/docs/Web/API/Web_Speech_API | 2026-12-20 (não reaberta) | Voz depende de navegador/rede; estados e fallback | Fato técnico a reconfirmar |
| web.dev, Instalar PWAs — https://web.dev/learn/pwa/installation | 2026-12-20 (não reaberta) | Convite de instalação e instruções por plataforma | Boa prática |
| Grade semanal com blocos e linha do tempo do dia (padrão corrente em apps de agenda) | — | Semana em colunas e Dia em linha do tempo vertical | **Tendência** (o padrão é comum; a escolha é de projeto) |

## Mobile (só se o produto tiver android ou ios)
Não se aplica: o produto é web/PWA (D-01), sem app Android/iOS nativo. Mantidas apenas as orientações de PWA: instalação (02), safe areas do iPhone (cabeçalho e barra inferior com `env(safe-area-inset-*)` na construção), dark mode fora do escopo (D-37).

## Decisões de UX pendentes de aprovação da pessoa
D-33 a D-37, em `docs/readiness/USER_DECISIONS.md`.

## Perguntas em aberto
- Aprovar a identidade visual (cores, ícones, nome) e o design system (D-33..D-37).
- Prints dos mockups: não gerados nesta etapa (o agente não tinha acesso a shell); rodar `node scripts/lib/mockup-screenshots.mjs rotina-facil` na Factory.
- Contrastes e rótulos de acessibilidade: confirmar por ferramenta na construção.
