// T-085 (R-22): contraste WCAG 2.2 das cores da interface fora da paleta de tipos (essa é de type-palette.test.mjs).
// `node --test tests/unit/ui-contrast.test.mjs` imprime as razões registradas em docs/quality/ACCESSIBILITY.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { contrast } from '../../scripts/lib/contrast.mjs';
import { TYPE_COLORS } from '../../src/ui/styles/type-palette.ts';

// [uso, frente, fundo, mínimo]: 4,5 para texto; 3 para borda de controle, foco e marca gráfica
const PAIRS = [
  ['texto sobre branco', '#0f172a', '#ffffff', 4.5],
  ['texto sobre o fundo da página', '#0f172a', '#f8fafc', 4.5],
  ['texto auxiliar sobre branco', '#475569', '#ffffff', 4.5],
  ['texto auxiliar sobre o fundo da página', '#475569', '#f8fafc', 4.5],
  ['texto auxiliar na coluna de hoje', '#475569', '#f0fdfa', 4.5],
  ['botão desabilitado (isento, medido)', '#475569', '#e2e8f0', 4.5],
  ['texto sobre resumo e selo', '#0f172a', '#f1f5f9', 4.5],
  ['texto marcado', '#0f172a', '#fde68a', 4.5],
  ['marca como texto sobre branco', '#0f766e', '#ffffff', 4.5],
  ['destino atual na barra', '#0f766e', '#e0f2f0', 4.5],
  ['branco sobre a marca', '#ffffff', '#0f766e', 4.5],
  ['erro e "agora" sobre branco', '#b91c1c', '#ffffff', 4.5],
  ['contador de pendentes', '#ffffff', '#b91c1c', 4.5],
  ['aviso sobre branco', '#78350f', '#ffffff', 4.5],
  ['aviso âmbar', '#78350f', '#fef3c7', 4.5],
  ['aviso de arquivo sem cifra', '#78350f', '#fffbeb', 4.5],
  ['aviso de sem espaço', '#7f1d1d', '#fee2e2', 4.5],
  ['faixa do lembrete e chip marcado', '#ffffff', '#0f172a', 4.5],
  ['ajuda na faixa do lembrete', '#e2e8f0', '#0f172a', 4.5],
  ['borda de campo e de chip', '#64748b', '#ffffff', 3],
  ['borda da lacuna livre', '#64748b', '#ffffff', 3],
  ['foco sobre branco', '#0f766e', '#ffffff', 3],
  ['foco sobre o fundo da página', '#0f766e', '#f8fafc', 3],
  ['foco na faixa do lembrete', '#ffffff', '#0f172a', 3],
  ['"toque aqui" do tutorial', '#b45309', '#f8fafc', 3],
];

const css = readFileSync(new URL('../../src/ui/styles/app.css', import.meta.url), 'utf8').toLowerCase();
// separadores e trilhos: o controle ou o estado é identificado por texto, ícone ou forma (WCAG 1.4.11 não os exige)
const DECORATIVE = ['#e2e8f0'];

test('R-22: toda combinação de texto e de borda da interface passa do mínimo', (t) => {
  for (const [use, front, back, min] of PAIRS) {
    const ratio = contrast(front, back);
    t.diagnostic(`${use}: ${front} sobre ${back} = ${ratio.toFixed(2)} (mínimo ${min})`);
    assert.ok(ratio >= min, `${use}: ${ratio.toFixed(2)} < ${min}`);
  }
});

test('R-22: cor nova em app.css precisa entrar na medição', () => {
  const measured = new Set([
    ...PAIRS.flatMap(([, front, back]) => [front, back]),
    ...Object.values(TYPE_COLORS).flatMap((c) => Object.values(c)),
    ...DECORATIVE,
  ].map((c) => String(c).toLowerCase()));
  const used = (css.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/g) ?? []).map((c) => (c.length === 4 ? `#${[...c.slice(1)].map((d) => d + d).join('')}` : c));
  assert.deepEqual([...new Set(used)].filter((c) => !measured.has(c)), []);
});
