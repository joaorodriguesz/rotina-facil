import { defineConfig } from 'vitest/config';

// Vitest (T-005): ambiente node para domain, interpreter e persistence.
// Sem jsdom por enquanto (testes de UI entram com sua tarefa, com "sim" próprio se exigir dependência).
// Só tests/unit/**/*.test.ts: os *.test.mjs rodam com `npm run test:unit-node` (node --test).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    // Cobertura (T-006, G7): REGISTRO, não bloqueio. Sem `thresholds`: o comando nunca falha por limite.
    // Alvo de 80% de linhas no núcleo (TEST_STRATEGY G7) é lido no relatório. Não mede ui, app, pwa, platform.
    // A proposta (quando existir) vive em src/domain ou src/interpreter e entra pelos globs abaixo.
    coverage: {
      provider: 'v8',
      reportsDirectory: 'coverage',
      reporter: ['text', 'json-summary'],
      include: ['src/domain/**/*.ts', 'src/interpreter/**/*.ts', 'src/persistence/**/*.ts'],
      exclude: ['**/*.d.ts', '**/*.test.ts'],
    },
  },
});
