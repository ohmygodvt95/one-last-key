import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    strictPort: true,
    // Same-origin /api in development, like production behind Caddy.
    proxy: { '/api': process.env.VITE_PROXY_API ?? 'http://localhost:8080' },
  },
  test: { environment: 'jsdom', testTimeout: 30000, setupFiles: ['src/test-setup.ts'] },
});
