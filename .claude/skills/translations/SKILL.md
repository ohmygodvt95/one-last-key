---
name: translations
description: Add or change user-facing text in the One Last Key web app, landing page, user guide or extension, in all six languages (vi, en, ja, ko, es, zh). Use whenever a change adds, renames or removes a UI string.
---

# Translations

Six languages everywhere: `vi` (reference and default), `en`, `ja`, `ko`, `es`, `zh` (Simplified). The list is in `apps/web/src/langs.ts` and `apps/extension/src/langs.ts`.

## Web app

| Text | Files |
|---|---|
| UI | `apps/web/src/i18n.ts` (`vi`, `en`; `Dict = typeof vi`), `apps/web/src/locales/{ja,ko,es,zh}.ts` |
| Landing page | `apps/web/src/screens/landingContent.ts` (`landingVi`, `landingEn`), `landingEs`… in the locale files |
| User guide | `apps/web/src/guide/content.ts` (vi, en), the rest in the locale files |

## Extension

- UI: `apps/extension/src/i18n.ts` (`vi`, `en`; `Dict`), `apps/extension/src/locales/{ja,ko,es,zh}.ts`.
- Store and manifest strings: `apps/extension/public/_locales/{vi,en,ja,ko,es,zh_CN}/messages.json`.

## How

1. Add the key to the Vietnamese dictionary first, at the place it belongs (same order in every file), then English, then the four others. The types fail the build if a language misses a key; the shape test in `Landing.test.tsx` compares vi and en.
2. Write natural text in each language, not word-for-word: Vietnamese for Vietnamese readers, "master password" stays in English in Vietnamese. Keep product names (One Last Key, Chrome Web Store as each store localizes it, Google Authenticator) as written.
3. Keep the wording consistent with the existing dictionary (e.g. vi "khóa khôi phục", never "mã khôi phục"; "kho" for the vault).
4. Tests that look for text use the Vietnamese string, so update them with the change.
5. Run `pnpm --filter web test` and `pnpm --filter extension test`, and the typechecks.
