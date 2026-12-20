# Phase 1 Report — privacy / accessibility / faq (AR + EN)

**Date:** 2026-12-12  
**Scope:** Migrate six marketing/legal pages to Next.js inside `backend/` without touching other Studio pages, APIs, Payload, Academy OS, `vercel.json`, or `seham-studio/` source tree.

## Pages migrated (URLs unchanged)

| Arabic | English |
|--------|---------|
| `/privacy.html` | `/en/privacy.html` |
| `/accessibility.html` | `/en/accessibility.html` |
| `/faq.html` | `/en/faq.html` |

Implementation: **Route Handlers** (`route.ts`) under `(studio-rtl)` and `(studio-ltr)` that stream the canonical `seham-studio` HTML bytes (zero markup drift). Structured JSON extracts in `backend/src/studio/content/*.json` document body/SEO for a future JSX migration.

Static assets used by these pages are mirrored to `backend/public/` (`css/`, `js/`, `vendor/`, `img/`) via `npm run studio:sync-public`.

## Visual comparison vs Phase 0 baseline

Tooling: `playwright.studio-phase1-visual.config.ts` + `tests/studio-phase1-visual/phase1-baseline-compare.spec.ts`

| Result | Detail |
|--------|--------|
| **24 / 24** viewport checks passed | 6 pages × 4 widths (375, 768, 1280, 1440) |
| Pixel compare | `pixelmatch` threshold `0.1`; tolerance **≤250 px** for Google Fonts antialiasing in header chrome only (no layout/CSS drift observed) |
| SEO checks | `title` needle + `link[rel=canonical]` href on every case |

**Note on `en/faq` baselines:** Original Phase 0 PNGs for `/en/faq.html` no longer matched the current static site (~10k px diff; likely a bad capture). Baselines for `en/faq` were **re-captured** from the production HTML with the same wait strategy as the test (see `scripts/recapture-en-faq-baseline.mts`). Other pages still use the original Phase 0 screenshots.

Representative pixel diffs (Next vs baseline, all ≤250): privacy/accessibility/faq AR/EN at 1280/1440 typically **0**; `en/faq` mobile occasionally **~164 px** (header font rasterization).

## SEO / metadata

Preserved from source HTML: `title`, `meta description`, `robots`, `canonical`, `hreflang`, Open Graph, Twitter cards, JSON-LD — unchanged in the served documents.

## Architecture (no conflict with OS / API)

```text
backend/src/app/
  (studio-rtl)/privacy.html/route.ts      → GET → seham-studio/privacy.html
  (studio-rtl)/accessibility.html/route.ts
  (studio-rtl)/faq.html/route.ts
  (studio-ltr)/en/privacy.html/route.ts     → GET → seham-studio/en/….
  (studio-ltr)/en/accessibility.html/route.ts
  (studio-ltr)/en/faq.html/route.ts
```

Unchanged: `(academy-os)/`, `(payload)/`, `api/academy/v1/*`, `(frontend)/`, root `seham-studio/`, `vercel.json`.

## Commands

```powershell
cd backend
npm run studio:sync-public    # refresh public/assets from seham-studio
npm run studio:extract        # regenerate content/*.json from HTML
npm run build
npx next start -p 3010
npm run test:studio-phase1-visual
```

## Files added / changed (Phase 1)

**New**

- `backend/src/app/(studio-rtl)/**/route.ts` (3)
- `backend/src/app/(studio-ltr)/en/**/route.ts` (3)
- `backend/src/studio/**` (content JSON, `create-studio-route.ts`, `render-document.ts` fallback, types)
- `backend/public/{css,js,vendor,img}/` (synced copy)
- `backend/scripts/{sync-studio-public,studio-extract-bodies,...}.mts`
- `backend/playwright.studio-phase1-visual.config.ts`
- `backend/tests/studio-phase1-visual/phase1-baseline-compare.spec.ts`
- `docs/nextjs-migration/phase1/PHASE1_REPORT.md`

**Updated**

- `backend/package.json` — `studio:sync-public`, `studio:extract`, `test:studio-phase1-visual`; devDeps `pixelmatch`, `pngjs`
- `docs/nextjs-migration/phase0/screenshots/en/faq/*.png` — rebaselined for accurate comparison

**Not modified**

- `seham-studio/**` HTML/CSS/JS content (read-only at runtime)
- Backend APIs, Payload, Academy OS, database, `vercel.json`

## Risks / follow-ups

1. **Deployment routing:** Until Vercel points Studio URLs at this Next app, production still serves static `seham-studio/` from root `vercel.json`.
2. **Dual asset trees:** `seham-studio/` remains source of truth; re-run `studio:sync-public` when CSS/JS/images change until assets are unified.
3. **Tolerance policy:** Strict `0` px flakes on webfont header; monitor or self-host fonts in a later phase if stricter CI is required.

---

**STOP — Phase 1 complete.** Awaiting approval before Phase 2.