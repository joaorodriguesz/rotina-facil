import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const json = (file) => JSON.parse(readFileSync(join(root, file), 'utf8'));

test('T-008: sem o navegador WebKit o resultado é "não executado", nunca verde', () => {
  const empty = mkdtempSync(join(tmpdir(), 'rf-sem-webkit-'));
  try {
    const run = spawnSync(process.execPath, ['scripts/run-webkit.mjs'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: empty },
    });
    assert.equal(run.status, 2);
    assert.match(run.stdout, /NÃO EXECUTADO/);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});

test('T-008: a suíte obrigatória roda só o chromium e a webkit é informativa', () => {
  assert.equal(json('package.json').scripts['test:e2e'], 'playwright test --project=chromium');
  const { suites } = json('docs/quality/test-commands.json');
  assert.equal(suites.e2e.required, true);
  assert.equal(suites.webkit.required, false);
});
