import { defineConfig } from 'vite';

// Content scripts cannot be ES modules: bundle everything into one IIFE.
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'chrome116',
    lib: { entry: 'src/content/index.ts', formats: ['iife'], name: 'myPasswordContent', fileName: () => 'content.js' },
  },
});
