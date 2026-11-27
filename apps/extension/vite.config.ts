import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Pages (popup, auth callback, in-page frame, clipboard helper) and the service worker as ES modules.
// The content script is built separately as an IIFE (vite.content.config.ts).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome116',
    modulePreload: false,
    rollupOptions: {
      input: { popup: 'popup.html', callback: 'callback.html', frame: 'frame.html', offscreen: 'offscreen.html', background: 'src/background/index.ts' },
      output: { entryFileNames: (c) => (c.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js') },
    },
  },
  test: { environment: 'jsdom', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
