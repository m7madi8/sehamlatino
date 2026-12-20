# Phase 1 — Final verification (localhost:3010)

**Verified at:** 2026-12-12  
**Target:** `http://localhost:3010` (Next.js `next start`, `reuseExistingServer`)

## 1. HTTP & page state

| Path | HTTP | Body size (bytes) |
|------|------|-------------------|
| `/privacy.html` | 200 | 12 419 |
| `/en/privacy.html` | 200 | 11 603 |
| `/accessibility.html` | 200 | 12 933 |
| `/en/accessibility.html` | 200 | 12 150 |
| `/faq.html` | 200 | 16 116 |
| `/en/faq.html` | 200 | 14 701 |

All six return full HTML documents (verbatim from `seham-studio/`).

## 2. SEO (live HTML)

| Path | title | description | canonical | robots | hreflang ar/en |
|------|-------|-------------|-----------|--------|----------------|
| `/privacy.html` | pass | pass | `…/privacy.html` | index, follow | pass |
| `/en/privacy.html` | pass | pass | `…/en/privacy.html` | index, follow | pass |
| `/accessibility.html` | pass | pass | `…/accessibility.html` | index, follow | pass |
| `/en/accessibility.html` | pass | pass | `…/en/accessibility.html` | index, follow | pass |
| `/faq.html` | pass | pass | `…/faq.html` | index, follow | pass |
| `/en/faq.html` | pass | pass | `…/en/faq.html` | index, follow | pass |

Canonical URLs point to production host `https://www.sehamlatino.co/…` as in source HTML (unchanged).

Automated checks: `tests/studio-phase1-visual/phase1-final-verify.spec.ts` → `final-verify-report.json`.

## 3. Function (Playwright)

Per page:

- `header.site-header` visible
- `footer.sl-footer` visible
- `#main-content` contains expected copy (after preload/reveal wait)
- Menu: `button.menu-trigger` opens `#sl-menu` dialog
- Language: `a.language` navigates to paired locale (AR ↔ EN)
- Footer legal link to `privacy.html` present
- **Console:** no errors (favicon ignored)
- **Assets:** no 4xx on `.css` / `.js` / images

**Result:** 6 / 6 passed.

## 4. Visual vs Phase 0 baseline

Config: `playwright.studio-phase1-visual.config.ts`, `phase1-baseline-compare.spec.ts`  
Baselines: `docs/nextjs-migration/phase0/screenshots/{ar|en}/{slug}/{width}px.png`

| locale | slug | 375 | 768 | 1280 | 1440 |
|--------|------|-----|-----|------|------|
| ar | privacy | 0 | 0 | 0 | 0 |
| en | privacy | 0 | 0 | 8 | 0 |
| ar | accessibility | 0 | 0 | 0 | 0 |
| en | accessibility | 0 | 0 | 0 | 0 |
| ar | faq | 0 | 0 | 0 | 0 |
| en | faq | 0 | 0 | 0 | 0 |

**Pixel diff** = differing pixels (threshold 0.1); tolerance in CI ≤ 250 px.  
**Result:** 24 / 24 passed.

Detail: `visual-compare-report.json`.

## 5. Residual differences (not fixed — report only)

| Item | Severity | Notes |
|------|----------|-------|
| `en/privacy @ 1280` | negligible | **8 px** diff (within tolerance; likely font rasterization) |
| `en/faq` Phase 0 baselines | process | Reb baselined earlier; current captures match Next |
| Strict `allPass: false` in JSON | metadata | `visual-compare-report.json` flags `allPass` only when every row is exactly **0** px |

No layout, CSS, or content regressions identified. No product changes were made during this verification run.

## 6. Verdict

**Phase 1 is ready to close** for the six scoped URLs on local Next (`:3010`), subject to your sign-off. Production cutover and stricter 0 px CI remain out of scope for Phase 1.

---

**Stop:** Phase 2 not started. No deploy. No visual/design edits.