import { createHash } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { type Plugin, type ViteDevServer, build } from 'vite';
import { defineConfig } from 'vitest/config';

const root = import.meta.dirname;
/** Where the site is published: Open Graph needs absolute URLs. Self-hosted builds may set VITE_SITE_URL. */
const SITE_URL = (process.env.VITE_SITE_URL ?? 'https://onelastkey.com').replace(/\/+$/, '');
const BOOT_DEV_PATH = '/boot.js';
const STATIC_MARK = '<!--static-->';

/**
 * Makes index.html a real page instead of an empty shell:
 *  - the landing page (both languages) and the splash are rendered from the React components
 *    (src/prerender.tsx) into #root, so they are on screen before any script has run;
 *  - a tiny classic script (src/boot/entry.ts) is linked first in <head>; before first paint it
 *    picks the theme, the language and which of those blocks shows. The CSP has no 'unsafe-inline'
 *    for scripts, so it is a file; in a build it is content-hashed under /assets (cached forever);
 *  - without JavaScript the dark theme still follows the system: the `.dark` tokens of theme.css
 *    are repeated for `html.no-js` inside a media query;
 *  - the two Inter subsets the page needs are preloaded.
 * The dev server does the same on every request, so development and e2e see the production page.
 */
function staticPage(): Plugin {
  let server: ViteDevServer | undefined;
  let isBuild = false;
  let isSsr = false;
  let bootFile = '';

  const bootCode = async () => {
    const out = await build({
      configFile: false,
      root,
      logLevel: 'silent',
      build: { write: false, minify: true, target: 'es2020', lib: { entry: 'src/boot/entry.ts', formats: ['iife'], name: 'olkBoot' } },
    });
    const chunk = (Array.isArray(out) ? out[0] : out) as { output: { code?: string }[] };
    return chunk.output[0]!.code!;
  };

  const noJsDark = () => {
    const css = readFileSync(resolve(root, '../../packages/ui/src/theme.css'), 'utf8');
    const start = css.indexOf('\n.dark {');
    const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('\n}', start));
    const rules = body
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .join('');
    return `@media (prefers-color-scheme:dark){html.no-js{${rules}}}`;
  };

  /** In a build: bundle prerender.tsx for Node with this same config (so asset URLs carry the same hashes), run it once. */
  const renderInBuild = async () => {
    const dir = resolve(root, 'node_modules/.prerender');
    await build({ root, logLevel: 'warn', build: { ssr: 'src/prerender.tsx', outDir: dir, emptyOutDir: true, copyPublicDir: false, minify: false } });
    try {
      const mod = (await import(`${pathToFileURL(resolve(dir, 'prerender.js')).href}?t=${Date.now()}`)) as { renderStatic(): string };
      return mod.renderStatic();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  return {
    name: 'olk-static-page',
    config(_c, env) {
      isBuild = env.command === 'build';
      isSsr = !!env.isSsrBuild;
    },
    configureServer(s) {
      server = s;
      // The contact page is a static file (public/contact.html); in production Caddy maps /contact to it.
      s.middlewares.use((req, _res, next) => {
        if (req.url?.split('?')[0] === '/contact') req.url = '/contact.html';
        next();
      });
      s.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== BOOT_DEV_PATH) return next();
        bootCode().then(
          (code) => {
            res.setHeader('Content-Type', 'text/javascript');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(code);
          },
          (e) => next(e),
        );
      });
    },
    async buildStart() {
      if (!isBuild || isSsr) return;
      const code = await bootCode();
      bootFile = `assets/boot-${createHash('sha256').update(code).digest('hex').slice(0, 10)}.js`;
      this.emitFile({ type: 'asset', fileName: bootFile, source: code });
    },
    transformIndexHtml: {
      order: 'post',
      async handler(html, ctx) {
        if (isSsr) return html;
        const staticHtml = server ? ((await server.ssrLoadModule('/src/prerender.tsx')) as { renderStatic(): string }).renderStatic() : await renderInBuild();
        const fonts = Object.keys(ctx.bundle ?? {}).filter((f) => /inter-(latin|vietnamese)-wght-normal-[\w-]+\.woff2$/.test(f));
        const head = [
          `<script src="${server ? BOOT_DEV_PATH : `/${bootFile}`}"></script>`,
          ...fonts.map((f) => `<link rel="preload" as="font" type="font/woff2" href="/${f}" crossorigin />`),
          `<style>${noJsDark()}</style>`,
        ].join('\n    ');
        if (!html.includes(STATIC_MARK)) throw new Error(`index.html lost its ${STATIC_MARK} marker`);
        return html
          .replaceAll('__SITE_URL__', SITE_URL)
          .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${head}`)
          .replace(STATIC_MARK, () => staticHtml);
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), staticPage()],
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    strictPort: true,
    // Same-origin /api in development, like production behind Caddy.
    proxy: { '/api': process.env.VITE_PROXY_API ?? 'http://localhost:8080' },
  },
  test: { environment: 'jsdom', testTimeout: 30000, setupFiles: ['src/test-setup.ts'] },
});
