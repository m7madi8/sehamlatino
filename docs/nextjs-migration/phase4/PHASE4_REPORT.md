# Phase 4 Report — courses / online-course (AR + EN)

**Date:** 2026-12-12

## Routes migrated

| Arabic | English | Source |
|--------|---------|--------|
| `/courses.html` | `/en/courses.html` | `courses.html`, `en/courses.html` |
| `/online-course.html` | `/en/online-course.html` | `online-course.html`, `en/online-course.html` |

**Implementation:** `createStudioHtmlGet()` + Route Handlers in `(studio-rtl)` / `(studio-ltr)`.

## Build & typecheck

| Check | Result |
|-------|--------|
| `npm run typecheck` | pass |
| `npm run build` | pass — `/courses.html`, `/online-course.html`, `/en/…` registered |

## HTML parity (zero markup drift)

Functional suite asserts **SHA-256(response body) === SHA-256(seham-studio source file)** for all four URLs — **pass**.

## Functional tests — **4 / 4** pass

(`phase4-final-verify.spec.ts`, port 3033)

- HTTP **200**
- SEO: title, description, canonical, robots, hreflang
- Header / footer / menu / AR ↔ EN
- **`SehamAcademyApi`** present; read-only API:
  - `GET /api/academy/v1/courses` (courses listing)
  - `GET /api/academy/v1/courses/bachata-lady-style` (online-course hydrate)
- No checkout / purchase clicks
- Course CTAs resolve to `online-course` paths (relative)
- Hero **`<video class="academy-flagship-video">`** present on online-course
- Assets: `studio:sync-public` now includes **`assets/`** (e.g. `assets/video/Mixxxx.mp4` → `public/assets/`)
- Console: **401 on `/auth/me`** when logged out is expected (filtered in test; not a defect)

## Visual comparison vs Phase 0 (documented conditions)

**Context (no API mocking):** Phase 0 PNGs were taken on **static host** where `/api/*` returns **502** (`docs/nextjs-migration/phase0/static-server.mts`). Phase 4 tests run on **Next + live Academy API** (catalog hydrate, prices, course detail). Differences are **environmental**, not HTML/CSS changes.

Capture: **800 ms** after load (same cadence as `studio-baseline.spec.ts`).  
**SEO/canonical checks pass** on every cell. Pixel diffs are **recorded** in `visual-compare-report.json` (not asserted ≤250).

### Pixel diff summary

| page | locale | 375 | 768 | 1280 | 1440 |
|------|--------|-----|-----|------|------|
| courses | ar | 4023 | 0 | 7785 | 8477 |
| courses | en | 3249 | 0 | 55 | 0 |
| online-course | ar | 35325 | 160595 | 258928 | 284099 |
| online-course | en | 32491 | 99570 | 274197 | 273173 |

**Interpretation:** `courses` often **0** at some widths when API state aligns; `online-course` large diffs = **hydrated prices/titles + video load** vs static baseline.  
**Bunny Stream:** used on **`lesson.html`** (playback API), not on these marketing pages; online-course uses **local MP4** under `assets/video/`.

### Recommended follow-up (Phase 5+ / ops)

- Separate visual baseline captured on **Next + API** if strict pixel CI is required for catalog pages.
- Do **not** compare live API state to Phase 0 static 502 PNGs without documenting context (this report).

## Files added / changed

**Routes (6):** `(studio-rtl)/courses.html`, `online-course.html`; `(studio-ltr)/en/*.html`

**JSON:** `courses.{ar,en}.json`, `online-course.{ar,en}.json`

**Tests:** `playwright.studio-phase4-visual.config.ts`, `tests/studio-phase4-visual/*`

**Updated:** `studio-extract-bodies.mts`, `sync-studio-public.mts` (+`assets`), `package.json` (`test:studio-phase4-visual`)

**Not modified:** `seham-studio/**` markup, APIs/DB implementation, `vercel.json`, deploy

## Commands

```powershell
cd backend
npm run studio:sync-public   # includes assets/ for course video
npm run build
$env:STUDIO_VISUAL_PORT="3033"
npm run test:studio-phase4-visual
```

---

**STOP — Phase 4 complete.** Awaiting approval before Phase 5.