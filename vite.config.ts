import { defineConfig } from 'vite';

// base relativo em desenvolvimento e produção (ARCHITECTURE seção 3).
// JSX do Preact via oxc (Vite 8 substituiu o esbuild); sem plugin extra.
export default defineConfig({
  base: './',
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'preact' },
  },
});
