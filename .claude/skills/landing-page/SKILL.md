---
name: landing-page
description: Change the One Last Key landing page (apps/web/src/screens/Landing.tsx, landingContent.ts, the static prerender, screenshots, video, store links). Use for any edit to the home page's text, sections, pictures, links or header.
---

# Landing page

`/` is rendered to static HTML at build time and on the dev server (`apps/web/vite.config.ts` → `prerender.tsx`), and the app takes it over once its script runs. Visitors with JavaScript off see the static page.

## Where things are

- Layout and components: `apps/web/src/screens/Landing.tsx`.
- Text: `apps/web/src/screens/landingContent.ts` (`landingVi`, `landingEn`) and `apps/web/src/locales/{es,ja,ko,zh}.ts` (`landingEs`, … typed `typeof landingVi`).
- Outside links: `apps/web/src/links.ts` (`EXTENSION_URL`, `VIDEO_URL`, `VIDEO_EMBED`, `SOURCE_URL`, `CONTACT_PATH`).
- Pictures: `apps/web/src/screens/shots/` (generated, see below). Static files: `apps/web/public/` (`chrome-web-store.svg`, `video-poster.webp`, `social.png`).
- Motion: `apps/web/src/index.css`, section "Landing page".
- Tests: `apps/web/src/screens/Landing.test.tsx` and `e2e/static-landing.spec.ts`.

## Rules (the tests enforce most of them)

1. **Same output every time.** No state read from the browser, no effects, no animation that starts on mount. State that only changes on a click is fine (the video plays in place on click). The one allowed difference after boot is the Google point in "Free", inside a box of fixed minimum height.
2. **Works without JavaScript.** Sign-in buttons are forms that GET `/signin`; a click-to-play element is a real link first.
3. **Links stay on the site**, except the Chrome Web Store page, the YouTube video and the GitHub repository (`SOURCE_URL`), which open in a new tab with `rel="noopener noreferrer"`. A new outside link needs an exception in both test files and, if it loads anything, in the CSP in `deploy/Caddyfile`.
4. **Nothing loads from third parties until the visitor asks.** Logos and posters are copied into `public/`, not hotlinked (`img-src 'self'`).
5. **Only true claims.** The code is source-available under FSL-1.1-ALv2, so never "open source" / "mã nguồn mở"; no self-host instructions, team sharing / mobile app / unlimited / "every device" wording on the page; autofill is only in the extension for Chromium on a computer. `Landing.test.tsx` greps the HTML for these.
6. **No layout shift.** Every image has `width` and `height`; boxes that may change are reserved.
7. **Six languages.** Every new key goes into `landingVi`, `landingEn` and the four locale files (see the `translations` skill). Vietnamese is the default.

## Screenshots

Real app, made-up data (`e2e/screenshots/demo-vault.json`). With the dev stack up (`dev-stack` skill):

```bash
pnpm --filter extension build:e2e && pnpm screenshots
```

If what a picture shows changes, update its description in `landingContent.ts` (`shots`) and every locale.

## Check

```bash
pnpm --filter web test && pnpm --filter web exec tsc --noEmit -p .
cd e2e && npx playwright test static-landing.spec.ts --trace off
```

Then look at it: take Playwright screenshots at 1440×900 and 390×844 (light and dark) and read them, and click anything new.
