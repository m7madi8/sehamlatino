# Phase 3 Report — about / classes / coaching (AR + EN)

**Date:** 2026-12-12  
**Method:** Verbatim `seham-studio` HTML via `createStudioHtmlGet()` + Route Handlers (`(studio-rtl)` / `(studio-ltr)`)

## Routes migrated

| Arabic | English | Source |
|--------|---------|--------|
| `/about.html` | `/en/about.html` | `about.html`, `en/about.html` |
| `/classes.html` | `/en/classes.html` | `classes.html`, `en/classes.html` |
| `/coaching.html` | `/en/coaching.html` | `coaching.html`, `en/coaching.html` |

## Build & typecheck

| Check | Result |
|-------|--------|
| `npm run typecheck` | pass |
| `npm run build` | pass — 49 app routes; Phase 3 paths listed with Phases 1–2 |

## Tests (port 3028, fresh `build` + `next start`)

| Suite | Result |
|-------|--------|
| Visual vs Phase 0 | **24 / 24** |
| Functional verify | **6 / 6** |
| **Total** | **30 / 30** |

Command: `npm run test:studio-phase3-visual` (set `STUDIO_VISUAL_PORT` if needed).

## Visual comparison (pixel diff vs Phase 0)

All cells ≤ **250 px** tolerance (Phase 1 policy). Detail in `visual-compare-report.json`.

| locale | slug | 375 | 768 | 1280 | 1440 |
|--------|------|-----|-----|------|------|
| ar | about | 0 | 0 | 0 | 0 |
| en | about | 0 | 0 | 0 | 0 |
| ar | classes | 0 | 0 | 0 | 0 |
| en | classes | 0 | 0 | 0 | 0 |
| ar | coaching | 0 | 0 | 0 | 0 |
| en | coaching | 0 | 0 | 0 | 0 |

## Coaching baseline note (test harness, not product change)

Phase 0 screenshots used **static host** where `/api/*` returns **502** (`static-server.mts`). Live Next serves the real Academy API, which changes the coaching form DOM (package select vs error status).

Visual compare **mocks** `private-lesson-offerings` with 502 in Playwright to match Phase 0 capture conditions. HTML/CSS/JS served to users are unchanged.

## Functional verify

- Header, footer, menu, AR ↔ EN switch, SEO (title, description, canonical, robots, hreflang)
- **About:** `#beginnings` section present
- **Classes:** in-page links present
- **Coaching:** `#coachingForm`, `SehamAcademyApi` loaded, `submit` uses `preventDefault` (API submit via `coaching-request.js` unchanged)
- No asset 4xx; no console errors (favicon ignored)

## Preserved source quirks

- `en/coaching.html`: `<html dir="rtl" lang="ar">` (same as Phase 2 `en/self-training`) — served verbatim.

## Files added / changed

**New routes (6)**  
`(studio-rtl)/{about,classes,coaching}.html/route.ts`  
`(studio-ltr)/en/{about,classes,coaching}.html/route.ts`

**Content JSON:** `about.{ar,en}.json`, `classes.{ar,en}.json`, `coaching.{ar,en}.json`

**Tests:** `playwright.studio-phase3-visual.config.ts`, `tests/studio-phase3-visual/*`, `docs/nextjs-migration/phase3/*`

**Updated:** `studio-extract-bodies.mts`, `package.json` (`test:studio-phase3-visual`)

**Not modified:** `seham-studio/**` content, APIs/DB, `vercel.json`, deploy, out-of-scope pages.

## Residual

- Restart `next start` after `build` for manual QA on `:3010`.
- Coaching live page may differ visually from Phase 0 PNGs when API returns offerings (expected); compare uses API 502 mock for parity with baseline host.

---

**STOP — Phase 3 complete.** Awaiting approval before Phase 4.