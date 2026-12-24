# Revisão da T-079 — QA & Testing

- Branch: `task/t-079-comportamento-degradado-dos-lembretes-ao`, `git diff main...HEAD` (código em `c73358f`; `26ae976` é só documentação).
- Critérios: T-079 (`TASK_BACKLOG.md`), RF-29, RN-82, SEC-32.
- Método: leitura do diff e do código ao redor; inspeção das capturas `test-results/shots/t079-tipos.png` e `t079-iphone.png`, já existentes. A suíte e o Playwright **não** foram executados por este revisor (testes em andamento); nenhum resultado de teste é atestado aqui.

## Reavaliação de `50f897f`

Feita por leitura do diff, sem executar a suíte nem o Playwright. As seções abaixo descrevem o estado em `c73358f`; a situação atual está na tabela de resolução.

- G1 corrigido: o texto diz que o número no ícone do app não aparece no iPhone e que a contagem fica dentro do app, também com o app instalado (sem o link "Como instalar"). CHANGELOG e E2E acompanham.
- M1, M3 e M5 corrigidos como descrito na tabela. M2, M4 e M6 aceitos como menores em aberto; não bloqueiam.
- Estabilização dos E2E: sem afrouxamento. `E-09` passa a esperar a marca "fechada" gravada antes de recarregar, e `addFixed` espera o tutorial sair do DOM e usa rótulos exatos. Nenhum teste foi pulado nem teve asserção removida; a única asserção trocada acompanha o texto novo.
- Nenhum achado novo. O veredito vale pela leitura; a mesclagem ainda depende da suíte e do CI verdes no commit.

## Conferido sem defeito

- Permissões: não há `requestPermission` em `src/`; `badge.ts` só chama `setAppBadge`/`clearAppBadge`. A gravação automática das marcas continua sem pedir armazenamento persistente (SEC-32).
- API ausente, rejeitada ou que lança: coberta em `badge.ts` e em teste unitário; a contagem dentro do app não depende dela.
- Número zera: fora do bloco, com tudo marcado (no próximo cálculo) e em "apagar tudo" (`app/erase.ts` já chama `clearAppBadge`). Fechar a faixa mantém o número, o que é coerente.
- 320 px: nas capturas, a contagem é legível e não há corte nem rolagem horizontal.
- Leitor de tela: o número é `aria-hidden` e o texto da linha diz a mesma quantidade (Início, Tipos, Dia).

## Graves

### G1. O texto do iPhone promete o que o app não entrega

`src/ui/i18n/pt-BR.ts`, `subReminder.ios`: "No iPhone, o número no ícone e os avisos do celular exigem instalar o app na Tela de Início. Hoje o app não envia avisos."

No iOS, instalar não basta para o número: ele só aparece com a permissão de notificações concedida (WebKit, "Badging for Home Screen Web Apps", https://webkit.org/blog/14112/badging-for-home-screen-web-apps/, consultado em 2026-12-24: "the badge will only appear if the user has granted notifications permission"). O app nunca pede essa permissão. Logo, também no iPhone instalado o número não aparece.

Reprodução (iPhone, iOS 16.4 ou mais novo; não testado em aparelho, segue da documentação): abrir no Safari dentro de um bloco com pendentes, ler a faixa, tocar em "Como instalar", instalar e abrir pelo ícone. O ícone fica sem número e a explicação some, porque `installed` é verdadeiro.

Correção sugerida: dizer que hoje o número no ícone do app não aparece no iPhone e que a contagem fica nos ícones dentro do app, sem sugerir que instalar resolve. Se o aceite "explica que exige instalar" for mantido, dizer que instalar é necessário, mas que o app ainda não pede a permissão que o iPhone exige. Ajustar também a linha do CHANGELOG e o E2E que confere o trecho "exigem instalar".

## Menores

### M1. O número do ícone fica velho fora das rotas de contagem
`ReminderBanner.tsx`: o efeito retorna cedo fora de `ROUTES_WITH_COUNT`, sem ouvir `visibilitychange`. Reprodução: com o número em 2, abrir "Uso", "Instalar", "Não coube", "Itens" ou "Texto", pôr o app em segundo plano, passar o fim do bloco e voltar. O número continua 2 até navegar para uma rota de contagem. O mesmo vale ao abrir o app direto numa dessas rotas. Sugestão: atualizar o número também nas telas sem formulário, ou registrar a exceção.

### M2. Com o app fechado, o número não some ao fim do bloco
Limitação sem servidor (RN-82), mas não está dita em lugar nenhum: o ícone pode mostrar "2" horas depois do bloco. Sugestão: registrar no CHANGELOG ou no texto de ajuda que o número é o da última vez que o app foi aberto, e incluir no roteiro V6.

### M3. A contagem aparece em cartões de outro dia
`DayScreen.tsx`, `TypeCards`: o número é do bloco ativo agora. Reprodução: às 9h10 de terça, abrir "Dia" e avançar para sexta. O cartão "Trabalho" mostra "2" de terça. Sugestão: mostrar só quando o dia exibido for o de hoje.

### M4. A contagem se confunde com o fundo em algumas cores
`app.css`, `.type-count`: `#b91c1c` encostado em `#b45309` (laranja) e `#6d28d9` (roxo) tem contraste baixo na borda. O número em si (branco sobre vermelho) continua legível. Sugestão: borda de 2 px em `var(--surface)`, que também preserva o contorno em cores forçadas.

### M5. Lacunas de teste
Não há caso para: tudo marcado zera o número (o unitário só zera pela hora); iPhone instalado; rota sem contagem; dia diferente de hoje. O E2E de "permissão negada" substitui `Notification`, que o código não lê; ele vale como prova de que nada é pedido, não como variação de comportamento.

### M6. Explicação do iPhone só na faixa
RF-29 fala em "tela de configuração", que ainda não existe. A explicação só aparece com lembrete ativo e não fechado, e se repete a cada intervalo, ocupando três linhas a mais a 320 px. Levar para a tela de configuração quando ela existir (T-080 ou posterior).

## Resolução

| Achado | Gravidade | Situação | Evidência |
|---|---|---|---|
| G1 | Grave | Resolvido | Texto `subReminder.ios`, CHANGELOG e E2E ajustados: o número não aparece no iPhone e a contagem fica dentro do app; vale também instalado. |
| M1 | Menor | Resolvido | `itens`, `uso`, `instalar` e `nao-coube` entram em `ROUTES_WITH_COUNT`; E2E em "Meus itens". Formulários, exportar e apagar seguem sem consulta, de propósito. |
| M2 | Menor | Aceito | Limitação sem servidor (RN-82); o número é o do último cálculo com o app aberto. Levar ao texto de ajuda e ao roteiro V6 quando existirem. |
| M3 | Menor | Resolvido | `DayScreen.tsx`: contagem só quando o dia exibido é hoje; E2E. |
| M4 | Menor | Aceito | O número (branco sobre vermelho) segue legível; o ajuste é só de contorno e fica para uma passada visual. |
| M5 | Menor | Resolvido | E2E: tudo marcado zera, iPhone instalado, rota sem faixa e outro dia. |
| M6 | Menor | Aceito | A tela de configuração ainda não existe (T-080 ou posterior); até lá a explicação fica na faixa. |

Veredito: aprovado
