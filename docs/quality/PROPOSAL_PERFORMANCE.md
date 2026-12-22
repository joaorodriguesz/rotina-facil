# Desempenho da proposta (T-028)

> **INFORMATIVO.** Medição pontual (G9). Nunca bloqueia: a meta de 1 s (NFR-02) é hipótese e o aparelho de referência é **desconhecido** (R-13). Os valores abaixo são **desta máquina** e da limitação de CPU por software; **não** são o tempo num Android de entrada. Nenhum número aqui foi estimado: tudo vem da saída colada mais abaixo.

## Como reproduzir
`npm run measure:proposal` (opções: `--n 15`, `--no-browser`, `--json`). Precisa do Microsoft Edge instalado (`PW_CHANNEL=chrome` para o Chrome); sem navegador, mede só no Node e diz "não medido" no resto. O domínio (`src/domain/proposal`) é empacotado em memória pelo Vite e carregado em `about:blank`, fora do build do produto. Cenários: `tests/fixtures/proposal-perf.mjs` (fictícios, determinísticos, sem dado real). Leva alguns minutos por causa de `explain` com sugestões. Não está em `test-commands.json`: roda minutos e o tempo varia com a máquina (comando manual, G9).

## Cenários (fatos lidos no código e na saída)
- `nfr02-30-sessoes`: 15 fixos, 10 atividades, 30 sessões pedidas (cenário de NFR-02).
- `max-60x40`: 60 fixos e 40 atividades de 7 sessões (o máximo de RN-73), sem janela.
- `max-60x40-janelas`: igual, com janela preferida de 3 h em cada atividade.
- `max-60x40-lotado`: semana quase cheia (60 fixos longos): só 1 sessão cabe; 279 não cabem; estressa as simulações das sugestões.
- Fato do código (`propose.ts`): a 101ª sessão da semana vai direto a `limit` (RN-73) sem gerar candidatos. Logo o custo real fica **abaixo** da conta teórica de ~1,25 milhão de candidatos (ARCHITECTURE seção 7). O número de candidatos **não foi contado** (não há contador no domínio; não foi alterado).
- `repropose` = `reproposeWeek` com até 10 sementes. Só o cenário `lotado` esgota as 10 (`onlyArrangement`); nos demais devolve na primeira semente que difere (`changed`), então o pior caso de 10 tentativas aparece apenas em `lotado`.

## Ambiente da medição (2026-12-22)
- Máquina: AMD Ryzen 7 5700U, 16 núcleos lógicos, 19 GB, Windows 10 (modelo genérico, sem nome pessoal). Node v26.13.0. Navegador: Microsoft Edge 159.0.4402.72 (Chromium), `channel: msedge`.
- N = 15 repetições por operação, 1 aquecimento descartado. Se a operação é lenta, o script reduz as repetições (mínimo 2) para não passar de ~20 s: o `n` de cada linha está impresso. Com n pequeno (2 a 6) mediana e p95 valem pouco.
- Limitação de CPU: CDP `Emulation.setCPUThrottlingRate` 4x e 6x. É uma **referência hipotética** da lentidão de um aparelho de entrada, sem modelo real.
- Resolução do relógio do Chromium é reduzida (cerca de 0,1 ms): medianas abaixo de ~2 ms são só ordem de grandeza. A mediana em 6x às vezes ficou perto da de 4x em operações curtas pelo mesmo motivo.
- Uma primeira rodada com o código do Node dentro de `vm.createContext` deu valores cerca de 5x maiores no Node (distorção do contexto); foi descartada e o script passou a usar o contexto principal. Os números abaixo são da segunda rodada.

## Saída completa da medição (ms; mediana, p95, máx)
```text
measure:proposal (INFORMATIVO; nunca falha por tempo; valores desta máquina, não do aparelho de referência, R-13)
máquina: AMD Ryzen 7 5700U with Radeon Graphics, 16 núcleos lógicos, 19 GB, win32 10.0.19045; Node v26.13.0
repetições N=15 (até N por operação (menos se lenta; "n" impresso), +1 de aquecimento descartada); meta de referência 1000 ms (NFR-02)

== Node (sem limitação de CPU) ==
- nfr02-30-sessoes: colocadas 14, não colocadas 16, repropose=changed
    propose                n 15  mediana      0.58 ms  p95      0.90 ms  máx      0.90 ms
    explain-sem-sugestoes  n 15  mediana      0.45 ms  p95      0.83 ms  máx      0.83 ms
    explain-com-sugestoes  n 15  mediana      8.31 ms  p95     13.67 ms  máx     13.67 ms
    repropose              n 15  mediana      0.96 ms  p95      1.52 ms  máx      1.52 ms
- max-60x40: colocadas 100, não colocadas 180, repropose=changed
    propose                n 15  mediana      1.72 ms  p95      2.08 ms  máx      2.08 ms
    explain-sem-sugestoes  n 15  mediana      1.77 ms  p95      2.08 ms  máx      2.08 ms
    explain-com-sugestoes  n 15  mediana     89.35 ms  p95     97.76 ms  máx     97.76 ms
    repropose              n 15  mediana      6.87 ms  p95      7.85 ms  máx      7.85 ms
- max-60x40-janelas: colocadas 88, não colocadas 192, repropose=changed
    propose                n 15  mediana      3.97 ms  p95      4.31 ms  máx      4.31 ms
    explain-sem-sugestoes  n 15  mediana      4.08 ms  p95      5.17 ms  máx      5.17 ms
    explain-com-sugestoes  n 15  mediana    419.13 ms  p95    441.89 ms  máx    441.89 ms
    repropose              n 15  mediana     11.48 ms  p95     11.60 ms  máx     11.60 ms
- max-60x40-lotado: colocadas 1, não colocadas 279, repropose=onlyArrangement
    propose                n 15  mediana      6.62 ms  p95      7.10 ms  máx      7.10 ms
    explain-sem-sugestoes  n 15  mediana      6.69 ms  p95      7.56 ms  máx      7.56 ms
    explain-com-sugestoes  n 15  mediana   1204.88 ms  p95   1216.09 ms  máx   1216.09 ms
    repropose              n 15  mediana     72.41 ms  p95     76.91 ms  máx     76.91 ms

Navegador: msedge 159.0.4402.72 (Chromium)

== Chromium, CPU limitada em 1x (CDP Emulation.setCPUThrottlingRate) ==
- nfr02-30-sessoes: colocadas 14, não colocadas 16, repropose=changed
    propose                n 15  mediana      1.40 ms  p95      5.90 ms  máx      5.90 ms
    explain-sem-sugestoes  n 15  mediana      0.70 ms  p95      4.20 ms  máx      4.20 ms
    explain-com-sugestoes  n 15  mediana      5.40 ms  p95     21.70 ms  máx     21.70 ms
    repropose              n 15  mediana      0.70 ms  p95      1.20 ms  máx      1.20 ms
- max-60x40: colocadas 100, não colocadas 180, repropose=changed
    propose                n 15  mediana      1.70 ms  p95      2.60 ms  máx      2.60 ms
    explain-sem-sugestoes  n 15  mediana      1.60 ms  p95      8.40 ms  máx      8.40 ms
    explain-com-sugestoes  n 15  mediana     64.90 ms  p95     69.00 ms  máx     69.00 ms
    repropose              n 15  mediana      4.90 ms  p95      6.00 ms  máx      6.00 ms
- max-60x40-janelas: colocadas 88, não colocadas 192, repropose=changed
    propose                n 15  mediana      2.90 ms  p95      3.00 ms  máx      3.00 ms
    explain-sem-sugestoes  n 15  mediana      2.90 ms  p95      3.00 ms  máx      3.00 ms
    explain-com-sugestoes  n 15  mediana    300.60 ms  p95    348.00 ms  máx    348.00 ms
    repropose              n 15  mediana      8.60 ms  p95      9.90 ms  máx      9.90 ms
- max-60x40-lotado: colocadas 1, não colocadas 279, repropose=onlyArrangement
    propose                n 15  mediana      4.60 ms  p95      4.90 ms  máx      4.90 ms
    explain-sem-sugestoes  n 15  mediana      4.60 ms  p95      4.80 ms  máx      4.80 ms
    explain-com-sugestoes  n 15  mediana    897.60 ms  p95   1032.30 ms  máx   1032.30 ms
    repropose              n 15  mediana     51.80 ms  p95     57.50 ms  máx     57.50 ms

== Chromium, CPU limitada em 4x (CDP Emulation.setCPUThrottlingRate) ==
- nfr02-30-sessoes: colocadas 14, não colocadas 16, repropose=changed
    propose                n 15  mediana      1.00 ms  p95      1.70 ms  máx      1.70 ms
    explain-sem-sugestoes  n 15  mediana      1.00 ms  p95      2.10 ms  máx      2.10 ms
    explain-com-sugestoes  n 15  mediana     26.10 ms  p95     28.70 ms  máx     28.70 ms
    repropose              n 15  mediana      3.10 ms  p95      4.60 ms  máx      4.60 ms
- max-60x40: colocadas 100, não colocadas 180, repropose=changed
    propose                n 15  mediana      5.10 ms  p95      6.50 ms  máx      6.50 ms
    explain-sem-sugestoes  n 15  mediana      5.30 ms  p95      7.50 ms  máx      7.50 ms
    explain-com-sugestoes  n 15  mediana    362.10 ms  p95    374.90 ms  máx    374.90 ms
    repropose              n 15  mediana     26.80 ms  p95     28.40 ms  máx     28.40 ms
- max-60x40-janelas: colocadas 88, não colocadas 192, repropose=changed
    propose                n 15  mediana     16.00 ms  p95     23.50 ms  máx     23.50 ms
    explain-sem-sugestoes  n 15  mediana     16.80 ms  p95     21.40 ms  máx     21.40 ms
    explain-com-sugestoes  n 11  mediana   1714.20 ms  p95   1839.60 ms  máx   1839.60 ms
    repropose              n 15  mediana     51.10 ms  p95     72.70 ms  máx     72.70 ms
- max-60x40-lotado: colocadas 1, não colocadas 279, repropose=onlyArrangement
    propose                n 15  mediana     27.20 ms  p95     31.00 ms  máx     31.00 ms
    explain-sem-sugestoes  n 15  mediana     28.60 ms  p95     30.30 ms  máx     30.30 ms
    explain-com-sugestoes  n  3  mediana   5071.30 ms  p95   5091.60 ms  máx   5091.60 ms
    repropose              n 15  mediana    294.40 ms  p95    307.20 ms  máx    307.20 ms

== Chromium, CPU limitada em 6x (CDP Emulation.setCPUThrottlingRate) ==
- nfr02-30-sessoes: colocadas 14, não colocadas 16, repropose=changed
    propose                n 15  mediana      1.20 ms  p95      2.10 ms  máx      2.10 ms
    explain-sem-sugestoes  n 15  mediana      1.20 ms  p95      2.20 ms  máx      2.20 ms
    explain-com-sugestoes  n 15  mediana     42.20 ms  p95     48.60 ms  máx     48.60 ms
    repropose              n 15  mediana      4.70 ms  p95      7.30 ms  máx      7.30 ms
- max-60x40: colocadas 100, não colocadas 180, repropose=changed
    propose                n 15  mediana      8.30 ms  p95      9.70 ms  máx      9.70 ms
    explain-sem-sugestoes  n 15  mediana      8.90 ms  p95     10.90 ms  máx     10.90 ms
    explain-com-sugestoes  n 15  mediana    578.30 ms  p95    625.50 ms  máx    625.50 ms
    repropose              n 15  mediana     44.00 ms  p95     47.80 ms  máx     47.80 ms
- max-60x40-janelas: colocadas 88, não colocadas 192, repropose=changed
    propose                n 15  mediana     26.20 ms  p95     30.10 ms  máx     30.10 ms
    explain-sem-sugestoes  n 15  mediana     28.20 ms  p95     30.60 ms  máx     30.60 ms
    explain-com-sugestoes  n  6  mediana   2752.60 ms  p95   2794.10 ms  máx   2794.10 ms
    repropose              n 15  mediana     74.50 ms  p95    118.50 ms  máx    118.50 ms
- max-60x40-lotado: colocadas 1, não colocadas 279, repropose=onlyArrangement
    propose                n 15  mediana     43.00 ms  p95     46.00 ms  máx     46.00 ms
    explain-sem-sugestoes  n 15  mediana     42.90 ms  p95     48.20 ms  máx     48.20 ms
    explain-com-sugestoes  n  2  mediana   7985.80 ms  p95   8079.70 ms  máx   8079.70 ms
    repropose              n 15  mediana    481.40 ms  p95    612.30 ms  máx    612.30 ms

critério (mediana > 1000 ms com CPU 4x ou 6x): ACIMA em 4 caso(s): max-60x40-janelas explain-com-sugestoes 4x: mediana 1714 ms; max-60x40-lotado explain-com-sugestoes 4x: mediana 5071 ms; max-60x40-janelas explain-com-sugestoes 6x: mediana 2753 ms; max-60x40-lotado explain-com-sugestoes 6x: mediana 7986 ms
```

## Leitura (fatos medidos)
- `propose`, `explainProposal` sem sugestões e `reproposeWeek`: no pior cenário medido, a mediana com CPU a 6x foi de 43 ms (`propose`), 43 ms (`explain` sem sugestões) e 481 ms (`repropose`, 10 sementes esgotadas): todas abaixo de 1 s.
- `explainProposal` **com sugestões** (tela "Não coube", RN-22): é o único caso acima de 1 s. Com 4x: 1714 ms (`max-60x40-janelas`) e 5071 ms (`max-60x40-lotado`, n = 3); com 6x: 2753 ms e 7986 ms (n = 6 e n = 2). No Node sem limitação: 419 ms e 1205 ms; em Chromium 1x: 301 ms e 898 ms. Causa lida no código: cada atividade que não coube refaz `propose` para testar cada sugestão (até 40 atividades).
- Em `nfr02-30-sessoes` tudo ficou abaixo de 50 ms mesmo a 6x.

## Critério e decisão (R-13, ARCHITECTURE R9)
**Critério:** se a mediana de uma operação do fluxo passar de 1 s com CPU a 4x ou 6x no pior caso, Web Worker ou poda entra no plano para ela; senão, nada muda.
- `propose` e `reproposeWeek` (montar e "propor de novo"): **abaixo do critério** nos quatro cenários. **Sem Web Worker e sem poda de candidatos no MVP**; a ARCHITECTURE seção 7 segue como está. Reavaliar quando houver aparelho real (T-072, D-57).
- `explainProposal` com sugestões: **acima do critério** nos dois cenários mais pesados. Decisão proposta (ADR-0005, aguarda a pessoa): não rodar essas simulações de forma síncrona no pior caso; calcular as sugestões sob demanda (por atividade, ao abrir "Não coube") e, se ainda passar de 1 s, em Web Worker. `explainProposal` sem sugestões serve para selos e contagens.

## O que não foi verificado
- Aparelho real de referência (modelo, Android, Chrome): desconhecido; a limitação de CPU é só um indicativo. Nenhum teste em iPhone/Safari.
- Contagem real de candidatos; a poda (equivalência com a saída atual) não foi implementada nem testada.
- A tela "Não coube" ainda não existe; o custo de render e o de postMessage de um Worker não foram medidos.
- Só um perfil de máquina e de navegador, uma rodada (a variação entre rodadas não foi estimada).
