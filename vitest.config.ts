import { defineConfig } from 'vitest/config';

// Vitest (T-005): ambiente node para domain, interpreter e persistence.
// Sem jsdom por enquanto (testes de UI entram com sua tarefa, com "sim" próprio se exigir dependência).
// Só tests/unit/**/*.test.ts: os *.test.mjs rodam com `npm run test:unit-node` (node --test).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
  },
});
