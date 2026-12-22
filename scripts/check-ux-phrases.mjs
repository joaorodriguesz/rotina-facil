// Verifica que as frases obrigatórias de UX (docs/ux/frases-obrigatorias.json)
// existem nos arquivos indicados. Node puro, sem dependências.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lista = JSON.parse(readFileSync(resolve(raiz, 'docs/ux/frases-obrigatorias.json'), 'utf8'));
const cache = new Map();
const falhas = [];

if (!Array.isArray(lista) || lista.length === 0) {
  console.error('check:ux FALHOU: a lista de frases obrigatórias está vazia.');
  process.exit(1);
}

for (const { arquivo, frase, origem } of lista) {
  if (!cache.has(arquivo)) {
    try {
      cache.set(arquivo, readFileSync(resolve(raiz, arquivo), 'utf8'));
    } catch {
      cache.set(arquivo, null);
    }
  }
  const texto = cache.get(arquivo);
  if (texto === null) falhas.push(`${arquivo}: arquivo não encontrado (${origem})`);
  else if (!texto.includes(frase)) falhas.push(`${arquivo}: frase ausente "${frase}" (${origem})`);
}

if (falhas.length > 0) {
  console.error(`check:ux FALHOU (${falhas.length} de ${lista.length}):`);
  for (const f of falhas) console.error(`- ${f}`);
  process.exit(1);
}
console.log(`check:ux ok: ${lista.length} frases encontradas.`);
