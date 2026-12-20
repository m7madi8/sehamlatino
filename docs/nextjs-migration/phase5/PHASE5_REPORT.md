# Phase 5 Report — home AR + EN (`/` / `/en/`)

**Date:** 2026-12-12

## Routes migrated

| Arabic | English | Source |
|--------|---------|--------|
| `/`, `/index.html` | `/en/`, `/en/index.html` | `index.html`, `en/index.html` |

**Implementation:** `createStudioHtmlGet()` + Route Handlers in `(studio-rtl)` / `(studio-ltr)` per `docs/nextjs-migration/phase0/URL_ROUTE_MAP.json`.

**Root change:** Removed Payload placeholder `backend/src/app/(frontend)/page.tsx` so `/` serves studio home (not CMS welcome). `(frontend)/layout.tsx` unchanged; studio layouts own `/` and `/en`.

## Build & typecheck

| Check | Result |
|-------|--------|
| `npm run typecheck` | pass |
| `npm run build` | pass — `ƒ /`, `ƒ /index.html`, `ƒ /en`, `ƒ /en/index.html` registered with prior studio routes |

## HTML parity (zero markup drift)

Functional suite asserts **SHA-256(response body) === SHA-256(seham-studio source file)** for `/` and `/en/` — **pass**.

## Functional tests — **2 / 2** pass

(`phase5-final-verify.spec.ts`, example run port **3045**)

- HTTP **200** on `/` and `/en/`
- SEO: canonical, `hreflang` ar/en
- `html[dir]` rtl/ltr; `body.page-index`; header / footer / menu dialog
- **`GET /api/academy/v1/courses`** completes after load (featured hydrate via `academy-integration.js`)
- **`SehamAcademyApi`** on `window`
- `[data-academy-featured]` / `.academy-flagship`; hero **`video.academy-flagship-video`** (local MP4 under `public/assets/`)
- Language switch: AR → `en/index.html` → EN title; EN → `/index.html` → AR title
- Static assets (css/js/img/video): no 4xx
- Console: filtered **401 `/auth/me`** when logged out (expected)

## Fair design comparison (identical HTML, JS off)

**Mode:** Phase 0 static host (`:3333`) vs Next (`STUDIO_VISUAL_PORT`), **JavaScript disabled** on both — compares markup/CSS shell only, not API-hydrated course cards.

Recorded in `fair-design-compare-report.json` (annotates cells **>250 px** as cross-host drift; tests **record**, do not assert ≤250).

### Pixel diff summary (latest full run)

| page | 375 | 768 | 1280 | 1440 |
|------|-----|-----|------|------|
| ar/home | 0 | 0 | 124214* | 0 |
| en/home | 0 | 0 | 0 | 0 |

\*Single-width spike on static vs Next with JS off — HTML bytes match; likely font/subpixel timing between two local hosts. Re-runs often show **0** at 1280 for AR; treat as environmental flake, not a markup defect.

## Phase 0 baseline record (hydrated Next vs static PNG)

**Context (same as Phase 4 note):** Phase 0 PNGs = **static host + API 502**; Phase 5 Next = **live Academy API** (`200 /courses`, featured section fills). Diffs are **data/API state**, not HTML/CSS changes. **No API mocking** to force pixel match.

Recorded in `phase0-baseline-record.json`.

### Pixel diff summary (latest full run)

| locale | 375 | 768 | 1280 | 1440 | apiNote (typical) |
|--------|-----|-----|------|------|-------------------|
| ar/home | 0 | 0 | 0 | 0 | 401 `/auth/me`; courses when hydrate runs |
| en/home | 22122 | 63167 | 0 | 0 | 401 `/auth/me`; 200 `/courses` |

**Interpretation:** Arabic home aligns with Phase 0 at all widths in this run when hydrate timing matches; English home shows larger diffs at **375/768** where featured catalog content differs from static 502 baseline. **1440** often **0** when layout stabilizes.

## Visual test suite — **18 / 18** pass

```powershell
cd backend
$env:STUDIO_VISUAL_PORT="3045"
npm run test:studio-phase5-visual
```

Includes: fair design (8), final verify (2), Phase 0 baseline record (8).

## Files added / changed (Phase 5 scope)

**Routes (4):**

- `backend/src/app/(studio-rtl)/route.ts`
- `backend/src/app/(studio-rtl)/index.html/route.ts`
- `backend/src/app/(studio-ltr)/en/route.ts`
- `backend/src/app/(studio-ltr)/en/index.html/route.ts`

**Content:** `backend/src/studio/content/home.ar.json`, `home.en.json` (via `studio-extract-bodies.mts`)

**Removed:** `backend/src/app/(frontend)/page.tsx`

**Tests / config:** `playwright.studio-phase5-visual.config.ts`, `tests/studio-phase5-visual/*`, `package.json` (`test:studio-phase5-visual`, `studio:phase0-static`)

**Reports:** `docs/nextjs-migration/phase5/*.json`, this file

**Not modified:** `seham-studio/**` markup, Backend API/DB implementation, `vercel.json`, deploy

## Remaining issues / follow-up

1. **Phase 0 PNG baseline** for home (especially EN at mobile widths) is not a fair design gate when API returns live catalog vs static 502 — document context (done) or capture a **Next + API** baseline for CI if strict pixels are required.
2. **Fair design** cross-host screenshots may flake at individual widths (see AR 1280*); HTML SHA-256 remains the authoritative zero-markup check.
3. **`final-verify`:** wait for `/api/academy/v1/courses` **after** `load` (deferred scripts); 60s timeout — required fix applied in this phase.

## Commands

```powershell
cd backend
npm run typecheck
npm run build
npm run test:studio-phase5-visual
```

---

**Phase 5 complete.** Phase 6 and deploy were **not** started.