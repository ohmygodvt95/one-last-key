# Tooltips, user guide and guided tour

Date: 2026-11-28. Branch `feat/tooltips-guide`. Spec: `docs/superpowers/specs/2026-11-28-one-last-key-redesign-design.md` (constraints unchanged: semantic tokens only, vi + en for every string, no backend / schema / manifest / CSP change, no new dependency).

## Goal

A. One readable tooltip for the web vault and the extension, replacing the browser's native `title=` on controls.
B. A user guide screen in the web vault (`/guide`, `/guide/<section>`) and a guided tour over the real UI that starts once for a person who has not seen it.

## Decisions

| Matter | Decision | Why |
| --- | --- | --- |
| Tooltip engine | Radix Tooltip (already in the repo) behind `Tooltip` in `packages/ui/src/overlays.tsx`; a `TooltipProvider` at each app root gives one open delay and instant re-open between neighbours. A `Tooltip` without a provider still works (it brings its own) | Unit tests and small trees need no setup |
| Icon buttons | `IconButton` shows its `label` in a `Tooltip` by itself (no native `title`), keeps `aria-label`; `shortcut` adds key caps; `tooltip={false}` opts out | One change covers most icon-only buttons; the tooltip is never the only name |
| Other `title=` | Icon-only `<button>` / `<a>` / `Button` get `Tooltip` + `aria-label`. `title` stays only on the field icon in the page's closed shadow root (`content/ui.ts`) and inside the in-page iframe (`frame/Menu.tsx`): the iframe is sized to its content, a tooltip would be clipped, and both files belong to a concurrent bug fix | Consistency; no clipped tooltips |
| Touch | Radix does not open a tooltip for touch pointers; nothing extra | |
| Tour seen | `tourSeen?: true` in the encrypted settings item, read with `tourSeen(items)`, written with `saveTourSeen(store)` (`packages/core/src/settings.ts`). Absent = not seen. Old clients carry the unknown key through `getSettings` (`...rest`) and never look at it | Follows the account across devices; nothing readable on the server |
| Tour engine | Own `Tour` in `packages/ui/src/tour.tsx` on Radix Dialog (focus trap, Esc, focus restore, `role=dialog` so the vault's global shortcuts are suspended) with a spotlight (one fixed box with a huge shadow) and a popover placed by a pure, unit-tested function. No third-party library | No dependency, our tokens, CSP untouched |
| Steps without a target | Each step lists candidate selectors; the first visible one wins. `optional` steps with no visible target are dropped when the tour opens; the others are shown centred | Mobile layout and an empty vault never point at nothing |
| Auto-start | Once per unlock, shortly after the vault appears, when no form, dialog or menu is open and `tourSeen` is absent; on a screen without the list (a deep link to Settings) the list step is left out. Skip, Done and Esc all save `tourSeen`. Locking unmounts the vault and with it the tour | Never over setup, recovery key, lock screen or dialogs; the same on every route, so the e2e helper can rely on it |
| Guide content | Text in `apps/web/src/guide/content.ts` (vi + en, same shape, merged into the dictionaries of `i18n.ts`); the shortcut tables render from `SHORTCUTS` through a `ShortcutList` shared with the `?` dialog | Cannot drift |
| Guide route | `{ view: 'guide'; section }` in `route.ts`; picking a section pushes a history entry, so Back returns to the previous section | Deep links and Back |
| e2e | `createVault()` in `e2e/helpers.ts` skips the tour once (the real Skip button, waiting for the settings save); `createVault(page, pw, { tour: 'keep' })` leaves it for the tour specs | Existing flows unchanged, nothing weakened |

## Tasks

1. `packages/ui`: `TooltipProvider`, better `Tooltip` (arrow, max width, wrap, collision padding), `IconButton` tooltip; tests first.
2. Replace native `title` in `packages/ui`, `apps/web`, `apps/extension/src/popup`; providers at the roots.
3. `packages/core`: `tourSeen` / `saveTourSeen`, tolerant read; tests first.
4. `packages/ui`: `placeTour` + `Tour`; tests first.
5. Web: route `guide`, `ShortcutList`, guide content + `GuideView`, entries in sidebar, account menu, shortcuts dialog, Quick Find.
6. Web: tour steps, auto-start, replay, save seen.
7. e2e: helper, `guide.spec.ts`, `tour.spec.ts`, `tooltips.spec.ts`, `phase4-screenshots.spec.ts` (runs with `SHOT_DIR`).
8. Verify: `pnpm test`, `pnpm typecheck`, both builds, full e2e; review the screenshots.

## Review focus

1. Every icon-only control still has an accessible name; no tooltip is the only name.
2. A settings item written by this version is read and re-saved by the extension (and older code paths) without losing `tourSeen` or anything else.
3. The tour never opens over setup, the recovery key, the lock screen or another dialog; a lock ends it.
4. Guide statements match what the product does today.
