// Medição INFORMATIVA do tempo da proposta (T-028; NFR-02, R-13, ARCHITECTURE seção 7 e R9). NUNCA falha por tempo.
// Mede propose, explainProposal (sem e com sugestões) e reproposeWeek (até 10 sementes) nos cenários de
// tests/fixtures/proposal-perf.mjs: (1) no Node; (2) em Chromium (Edge instalado, como o e2e) com limitação de CPU por
// CDP (Emulation.setCPUThrottlingRate) em 1x, 4x e 6x. O domínio é empacotado em memória pelo Vite (API `build`, sem
// escrever arquivo e sem tocar no build do produto) e carregado como script em about:blank. Sem dependência nova nem download.
// Os números valem para ESTA máquina; o aparelho de referência é desconhecido (R-13): a limitação de CPU é uma
// referência hipotética, não um aparelho. Uso: node scripts/measure-proposal.mjs [--n 15] [--no-browser] [--json]
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { buildScenarios } from '../tests/fixtures/proposal-perf.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const N = Math.max(3, Number.parseInt(arg('--n') ?? '15', 10) || 15);
const WARMUP = 1;
const RATES = [1, 4, 6];
const BUDGET_MS = 1000; // meta de NFR-02 (hipótese, não bloqueante)
const asJson = process.argv.includes('--json');
const log = (...a) => {
  if (!asJson) console.log(...a);
};

/** Autocontida: roda igual no Node e dentro da página (é serializada para o navegador). */
function runBench(api, scenarios, n, warmup) {
  const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
  const stat = (times) => {
    const s = [...times].sort((a, b) => a - b);
    return { median: pct(s, 0.5), p95: pct(s, 0.95), max: s[s.length - 1] };
  };
  const out = [];
  for (const sc of scenarios) {
    const base = api.propose(sc.input, 0);
    const current = base.ok ? base.value.sessions : [];
    const ops = {
      propose: () => api.propose(sc.input, 0),
      'explain-sem-sugestoes': () => api.explainProposal(sc.input, 0, { suggestions: false }),
      'explain-com-sugestoes': () => api.explainProposal(sc.input, 0),
      repropose: () => api.reproposeWeek(sc.input, current, 0),
    };
    const res = { id: sc.id, description: sc.description, ops: {}, info: {} };
    for (const [name, fn] of Object.entries(ops)) {
      // Aquecimento cronometrado; as repetições caem para 2..n se a operação for lenta (orçamento de ~20 s por operação).
      let last;
      const w0 = performance.now();
      for (let i = 0; i < warmup; i += 1) last = fn();
      const warm = (performance.now() - w0) / warmup;
      const reps = Math.max(2, Math.min(n, Math.floor(20000 / Math.max(warm, 1))));
      const times = [];
      for (let i = 0; i < reps; i += 1) {
        const t0 = performance.now();
        last = fn();
        times.push(performance.now() - t0);
      }
      res.ops[name] = { ...stat(times), n: times.length };
      if (name === 'propose') res.info = { ok: last.ok, placed: last.ok ? last.value.sessions.length : null, unplaced: last.ok ? last.value.unplaced.length : null };
      if (name === 'repropose') res.info.reproposeKind = last.ok ? last.value.kind : 'erro';
    }
    out.push(res);
  }
  return out;
}

// Empacota o domínio da proposta em um script IIFE na memória (nada é gravado).
const built = await build({
  root,
  configFile: false,
  logLevel: 'silent',
  build: { write: false, minify: false, lib: { entry: path.join(root, 'src/domain/proposal/index.ts'), formats: ['iife'], name: 'RfProposal' } },
});
const outputs = Array.isArray(built) ? built.flatMap((b) => b.output) : built.output;
const code = outputs.find((o) => o.type === 'chunk').code;
const scenarios = buildScenarios();

const machine = {
  cpu: os.cpus()[0]?.model?.replace(/\s+/g, ' ').trim() ?? 'desconhecido',
  cores: os.cpus().length,
  ramGB: Math.round(os.totalmem() / 2 ** 30),
  os: `${os.platform()} ${os.release()}`,
  node: process.version,
};
log('measure:proposal (INFORMATIVO; nunca falha por tempo; valores desta máquina, não do aparelho de referência, R-13)');
log(`máquina: ${machine.cpu}, ${machine.cores} núcleos lógicos, ${machine.ramGB} GB, ${machine.os}; Node ${machine.node}`);
log(`repetições N=${N} (até N por operação (menos se lenta; "n" impresso), +${WARMUP} de aquecimento descartada); meta de referência ${BUDGET_MS} ms (NFR-02)`);

const fmt = (x) => x.toFixed(2).padStart(9);
const print = (title, results) => {
  log(`\n== ${title} ==`);
  for (const r of results) {
    log(`- ${r.id}: colocadas ${r.info.placed}, não colocadas ${r.info.unplaced}, repropose=${r.info.reproposeKind}`);
    for (const [op, s] of Object.entries(r.ops)) log(`    ${op.padEnd(22)} n ${String(s.n).padStart(2)}  mediana ${fmt(s.median)} ms  p95 ${fmt(s.p95)} ms  máx ${fmt(s.max)} ms`);
  }
};

const report = { machine, n: N, node: null, browser: null };
try {
  // Contexto principal (um vm.createContext deixa os acessos globais mais lentos e distorce a medição).
  const api = new Function(`${code}\n;return RfProposal;`)();
  report.node = runBench(api, scenarios, N, WARMUP);
  print('Node (sem limitação de CPU)', report.node);
} catch (e) {
  log(`Node: não medido (${e instanceof Error ? e.message : e})`);
}

if (!process.argv.includes('--no-browser')) {
  let browser;
  try {
    const { chromium } = await import('@playwright/test');
    browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'msedge' });
    report.browser = { version: browser.version(), channel: process.env.PW_CHANNEL || 'msedge', rates: {} };
    const page = await browser.newPage();
    await page.goto('about:blank');
    await page.addScriptTag({ content: code });
    const cdp = await page.context().newCDPSession(page);
    for (const rate of RATES) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      report.browser.rates[rate] = await page.evaluate(
        ([fnSrc, sc, n, w]) => new Function(`return (${fnSrc})`)()(window.RfProposal, sc, n, w),
        [runBench.toString(), scenarios, N, WARMUP],
      );
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    log(`\nNavegador: ${report.browser.channel} ${report.browser.version} (Chromium)`);
    for (const rate of RATES) print(`Chromium, CPU limitada em ${rate}x (CDP Emulation.setCPUThrottlingRate)`, report.browser.rates[rate]);
  } catch (e) {
    log(`\nChromium: não medido (${e instanceof Error ? e.message.split('\n')[0] : e})`);
  } finally {
    await browser?.close();
  }
}

// Critério da decisão (R-13, ARCHITECTURE R9): se a MEDIANA de propose, explain (com sugestões) ou repropose passar de 1 s
// com a CPU limitada a 4x ou 6x em algum cenário, Worker/poda entra no plano; senão, sem Worker no MVP. Só informa.
const over = [];
// Sem as duas taxas medidas não há veredito "nenhum caso acima" (--no-browser, sem navegador ou falha no meio da medição).
const missing = [4, 6].filter((rate) => !report.browser?.rates?.[rate]);

for (const rate of [4, 6]) {
  const rows = report.browser?.rates?.[rate];
  if (!rows) continue;
  for (const r of rows) {
    for (const [op, s] of Object.entries(r.ops)) {
      if (op !== 'explain-sem-sugestoes' && s.median > BUDGET_MS) over.push(`${r.id} ${op} ${rate}x: mediana ${s.median.toFixed(0)} ms`);
    }
  }
}

if (missing.length) log(`\ncritério: NÃO MEDIDO com CPU ${missing.map((r) => `${r}x`).join(' e ')}; sem veredito (a decisão não pode ser tomada só com o Node)${over.length ? `. Já acima no que foi medido: ${over.join('; ')}` : ''}.`);
else log(`\ncritério (mediana > ${BUDGET_MS} ms com CPU 4x ou 6x): ${over.length ? `ACIMA em ${over.length} caso(s): ${over.join('; ')}` : 'nenhum caso acima da meta'}`);
if (asJson) console.log(JSON.stringify(report, null, 2));
