// Rastreabilidade RN -> teste (T-005, G6, D-56). Node ESM, sem dependências.
// Fonte das RN: tabela de docs/requirements/BUSINESS_RULES.md (linhas `| RN-NN | ... | <status> |`).
// RN "confirmada" = coluna de status começando por "Confirmada". Status mistos ("Meta: Confirmada ...",
// "Confirmada (conceito); limite = hipótese"), "Proposta" e "Hipótese" NÃO bloqueiam até serem confirmados;
// "Confirmada (...)" com ressalva entre parênteses conta como confirmada.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const RN_ID = /\bRN-\d{2}\b/g;
// Citação = ID dentro do TÍTULO de it/test/describe (string na mesma linha da chamada, no início da linha).
const TITLE_CALL = /^\s*(?:it|test|describe)(?:\.[A-Za-z]+)*\s*\(\s*(['"`])(.*?)\1/;
const TEST_FILE = /\.test\.(?:ts|tsx|js|mjs|mts)$/;

/** Lê as RN do documento. Devolve [{ id, status, confirmed }]. */
export function parseRules(markdown) {
  const rules = [];
  for (const line of markdown.split(/\r?\n/)) {
    const m = /^\|\s*(RN-\d{2})\s*\|/.exec(line);
    if (!m) continue;
    const cells = line.split('|');
    const status = (cells[cells.length - 2] ?? '').trim();
    rules.push({ id: m[1], status, confirmed: /^Confirmada\b/.test(status) });
  }
  return rules;
}

/** IDs RN citados nos títulos de testes de um texto de arquivo de teste. */
export function extractCitations(source) {
  const ids = new Set();
  for (const line of source.split(/\r?\n/)) {
    const m = TITLE_CALL.exec(line);
    if (m) for (const id of m[2].match(RN_ID) ?? []) ids.add(id);
  }
  return ids;
}

function walkTests(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    if (name === 'node_modules' || name === 'fixtures') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkTests(full));
    else if (TEST_FILE.test(name)) out.push(full);
  }
  return out;
}

export const RULES = ['uncovered-confirmed-rn', 'stale-pending'];
const E = (rule, message) => ({ rule, message });

/**
 * Confere a rastreabilidade. Cada erro tem `rule` (uma de RULES ou "config") e `message`.
 * @returns {{ errors: {rule: string, message: string}[], confirmed: number, covered: number, pending: number, rules: number }}
 */
export function checkTrace({ rulesFile, testsDir, pendingFile }) {
  const errors = [];
  if (!existsSync(rulesFile)) return { errors: [E('config', `fonte das RN não encontrada: ${rulesFile}`)], confirmed: 0, covered: 0, pending: 0, rules: 0 };
  const rules = parseRules(readFileSync(rulesFile, 'utf8'));
  if (rules.length === 0) errors.push(E('config', 'nenhuma RN encontrada na fonte (formato da tabela mudou?)'));

  const cited = new Set();
  for (const file of walkTests(testsDir)) for (const id of extractCitations(readFileSync(file, 'utf8'))) cited.add(id);

  let pending = [];
  if (existsSync(pendingFile)) {
    try {
      const parsed = JSON.parse(readFileSync(pendingFile, 'utf8'));
      if (!Array.isArray(parsed.pending) || !parsed.pending.every((x) => typeof x === 'string')) throw new Error('campo "pending" deve ser lista de textos');
      pending = parsed.pending;
    } catch (e) {
      errors.push(E('config', `lista "a cobrir" inválida (${pendingFile}): ${e.message}`));
    }
  } else errors.push(E('config', `lista "a cobrir" não encontrada: ${pendingFile}`));

  const byId = new Map(rules.map((r) => [r.id, r]));
  const pendingSet = new Set(pending);
  const confirmed = rules.filter((r) => r.confirmed);
  for (const r of confirmed) {
    if (!cited.has(r.id) && !pendingSet.has(r.id)) errors.push(E('uncovered-confirmed-rn', `${r.id} (confirmada) não tem teste que cite o ID e não está em trace-pending.json`));
  }
  for (const id of pendingSet) {
    const r = byId.get(id);
    if (!r) errors.push(E('stale-pending', `${id} está em trace-pending.json mas não existe na fonte das RN`));
    else if (!r.confirmed) errors.push(E('stale-pending', `${id} está em trace-pending.json mas não é confirmada (${r.status}); remova da lista`));
    else if (cited.has(id)) errors.push(E('stale-pending', `${id} já tem teste que cita o ID; remova de trace-pending.json`));
  }
  if (pending.length !== pendingSet.size) errors.push(E('stale-pending', 'trace-pending.json tem IDs repetidos'));
  const covered = confirmed.filter((r) => cited.has(r.id)).length;
  return { errors, confirmed: confirmed.length, covered, pending: pendingSet.size, rules: rules.length };
}
