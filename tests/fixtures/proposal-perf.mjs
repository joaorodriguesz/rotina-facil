// Fixture de desempenho da proposta (T-028; NFR-02, R-13, ARCHITECTURE seção 7 "Custo (M6)").
// Cenários DETERMINÍSTICOS (gerador congruencial linear com semente fixa; sem Math.random nem Date) e FICTÍCIOS:
// nenhum dado real da pessoa (D-24). Formato = `ProposalInput` de src/domain/proposal/types.ts, em minutos do dia
// (grade de 15) e dia 0 segunda..6 domingo. Usado por scripts/measure-proposal.mjs.
// Observação de fato, lida em propose.ts: a 101ª sessão colocada na semana vai a `limit` (RN-73, 100 por semana), então
// o custo real de uma tentativa fica abaixo da conta teórica de ~125 mil candidatos quando há mais de 100 sessões pedidas.

/** LCG de 32 bits (Numerical Recipes); só inteiros. */
function makeRng(seed) {
  let s = seed >>> 0;
  return (n) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s % n;
  };
}

const PRIORITIES = ['alta', 'media', 'baixa'];
const WEEK = { activeDays: [0, 1, 2, 3, 4, 5, 6], activeStart: 360, activeEnd: 1320, minGap: 15 };

/** `n` fixos: cada um com 1..`maxDays` dias distintos e duração `minLen..maxLen` min (múltiplos de 15), início dentro do dia ativo. */
function makeFixed(rng, n, { maxDays, minLen, maxLen }) {
  const out = [];
  for (let id = 1; id <= n; id += 1) {
    const count = 1 + rng(maxDays);
    const days = new Set();
    while (days.size < count) days.add(rng(7));
    const len = minLen + 15 * rng((maxLen - minLen) / 15 + 1);
    const start = 360 + 15 * rng((960 - len) / 15 + 1); // termina até 22:00
    out.push({ id, days: [...days].sort((a, b) => a - b), start, end: start + len });
  }
  return out;
}

/** `n` atividades; `windowed` dá a elas uma janela preferida de 3 h. */
function makeActivities(rng, n, { sessions, minLen, maxLen, windowed }) {
  const out = [];
  for (let id = 1; id <= n; id += 1) {
    const minutes = minLen + 15 * rng((maxLen - minLen) / 15 + 1);
    const wStart = 360 + 15 * rng(49); // 06:00..18:00
    out.push({
      id,
      sessions,
      minutes,
      priority: PRIORITIES[rng(3)],
      windows: windowed ? [{ start: wStart, end: wStart + 180 }] : [],
      strict: false,
    });
  }
  return out;
}

/** Os cenários medidos. `description` só orienta quem lê o relatório. */
export function buildScenarios() {
  const nfr = makeRng(2802);
  const max = makeRng(60040);
  const full = makeRng(6040);
  return [
    {
      id: 'nfr02-30-sessoes',
      description: 'NFR-02: 15 fixos, 10 atividades, 30 sessões (3 por atividade), todas colocadas',
      input: { week: WEEK, fixed: makeFixed(nfr, 15, { maxDays: 3, minLen: 60, maxLen: 240 }), activities: makeActivities(nfr, 10, { sessions: 3, minLen: 30, maxLen: 90, windowed: true }) },
    },
    {
      id: 'max-60x40',
      description: 'Máximo de RN-73: 60 fixos, 40 atividades de 7 sessões (280 pedidas; 100 cabem na semana), sem janela',
      input: { week: WEEK, fixed: makeFixed(max, 60, { maxDays: 2, minLen: 15, maxLen: 45 }), activities: makeActivities(max, 40, { sessions: 7, minLen: 15, maxLen: 45, windowed: false }) },
    },
    {
      id: 'max-60x40-janelas',
      description: 'Como max-60x40, mas todas as atividades com janela preferida de 3 h (mais empates e candidatos fora da janela)',
      input: { week: WEEK, fixed: makeFixed(makeRng(60041), 60, { maxDays: 2, minLen: 15, maxLen: 45 }), activities: makeActivities(makeRng(60042), 40, { sessions: 7, minLen: 15, maxLen: 45, windowed: true }) },
    },
    {
      id: 'max-60x40-lotado',
      description: 'Semana quase cheia: 60 fixos longos, 40 atividades de 7 sessões e 60 a 120 min; muita atividade não coube (estressa as sugestões de explainProposal)',
      input: { week: WEEK, fixed: makeFixed(full, 60, { maxDays: 6, minLen: 180, maxLen: 360 }), activities: makeActivities(full, 40, { sessions: 7, minLen: 60, maxLen: 120, windowed: true }) },
    },
  ];
}
