// T-007: a CSP é injetada só pelo build, como primeiro filho do <head> (SEC-01..05).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CSP, CSP_META, injectCsp, firstHeadChild } from '../../scripts/lib/csp.mjs';

const root = path.resolve(import.meta.dirname, '..', '..');

test('a política não tem unsafe-inline nem unsafe-eval e fecha base-uri e form-action', () => {
  assert.doesNotMatch(CSP, /unsafe-/);
  for (const d of ["base-uri 'none'", "form-action 'none'", "object-src 'none'", "frame-src 'none'", "default-src 'self'"]) {
    assert.ok(CSP.includes(d), d);
  }
});

test('injectCsp coloca a meta como primeiro filho do <head>', () => {
  const out = injectCsp('<!doctype html><html><head>\n<meta charset="UTF-8"><title>x</title></head><body></body></html>');
  assert.equal(firstHeadChild(out), CSP_META);
});

test('injectCsp recusa HTML que já tem CSP', () => {
  assert.throws(() => injectCsp(`<html><head>${CSP_META}</head></html>`));
});

test('index.html de desenvolvimento não duplica a CSP', () => {
  assert.doesNotMatch(readFileSync(path.join(root, 'index.html'), 'utf8'), /content-security-policy/i);
});

test('build real: dist/index.html tem a CSP exata como primeiro filho do <head>, e uma só', () => {
  const out = mkdtempSync(path.join(os.tmpdir(), 'rf-build-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs'), '--outDir', out], { cwd: root, stdio: 'pipe' });
    const html = readFileSync(path.join(out, 'index.html'), 'utf8');
    assert.equal(firstHeadChild(html), CSP_META);
    assert.equal((html.match(/Content-Security-Policy/gi) ?? []).length, 1);
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, 'sem script inline');
    assert.match(html, /src="\.\//, 'caminhos relativos (base ./)');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
