// Testes (Node puro, T-004): catálogo fechado de colorId/iconId, paleta e contraste WCAG (D-34).
// Importa .ts direto (remoção de tipos nativa do Node; importam-se só arquivos sem imports de valor).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { contrast } from '../../scripts/lib/contrast.mjs';
import { COLOR_IDS, INITIAL_TYPE_PRESETS, TYPE_ICON_IDS, isColorId, isIconId } from '../../src/domain/model/type-catalog.ts';
import { FA_SOLID_ICONS } from '../../src/ui/icons/fa-solid.ts';
import { PAGE_BACKGROUND, TYPE_COLORS, TYPE_ICON_NAMES, WHITE } from '../../src/ui/styles/type-palette.ts';

const approved = new Set(JSON.parse(readFileSync(new URL('../../src/ui/icons/approved-icons.json', import.meta.url), 'utf8')).icons.map((i) => i.name));

test('contraste: valores de referência do WCAG', () => {
  assert.equal(contrast('#000000', '#ffffff').toFixed(2), '21.00');
  assert.equal(contrast('#ffffff', '#ffffff').toFixed(2), '1.00');
});

test('catálogo fechado: valor livre é rejeitado', () => {
  assert.ok(isColorId('blue') && isIconId('shapes'));
  for (const bad of ['red;background:url(x)', 'Blue', '', 7, null, undefined, {}]) {
    assert.equal(isColorId(bad), false);
    assert.equal(isIconId(bad), false);
  }
  assert.equal(isIconId('skull'), false);
});

test('cinco tipos iniciais usam ids do catálogo, sem repetição, com "Outros" cinza/formas', () => {
  assert.equal(INITIAL_TYPE_PRESETS.length, 5);
  for (const p of INITIAL_TYPE_PRESETS) assert.ok(isColorId(p.colorId) && isIconId(p.iconId));
  assert.equal(new Set(INITIAL_TYPE_PRESETS.map((p) => p.colorId)).size, 5);
  assert.equal(new Set(INITIAL_TYPE_PRESETS.map((p) => p.iconId)).size, 5);
  assert.deepEqual(INITIAL_TYPE_PRESETS.find((p) => p.key === 'other'), { key: 'other', colorId: 'slate', iconId: 'shapes' });
});

test('todo iconId do catálogo tem ícone embutido e aprovado; todo ícone embutido é aprovado', () => {
  for (const id of TYPE_ICON_IDS) {
    const name = TYPE_ICON_NAMES[id];
    assert.ok(name in FA_SOLID_ICONS, `${id} sem ícone embutido`);
    assert.ok(approved.has(name), `${id} fora da lista aprovada`);
  }
  assert.deepEqual([...approved].sort(), Object.keys(FA_SOLID_ICONS).sort());
  assert.equal(Object.keys(TYPE_COLORS).sort().join(), [...COLOR_IDS].sort().join());
});

test('contraste da paleta: 4,5:1 para texto e 3:1 para elementos gráficos', () => {
  const rows = [];
  for (const id of COLOR_IDS) {
    const c = TYPE_COLORS[id];
    const checks = [
      ['texto branco sobre fixo', contrast(WHITE, c.strong), 4.5],
      ['texto da sessão sobre fundo claro', contrast(c.onSoft, c.soft), 4.5],
      ['ícone/borda forte sobre branco', contrast(c.strong, WHITE), 3],
      ['ícone/borda forte sobre fundo da página', contrast(c.strong, PAGE_BACKGROUND), 3],
      ['borda tracejada forte sobre fundo claro', contrast(c.strong, c.soft), 3],
    ];
    for (const [what, ratio, min] of checks) {
      rows.push(`${id.padEnd(7)} ${what.padEnd(40)} ${ratio.toFixed(2)}:1 (mín. ${min})`);
      assert.ok(ratio >= min, `${id}: ${what} = ${ratio.toFixed(2)} < ${min}`);
    }
  }
  console.log(rows.join('\n'));
});

test('a revisão pinta o tipo com as mesmas cores da paleta (app.css)', () => {
  const css = readFileSync(new URL('../../src/ui/styles/app.css', import.meta.url), 'utf8');
  for (const id of COLOR_IDS) assert.match(css, new RegExp(`\\.swatch\\.c-${id} \\{\\s*background: ${TYPE_COLORS[id].strong};`));
});

test('a grade da semana pinta o tipo com as mesmas cores da paleta (app.css)', () => {
  const css = readFileSync(new URL('../../src/ui/styles/app.css', import.meta.url), 'utf8');
  for (const id of COLOR_IDS) {
    const { strong, soft, onSoft } = TYPE_COLORS[id];
    assert.match(css, new RegExp(`\\.blk\\.c-${id},\\s*\\.blk-day\\.c-${id} \\{\\s*--strong: ${strong};\\s*--soft: ${soft};\\s*--on-soft: ${onSoft};`));
  }
});
