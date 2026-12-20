# Phase 2 Report — contact / videos / self-training (AR + EN)

**Date:** 2026-12-12  
**Reference:** Phase 1 pattern (verbatim `seham-studio` HTML via Route Handlers)

## Routes migrated (URLs unchanged)

| Arabic | English | Source |
|--------|---------|--------|
| `/contact.html` | `/en/contact.html` | `contact.html`, `en/contact.html` |
| `/videos.html` | `/en/videos.html` | `videos.html`, `en/videos.html` |
| `/self-training.html` | `/en/self-training.html` | `self-training.html`, `en/self-training.html` |

**Implementation:** `route.ts` under `(studio-rtl)` and `(studio-ltr)` → `createStudioHtmlGet()` streams canonical HTML bytes from `seham-studio/`.

**Route groups:** `(studio-rtl)` / `(studio-ltr)` — same studio split as Phase 1 (not renamed to a single `(studio)` folder to avoid churn).

## Tests

| Suite | Result |
|-------|--------|
| `npm run typecheck` | pass |
| `npm run build` | pass — routes listed for all 6 paths + Phase 1 + `/os`, `/api/*` |
| Visual vs Phase 0 (`phase2-baseline-compare`) | **24 / 24** passed, **0 px** diff every cell |
| Functional (`phase2-final-verify`) | **6 / 6** — HTTP 200, SEO, menu, lang switch, page-specific interactions, no asset/console errors |

**Run locally** (fresh build + server; use a free port if 3010 is an old instance):

```powershell
cd backend
npm run build
$env:STUDIO_VISUAL_PORT="3020"
npm run test:studio-phase2-visual
```

Artifacts: `visual-compare-report.json`, `final-verify-report.json`, `playwright-output/`.

## Visual comparison (pixel diff vs Phase 0)

All viewports **375 / 768 / 1280 / 1440** — **0** for every page/locale (see `visual-compare-report.json`).

## Functional notes

- **Contact:** mailto links; `nav.contact-doors` (AR) / `nav.book-doors` (EN) internal links — no backend form API.
- **Videos:** Instagram `video-link` tiles; lazy-loaded images from `public/img/`.
- **Self-training:** `#selfTrainingForm` with inline `submit` → `mailto:` (unchanged); honeypot `#st_hp`; uses `coaching-v2.css` + `studio.js`.

## Known source quirks (preserved — not “fixed”)

- **`en/self-training.html`:** `<html dir="rtl" lang="ar">` per original file (Phase 0 documented). Served verbatim.

## Files added / changed

**New routes**

- `backend/src/app/(studio-rtl)/contact.html/route.ts`
- `backend/src/app/(studio-rtl)/videos.html/route.ts`
- `backend/src/app/(studio-rtl)/self-training.html/route.ts`
- `backend/src/app/(studio-ltr)/en/contact.html/route.ts`
- `backend/src/app/(studio-ltr)/en/videos.html/route.ts`
- `backend/src/app/(studio-ltr)/en/self-training.html/route.ts`

**Content JSON** (extract)

- `backend/src/studio/content/contact.{ar,en}.json`
- `backend/src/studio/content/videos.{ar,en}.json`
- `backend/src/studio/content/self-training.{ar,en}.json`

**Tooling / tests**

- `backend/playwright.studio-phase2-visual.config.ts`
- `backend/tests/studio-phase2-visual/phase2-baseline-compare.spec.ts`
- `backend/tests/studio-phase2-visual/phase2-final-verify.spec.ts`
- `docs/nextjs-migration/phase2/*` (this report + JSON outputs)

**Updated**

- `backend/scripts/studio-extract-bodies.mts` — Phase 2 pages in extract list
- `backend/package.json` — `test:studio-phase2-visual`

**Not modified**

- `seham-studio/**` sources (read-only at serve time)
- APIs, Payload, Academy OS, DB, `vercel.json`
- Phase 1 pages beyond shared extract script
- No deploy

## Residual / ops

- Restart `next start` after `build` so `localhost:3010` includes Phase 2 routes (stale server returns 404 for new paths).
- Production still serves static Studio until Vercel rewrites cut over.

---

**STOP — Phase 2 complete.** Awaiting review before Phase 3.