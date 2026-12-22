// Gera os PNG do app a partir dos SVG em public/icons/ (T-094). Uso manual, só quando o desenho mudar:
//   node scripts/render-icons.mjs
// Usa o Playwright e o navegador já instalados (padrão: Edge; PW_CHANNEL troca). Nada é baixado.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'msedge' });
try {
  const page = await browser.newPage();
  for (const [source, name] of [['icon.svg', 'icon'], ['icon-maskable.svg', 'icon-maskable']]) {
    const svg = await readFile(path.join(dir, source), 'utf8');
    for (const size of [192, 512]) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
      await page.screenshot({ path: path.join(dir, `${name}-${size}.png`), omitBackground: true });
      console.log(`${name}-${size}.png`);
    }
  }
} finally {
  await browser.close();
}
