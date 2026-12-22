# Desempenho da proposta (T-028)

> **INFORMATIVO.** Medição pontual (G9). Nunca bloqueia: a meta de 1 s (NFR-02) é hipótese e o aparelho de referência é **desconhecido** (R-13). Os valores abaixo são **desta máquina** e da limitação de CPU por software; **não** são o tempo num Android de entrada. Nenhum número aqui foi estimado: tudo vem da saída colada mais abaixo.

## Como reproduzir
`npm run measure:proposal` (opções: `--n 15`, `--no-browser`, `--json`). Precisa do Microsoft Edge instalado (`PW_CHANNEL=chrome` para o Chrome); sem navegador, mede só no Node e diz "não medido" no resto. O domínio (`src/domain/proposal`) é empacotado em memória pelo Vite e carregado em `about:blank`, fora do build do produto. Cenários: `tests/fixtures/proposal-perf.mjs` (fictícios, determinísticos, sem dado real). Leva alguns minutos por causa de `explain` com sugestões. Não está em `test-commands.json`: roda minutos e o tempo varia com a máquina (comando manual, G9).

## Cenários (fatos lidos no código e na saída)
- `nfr02-30-sessoes`: 15 fixos, 10 atividades, 30 sessões pedidas e **30 colocadas** (cenário de NFR-02). Como nada fica de fora, `explain` com sugestões não faz simulação neste cenário. (Antes da revisão os fixos ocupavam até 5 dias cada e só 14 cabiam; agora, até 3 dias.)
- `max-60x40`: 60 fixos e 40 atividades de 7 sessões (o máximo de RN-73), sem janela.
- `max-60x40-janelas`: igual, com janela preferida de 3 h em cada atividade.
- `max-60x40-lotado`: semana quase cheia (60 fixos longos): só 1 sessão cabe; 279 não cabem; estressa as simulações das sugestões.
- Fato do código (`propose.ts`): a 101ª sessão da semana vai direto a `limit` (RN-73) sem gerar candidatos. Logo o custo real fica **abaixo** da conta teórica de ~1,25 milhão de candidatos (ARCHITECTURE seção 7). O número de candidatos **não foi contado** (não há contador no domínio; não foi alterado).
- `repropose` = `reproposeWeek` com até 10 sementes. Só o cenário `lotado` esgota as 10 (`onlyArrangement`); nos demais devolve na primeira semente que difere (`changed`), então o pior caso de 10 tentativas aparece apenas em `lotado`.

## Ambiente da medição (2026-12-22)
- Máquina: AMD Ryzen 7 5700U, 16 núcleos lógicos, 19 GB, Windows 10 (modelo genérico, sem nome pessoal). Node v26.13.0. Navegador: Microsoft Edge 159.0.4402.72 (Chromium), `channel: msedge`.
- N = 15 repetições por operação, 1 aquecimento descartado. Se a operação é lenta, o script reduz as repetições (mínimo 2) para não passar de ~20 s: o `n` de cada linha está impresso. Com n até 20, o p95 calculado é **sempre igual ao máximo** (posição `ceil(0,95 n) = n`); com n par, a "mediana" é o valor central de baixo (com n = 2, o menor dos dois). Com n pequeno (2 a 7), mediana e p95 valem pouco.
- Limitação de CPU: CDP `Emulation.setCPUThrottlingRate` 4x e 6x. É uma **referência hipotética** da lentidão de um aparelho de entrada, sem modelo real.
- Resolução do relógio do Chromium é reduzida (cerca de 0,1 ms): medianas abaixo de ~2 ms são só ordem de grandeza. A mediana em 6x às vezes ficou perto da de 4x em operações curtas pelo mesmo motivo.
- Uma primeira rodada com o código do Node dentro de `vm.createContext` deu valores cerca de 5x maiores no Node (distorção do contexto); foi descartada e o script passou a usar o contexto principal. Os números abaixo são de uma rodada posterior, já com o contexto principal e com o cenário de 30 sessões corrigido.

## Saída completa da medição (ms; mediana, p95, máx)
```text
measure:proposal (INFORMATIVO; nunca falha por tempo; valores desta máquina, não do aparelho de referência, R-13)
máquina: AMD Ryzen 7 5700U with Radeon Graphics, 16 núcleos lógicos, 19 GB, win32 10.0.19045; Node v26.13.0
repetições N=15 (até N por operação (menos se lenta; "n" impresso), +1 de aquecimento descartada); meta de referência 1000 ms (NFR-02)

== Node (sem limitação de CPU) ==
- nfr02-30-sessoes: colocadas 30, não colocadas 0, repropose=changed
    propose                n 15  mediana      1.45 ms  p95      2.34 ms  máx      2.34 ms
    explain-sem-sugestoes  n 15  mediana      0.78 ms  p95      1.75 ms  máx      1.75 ms
    explain-com-sugestoes  n 15  mediana      0.53 ms  p95      0.76 ms  máx      0.76 ms
    repropose              n 15  mediana      1.16 ms  p95      1.32 ms  máx      1.32 ms
- max-60x40: colocadas 100, não colocadas 180, repropose=changed
    propose                n 15  mediana      1.56 ms  p95      4.21 ms  máx      4.21 ms
    explain-sem-sugestoes  n 15  mediana      1.91 ms  p95      3.52 ms  máx      3.52 ms
    explain-com-sugestoes  n 15  mediana     88.67 ms  p95     95.40 ms  máx     95.40 ms
    repropose              n 15  mediana      6.62 ms  p95      6.84 ms  máx      6.84 ms
- max-60x40-janelas: colocadas 88, não colocadas 192, repropose=changed
    propose                n 15  mediana      3.95 ms  p95      4.08 ms  máx      4.08 ms
    explain-sem-sugestoes  n 15  mediana      4.00 ms  p95      4.15 ms  máx      4.15 ms
    explain-com-sugestoes  n 15  mediana    407.19 ms  p95    419.41 ms  máx    419.41 ms
    repropose              n 15  mediana     11.28 ms  p95     12.00 ms  máx     12.00 ms
- max-60x40-lotado: colocadas 1, não colocadas 279, repropose=onlyArrangement
    propose                n 15  mediana      6.19 ms  p95      6.47 ms  máx      6.47 ms
    explain-sem-sugestoes  n 15  mediana      6.25 ms  p95      6.54 ms  máx      6.54 ms
    explain-com-sugestoes  n 15  mediana   1176.08 ms  p95   1183.83 ms  máx   1183.83 ms
    repropose              n 15  mediana     69.60 ms  p95     76.71 ms  máx     76.71 ms

Navegador: msedge 159.0.4402.72 (Chromium)

== Chromium, CPU limitada em 1x (CDP Emulation.setCPUThrottlingRate) ==
- nfr02-30-sessoes: colocadas 30, não colocadas 0, repropose=changed
    propose                n 15  mediana      1.30 ms  p95      1.70 ms  máx      1.70 ms
    explain-sem-sugestoes  n 15  mediana      0.70 ms  p95      1.80 ms  máx      1.80 ms
    explain-com-sugestoes  n 15  mediana      0.50 ms  p95      0.70 ms  máx      0.70 ms
    repropose              n 15  mediana      1.10 ms  p95      1.40 ms  máx      1.40 ms
- max-60x40: colocadas 100, não colocadas 180, repropose=changed
    propose                n 15  mediana      1.30 ms  p95      2.50 ms  máx      2.50 ms
    explain-sem-sugestoes  n 15  mediana      1.30 ms  p95      2.50 ms  máx      2.50 ms
    explain-com-sugestoes  n 15  mediana     66.30 ms  p95    366.60 ms  máx    366.60 ms
    repropose              n 15  mediana      5.00 ms  p95      6.10 ms  máx      6.10 ms
- max-60x40-janelas: colocadas 88, não colocadas 192, repropose=changed
    propose                n 15  mediana      3.00 ms  p95      3.10 ms  máx      3.10 ms
    explain-sem-sugestoes  n 15  mediana      3.10 ms  p95      3.20 ms  máx      3.20 ms
    explain-com-sugestoes  n 15  mediana    304.70 ms  p95    308.00 ms  máx    308.00 ms
    repropose              n 15  mediana      8.30 ms  p95      8.70 ms  máx      8.70 ms
- max-60x40-lotado: colocadas 1, não colocadas 279, repropose=onlyArrangement
    propose                n 15  mediana      4.70 ms  p95      4.90 ms  máx      4.90 ms
    explain-sem-sugestoes  n 15  mediana      4.70 ms  p95      4.90 ms  máx      4.90 ms
    explain-com-sugestoes  n 15  mediana    960.70 ms  p95   1022.60 ms  máx   1022.60 ms
    repropose              n 15  mediana     55.90 ms  p95     58.40 ms  máx     58.40 ms

== Chromium, CPU limitada em 4x (CDP Emulation.setCPUThrottlingRate) ==
- nfr02-30-sessoes: colocadas 30, não colocadas 0, repropose=changed
    propose                n 15  mediana      2.30 ms  p95      6.90 ms  máx      6.90 ms
    explain-sem-sugestoes  n 15  mediana      2.20 ms  p95      2.90 ms  máx      2.90 ms
    explain-com-sugestoes  n 15  mediana      2.30 ms  p95      2.60 ms  máx      2.60 ms
    repropose              n 15  mediana      3.90 ms  p95      6.00 ms  máx      6.00 ms
- max-60x40: colocadas 100, não colocadas 180, repropose=changed
    propose                n 15  mediana      5.10 ms  p95      6.70 ms  máx      6.70 ms
    explain-sem-sugestoes  n 15  mediana      5.50 ms  p95      7.50 ms  máx      7.50 ms
    explain-com-sugestoes  n 15  mediana    378.20 ms  p95    422.60 ms  máx    422.60 ms
    repropose              n 15  mediana     27.10 ms  p95     28.90 ms  máx     28.90 ms
- max-60x40-janelas: colocadas 88, não colocadas 192, repropose=changed
    propose                n 15  mediana     16.80 ms  p95     18.50 ms  máx     18.50 ms
    explain-sem-sugestoes  n 15  mediana     16.80 ms  p95     18.50 ms  máx     18.50 ms
    explain-com-sugestoes  n 11  mediana   1761.90 ms  p95   1799.70 ms  máx   1799.70 ms
    repropose              n 15  mediana     47.80 ms  p95     49.60 ms  máx     49.60 ms
- max-60x40-lotado: colocadas 1, não colocadas 279, repropose=onlyArrangement
    propose                n 15  mediana     27.50 ms  p95     29.10 ms  máx     29.10 ms
    explain-sem-sugestoes  n 15  mediana     27.00 ms  p95     28.60 ms  máx     28.60 ms
    explain-com-sugestoes  n  3  mediana   5075.10 ms  p95   5105.40 ms  máx   5105.40 ms
    repropose              n 15  mediana    299.20 ms  p95    309.90 ms  máx    309.90 ms

== Chromium, CPU limitada em 6x (CDP Emulation.setCPUThrottlingRate) ==
- nfr02-30-sessoes: colocadas 30, não colocadas 0, repropose=changed
    propose                n 15  mediana      2.80 ms  p95      4.50 ms  máx      4.50 ms
    explain-sem-sugestoes  n 15  mediana      3.10 ms  p95      5.00 ms  máx      5.00 ms
    explain-com-sugestoes  n 15  mediana      2.90 ms  p95      5.80 ms  máx      5.80 ms
    repropose              n 15  mediana      6.20 ms  p95      7.50 ms  máx      7.50 ms
- max-60x40: colocadas 100, não colocadas 180, repropose=changed
    propose                n 15  mediana      9.10 ms  p95     10.20 ms  máx     10.20 ms
    explain-sem-sugestoes  n 15  mediana      8.80 ms  p95     10.70 ms  máx     10.70 ms
    explain-com-sugestoes  n 15  mediana    578.20 ms  p95    652.40 ms  máx    652.40 ms
    repropose              n 15  mediana     45.80 ms  p95     51.30 ms  máx     51.30 ms
- max-60x40-janelas: colocadas 88, não colocadas 192, repropose=changed
    propose                n 15  mediana     27.40 ms  p95     30.90 ms  máx     30.90 ms
    explain-sem-sugestoes  n 15  mediana     27.40 ms  p95     32.70 ms  máx     32.70 ms
    explain-com-sugestoes  n  7  mediana   2769.90 ms  p95   2883.10 ms  máx   2883.10 ms
    repropose              n 15  mediana     76.70 ms  p95     85.70 ms  máx     85.70 ms
- max-60x40-lotado: colocadas 1, não colocadas 279, repropose=onlyArrangement
    propose                n 15  mediana     43.90 ms  p95     49.30 ms  máx     49.30 ms
    explain-sem-sugestoes  n 15  mediana     45.20 ms  p95     64.90 ms  máx     64.90 ms
    explain-com-sugestoes  n  2  mediana   8241.80 ms  p95   8289.40 ms  máx   8289.40 ms
    repropose              n 15  mediana    484.90 ms  p95    529.40 ms  máx    529.40 ms

critério (mediana > 1000 ms com CPU 4x ou 6x): ACIMA em 4 caso(s): max-60x40-janelas explain-com-sugestoes 4x: mediana 1762 ms; max-60x40-lotado explain-com-sugestoes 4x: mediana 5075 ms; max-60x40-janelas explain-com-sugestoes 6x: mediana 2770 ms; max-60x40-lotado explain-com-sugestoes 6x: mediana 8242 ms
```

## Leitura (fatos medidos)
- `propose`, `explainProposal` sem sugestões e `reproposeWeek`: no pior cenário medido, a mediana com CPU a 6x foi de 44 ms (`propose`), 45 ms (`explain` sem sugestões) e 485 ms (`repropose`, 10 sementes esgotadas): todas abaixo de 1 s.
- `explainProposal` **com sugestões** (RN-22): é o único caso acima de 1 s. Com 4x: 1762 ms (`max-60x40-janelas`) e 5075 ms (`max-60x40-lotado`, n = 3); com 6x: 2770 ms e 8242 ms (n = 7 e n = 2). No Node sem limitação: 407 ms e 1176 ms; em Chromium 1x: 305 ms e 961 ms. Causa lida no código: para cada atividade que não coube, `suggest` refaz `propose` várias vezes (até 40 atividades).
- Em `nfr02-30-sessoes` (30 de 30 colocadas) todas as medianas ficaram abaixo de 10 ms mesmo a 6x.

## Critério e decisão (R-13, ARCHITECTURE R9)
**Critério:** se a mediana de uma operação do fluxo passar de 1 s com CPU a 4x ou 6x no pior caso, Web Worker ou poda entra no plano para ela; senão, nada muda.
- `propose` e `reproposeWeek` (montar e "propor de novo"): **abaixo do critério** nos quatro cenários. **Sem Web Worker e sem poda de candidatos no MVP**. Reavaliar com aparelho real (T-072, D-57).
- `explainProposal` com sugestões: **acima do critério** nos dois cenários mais pesados. A decisão proposta (ADR-0005, aguarda a pessoa) **se afasta do critério**: não põe Worker nem poda no plano agora.
  - Disponível hoje: lista com `suggestions: false`; sugestões de **todas** as atividades calculadas só ao abrir a ajuda de "Não coube", fora do caminho de pintura. Ainda trava a tela enquanto calcula (cerca de 5 s a 4x e 8 s a 6x no pior cenário).
  - **Não existe hoje:** sugestões por atividade. `explainProposal` só liga ou desliga todas; exigiria função nova no domínio (tarefa de UI, T-039, ou própria). **Tempo por atividade não medido.**
  - Motivo do desvio: pior caso artificial, CPU limitada só por software, tela ainda inexistente. Rever em T-039 e T-072.
- Hipótese do NFR de não travar a interface por mais de 100 ms: **não atendida** no cenário `lotado` (`repropose` 299 ms a 4x e 485 ms a 6x; sugestões em segundos). Registrado no ADR-0005.

## Divergência no backlog (não editado)
A linha T-028 de `docs/planning/TASK_BACKLOG.md` cita "meta de 1 s (NFR-01)". A meta de 1 s é a **NFR-02**; NFR-01 é interpretar uma frase (menos de 200 ms). Este documento e o ADR-0005 usam NFR-02.

## O que não foi verificado
- Aparelho real de referência (modelo, Android, Chrome): desconhecido; a limitação de CPU é só um indicativo. Nenhum teste em iPhone/Safari.
- Contagem real de candidatos; a poda (equivalência com a saída atual) não foi implementada nem testada.
- O tempo das sugestões de uma única atividade (não há API para isso).
- A tela "Não coube" ainda não existe; o custo de render e o de postMessage de um Worker não foram medidos.
- Só um perfil de máquina e de navegador, uma rodada registrada (a variação entre rodadas não foi estimada).
